<?php

namespace App\Services\IA;

use App\Models\Products\Product;
use App\Models\Products\ProductCategory;
use App\Models\Products\Author;
use App\Models\Products\Collection;
use App\Models\Products\Publisher;
use App\Services\Reports\Sales\DetailedSalesReportService;
use App\Services\Reports\Sales\SalesListReportService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Str;

class SalesForecast
{
    public function __construct(
        private readonly DetailedSalesReportService $sales,
        private readonly SalesListReportService $salesList,
    ) {}

    public function understands(string $question): bool
    {
        $text = Str::lower(Str::ascii($question));
        return preg_match('/\b(?:ventas?|vend[a-z]*)\b/', $text)
            && ($this->questionMonth($text) !== null
                || preg_match('/\b(?:cuant[a-z]*|analiz[a-z]*|analisis|proyeccion|proyect[a-z]*|estim[a-z]*|reposicion|repon[a-z]*|historial)\b/', $text));
    }

    public function answerQuestion(string $question): string
    {
        $text = Str::lower(Str::ascii($question));
        $filters = [];
        $labels = [];
        foreach ([
            'category_id' => [ProductCategory::class, 'género'],
            'author_id' => [Author::class, 'autor'],
            'publisher_id' => [Publisher::class, 'editorial'],
            'collection_id' => [Collection::class, 'colección'],
        ] as $field => [$model, $label]) {
            $matches = $model::query()->get(['id', 'name'])->filter(function ($entry) use ($text) {
                $name = trim(Str::lower(Str::ascii($entry->name)));
                return $name !== '' && preg_match('/\b'.preg_quote($name, '/').'\b/', $text);
            });
            if ($matches->count() > 1) {
                return "Encontré más de una coincidencia para {$label}. Indicame un solo nombre de ese tipo para hacer el análisis.";
            }
            if ($entry = $matches->first()) {
                $filters[$field] = $entry->id;
                $labels[] = "{$label} {$entry->name}";
            }
        }
        if ($filters === [] && preg_match('/\b(?:genero|autor|editorial|coleccion)\b/', $text)) {
            return 'No encontré ese filtro. Indicame el nombre exacto del género, autor, editorial o colección.';
        }

        $month = $this->questionMonth($text);
        if (!$month || $month >= now()->format('Y-m')) {
            return 'Indicame un mes que ya haya cerrado, por ejemplo «el mes pasado» u «octubre de 2026».';
        }

        if ($filters === [] && !preg_match('/\b(?:proyeccion|proyect[a-z]*|estim[a-z]*|reposicion|repon[a-z]*)\b/', $text)) {
            return $this->monthlySales($month);
        }

        if ($filters === []) {
            return 'Indicame un género, autor, editorial o colección para calcular la proyección y la reposición.';
        }

        return $this->summarize($month, $filters, implode(' y ', $labels));
    }

    private function monthlySales(string $month): string
    {
        $start = CarbonImmutable::createFromFormat('!Y-m', $month);
        $report = $this->salesList->generate([
            'date_from' => $start->toDateString(),
            'date_to' => $start->endOfMonth()->toDateString(),
            'operation_types' => ['invoice', 'invoice_without_delivery'],
            'finalized_only' => true,
        ]);

        $money = static fn ($value) => '$ '.number_format((float) $value, 2, ',', '.');
        $period = $start->format('m/Y');
        $count = $report['summary']['operations'];
        $total = $money($report['summary']['total']);
        $answer = "En {$period} se registraron {$count} ventas finalizadas. Total general: {$total}.";
        $lines = collect($report['rows'])->map(fn ($row) => "{$row['date']} · {$row['number']} · ".$money($row['total']));

        return $lines->isEmpty() ? $answer : $answer."\n\n".$lines->implode("\n");
    }

    private function questionMonth(string $text): ?string
    {
        if (preg_match('/\b(?:el )?(?:mes pasado|mes anterior|ultimo mes cerrado)\b/', $text)) {
            return now()->startOfMonth()->subMonth()->format('Y-m');
        }
        if (preg_match('/\b(\d{4}-(?:0[1-9]|1[0-2]))\b/', $text, $match)) {
            return $match[1];
        }
        $months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        if (!preg_match('/\b('.implode('|', $months).')(?:\s+(?:de\s+)?(\d{4}))?\b/', $text, $match)) {
            return null;
        }
        $month = array_search($match[1], $months, true) + 1;
        $latestClosedMonth = now()->startOfMonth()->subMonth();
        $year = $match[2] ?? ($latestClosedMonth->year - (int) ($month > $latestClosedMonth->month));

        return sprintf('%04d-%02d', $year, $month);
    }

    public function summarize(string $month, array $filters, string $scope): string
    {
        $start = CarbonImmutable::createFromFormat('!Y-m', $month);
        $next = $start->addMonth()->format('m/Y');
        $report = $this->sales->generate([
            'date_from' => $start->toDateString(),
            'date_to' => $start->endOfMonth()->toDateString(),
            'with_variant' => false,
            ...$filters,
        ]);
        $rows = collect($report['rows']);
        if ($rows->isEmpty()) {
            return "No encontré ventas para {$scope} en {$start->format('m/Y')}. Sin ventas en ese período, no hay una base para estimar reposición.";
        }

        $byBook = $rows->filter(fn ($row) => !empty($row['product_id']))
            ->groupBy('product_id')->map(fn ($items) => max(0, round($items->sum('quantity'), 4)));
        $products = Product::query()->whereIn('id', $byBook->keys())->get(['id', 'name', 'current_stock', 'is_active'])->keyBy('id');
        $eligible = $byBook->filter(fn ($units, $id) => $products->get($id)?->is_active && $units > 0);
        $suggestions = $eligible->map(function ($units, $id) use ($products) {
            $book = $products->get($id);
            $stock = (float) $book->current_stock;
            return ['name' => $book->name, 'stock' => $stock, 'units' => $units, 'buy' => max(0, (int) ceil($units - $stock))];
        })->where('buy', '>', 0)->sortByDesc('buy')->values();

        $sold = $report['summary']['quantity'];
        $forecast = round($eligible->sum(), 4);
        $answer = "En {$start->format('m/Y')} vendimos {$sold} ejemplares netos para {$scope}, según el reporte de ventas. Si se repite el ritmo de los títulos activos identificados, estimamos {$forecast} ejemplares para {$next}. Es una referencia basada en un solo mes.";

        if ($suggestions->isEmpty()) {
            return $answer."\n\nCon el stock actual no surge una reposición para los títulos incluidos en la estimación.";
        }

        $lines = $suggestions->take(10)->map(fn ($item) => "{$item['name']}: comprar {$item['buy']} (stock actual {$item['stock']}, demanda estimada {$item['units']}).");
        return $answer."\n\nReposición sugerida con el stock de hoy, sin descontar pedidos pendientes:\n"
            .$lines->implode("\n").($suggestions->count() > 10 ? "\nSe muestran las 10 necesidades más altas." : '');
    }
}
