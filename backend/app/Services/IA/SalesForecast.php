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
use Illuminate\Support\Collection as SupportCollection;
use Illuminate\Support\Str;

class SalesForecast
{
    private const SALES_YEAR_PATTERN = '/\b(?:ventas?|vendimos)\s+(?:de\s+libros\s+)?(?:(?:de|del|en|durante)\s+)?(?:el\s+)?'
        .'(?<year>este\s+ano|ano\s+(?:actual|pasado|anterior)|(?:ano\s+)?20\d{2})\b/';

    public function __construct(
        private readonly DetailedSalesReportService $sales,
        private readonly SalesListReportService $salesList,
    ) {}

    public function understands(string $question): bool
    {
        $text = Str::lower(Str::ascii($question));
        if ($this->isCustomerRanking($text) || $this->asksForBestSellingGenre($text) || $this->asksForAnnualDemand($text)) {
            return true;
        }

        return preg_match('/\b(?:ventas?|vend[a-z]*)\b/', $text)
            && ($this->questionMonth($text) !== null
                || preg_match('/\b(?:cuant[a-z]*|analiz[a-z]*|analisis|proyeccion|proyect[a-z]*|estim[a-z]*|reposicion|repon[a-z]*|historial)\b/', $text));
    }

    public function answerQuestion(string $question): string
    {
        $text = Str::lower(Str::ascii($question));
        if ($this->asksForAnnualDemand($text)) {
            return $this->annualDemand($text);
        }

        if ($this->asksForBestSellingGenre($text)) {
            return $this->bestSellingGenre($text);
        }

        if ($this->isCustomerRanking($text)) {
            return $this->customerRanking($text);
        }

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

        $period = $start->format('m/Y');
        $count = $report['summary']['operations'];
        $total = $this->money($report['summary']['total']);
        $answer = "En {$period} se registraron {$count} ventas finalizadas. Total general: {$total}.";
        $lines = collect($report['rows'])->map(fn ($row) => "{$row['date']} · {$row['number']} · ".$this->money($row['total']));

        return $lines->isEmpty() ? $answer : $answer."\n\n".$lines->implode("\n");
    }

    private function isCustomerRanking(string $text): bool
    {
        return preg_match('/\b(?:clientes|quien(?:es)?)\b/', $text)
            && preg_match('/\b(?:ventas?|compr[ao]\w*|gast\w*|factur\w*|importe\w*|monto\w*)\b/', $text)
            && preg_match('/\b(?:mas|mayor\w*|ranking|top)\b/', $text);
    }

    private function customerRanking(string $text): string
    {
        [$from, $to] = $this->reportPeriod($text);
        $period = $from->format('d/m/Y').' al '.$to->format('d/m/Y');
        $empty = 'No encontré ventas finalizadas asociadas a clientes en ese período.';
        if ($from->gt($to)) {
            return $empty;
        }

        $report = $this->salesList->generate([
            'date_from' => $from->toDateString(),
            'date_to' => $to->toDateString(),
            'operation_types' => ['invoice', 'invoice_without_delivery'],
            'finalized_only' => true,
        ]);
        $byAmount = (bool) preg_match('/\b(?:gast\w*|importe\w*|monto\w*|dinero|factur\w*)\b/', $text);
        $ranking = collect($report['rows'])->whereNotNull('client_id')->groupBy('client_id')
            ->map(fn ($rows) => [
                'client' => $rows->first()['client'],
                'count' => $rows->count(),
                'total' => $rows->sum('total'),
            ])
            ->sortBy($byAmount ? [['total', 'desc'], ['count', 'desc']] : [['count', 'desc'], ['total', 'desc']])
            ->take(10)->values();

        if ($ranking->isEmpty()) {
            return $empty;
        }

        $order = $byAmount ? 'importe total' : 'cantidad de compras';
        $lines = $ranking->map(fn ($row, $index) =>
            ($index + 1).". {$row['client']} · {$row['count']} ".($row['count'] === 1 ? 'compra' : 'compras').' · '.$this->money($row['total']));

        return "Clientes ordenados por {$order}, del {$period}:\n\n".$lines->implode("\n");
    }

    private function asksForBestSellingGenre(string $text): bool
    {
        return (bool) preg_match('/\bgenero\s+(?:literario\s+)?(?:mas\s+vendido|con\s+mas\s+ventas|con\s+mayor\s+(?:venta|volumen de ventas))\b/', $text);
    }

    private function asksForAnnualDemand(string $text): bool
    {
        return preg_match('/\b(?:libros|titulos)\b/', $text)
            && preg_match('/\b(?:ventas?|vend\w*)\b/', $text)
            && preg_match('/\b(?:buscad\w*|solicitad\w*|interesad\w*|demand\w*|proyeccion\w*|proyect\w*|pronostic\w*|estim\w*|venderan|van a vender)\b/', $text)
            && !preg_match('/\b(?:mes|meses|semestre)\b/', $text)
            && (preg_match('/\b(?:(?:proximo|siguiente)\s+ano|ano\s+(?:proximo|siguiente|que\s+viene))\b/', $text)
                || preg_match('/\b(?:para|en|durante)\s+(?:el\s+)?(?:ano\s+)?20\d{2}\b/', preg_replace(self::SALES_YEAR_PATTERN, '', $text)));
    }

    private function annualDemand(string $text): string
    {
        $today = now()->toImmutable();
        preg_match(self::SALES_YEAR_PATTERN, $text, $history);
        $baseYear = match ($history['year'] ?? '') {
            '', 'este ano', 'ano actual' => $today->year,
            'ano pasado', 'ano anterior' => $today->year - 1,
            default => (int) Str::after($history['year'], 'ano '),
        };
        $targetText = preg_replace(self::SALES_YEAR_PATTERN, '', $text);
        preg_match('/\b(?:para|en|durante)\s+(?:el\s+)?(?:ano\s+)?(20\d{2})\b/', $targetText, $target);
        $targetYear = (int) ($target[1] ?? ($today->year + 1));
        $from = $today->setDate($baseYear, 1, 1)->startOfDay();
        $to = $from->endOfYear()->min($today);
        $noSales = "No encontré ventas finalizadas de libros en {$baseYear} que sirvan para estimar la demanda de {$targetYear}.";
        if ($from->gt($to)) {
            return $noSales;
        }

        $byBook = $this->soldBookRows($from, $to)->whereNotNull('product_id')->groupBy('product_id')
            ->map(fn ($rows) => round($rows->sum('quantity'), 4))->filter(fn ($units) => $units > 0);
        $books = Product::query()->whereIn('id', $byBook->keys())->where('is_active', true)
            ->orderBy('name')->orderBy('id')->get(['id', 'name', 'code', 'current_stock'])
            ->sortByDesc(fn (Product $book) => $byBook[$book->id])->take(5);
        if ($books->isEmpty()) {
            return $noSales;
        }

        $period = $from->format('d/m/Y').' al '.$to->format('d/m/Y');
        $lines = $books->map(fn (Product $book) =>
            "• {$book->name} ({$book->code}) — {$byBook[$book->id]} vendidos netos y ".(float) $book->current_stock.' en stock.');

        return "Para {$targetYear}, estos son los libros que podrían tener más demanda si se mantiene el patrón de ventas del {$period}.\n\n"
            .$lines->implode("\n")."\n\nLa estimación se basa en compras registradas. El ERP no mide las búsquedas de los lectores.";
    }

    private function bestSellingGenre(string $text): string
    {
        [$from, $to] = $this->reportPeriod($text);
        $noSales = 'No encontré ventas finalizadas con género identificado en ese período.';
        if ($from->gt($to)) {
            return $noSales;
        }

        $byGenre = $this->soldBookRows($from, $to)->whereNotNull('category_id')->groupBy('category_id');
        $unitsByGenre = $byGenre->map(fn ($rows) => round($rows->sum('quantity'), 4))
            ->filter(fn ($units) => $units > 0)->sortKeys()->sortDesc();
        if ($unitsByGenre->isEmpty()) {
            return $noSales;
        }

        $genreId = $unitsByGenre->keys()->first();
        $rows = $byGenre[$genreId];
        $name = ProductCategory::query()->whereKey($genreId)->value('name') ?? $rows->first()['category'];
        $units = $unitsByGenre[$genreId];
        $period = $from->format('d/m/Y').' al '.$to->format('d/m/Y');
        $tied = $unitsByGenre->filter(fn ($total) => $total === $units)->count() > 1;
        $answer = $tied
            ? "{$name} empató como género más vendido. Registró {$units} ejemplares vendidos netos del {$period}."
            : "El género más vendido fue {$name}. Registró {$units} ejemplares vendidos netos del {$period}.";

        if (!preg_match('/\b(?:recom\w*|sug\w*|sugerencias)\b/', $text)) {
            return $answer;
        }

        $unitsByBook = $rows->whereNotNull('product_id')->groupBy('product_id')->map(fn ($bookRows) => $bookRows->sum('quantity'));
        $books = Product::query()->where('category_id', $genreId)->where('is_active', true)->where('current_stock', '>', 0)
            ->orderByDesc('current_stock')->orderBy('name')->orderBy('id')->get(['id', 'name', 'current_stock'])
            ->sortByDesc(fn (Product $book) => $unitsByBook[$book->id] ?? 0)
            ->unique(fn (Product $book) => Str::lower(trim($book->name)))->take(5);
        if ($books->isEmpty()) {
            return $answer.' No hay títulos activos con stock en ese género.';
        }

        $intro = $books->count() < 3
            ? 'Por ahora, estos son los títulos de ese género que tienen stock:'
            : 'Te recomiendo estos títulos del mismo género que tienen stock:';
        $lines = $books->map(fn (Product $book) => '• '.$book->name.' — '.(float) $book->current_stock.' en stock.');

        return $answer."\n\n".$intro."\n".$lines->implode("\n");
    }

    private function soldBookRows(CarbonImmutable $from, CarbonImmutable $to): SupportCollection
    {
        $report = $this->sales->generate([
            'date_from' => $from->toDateString(),
            'date_to' => $to->toDateString(),
            'with_variant' => false,
            'finalized_only' => true,
        ]);

        return collect($report['rows'])->whereIn('receipt_type', ['Factura de Venta', 'Nota de Crédito']);
    }

    private function reportPeriod(string $text): array
    {
        $today = now()->toImmutable();
        $month = $this->questionMonth($text);
        preg_match('/\b(20\d{2})\b/', $text, $yearMatch);
        $year = (int) ($yearMatch[1] ?? ($today->year - (int) preg_match('/\bano (?:pasado|anterior)\b/', $text)));
        $from = $month ? CarbonImmutable::createFromFormat('!Y-m', $month) : $today->setDate($year, 1, 1)->startOfDay();
        $end = $month ? $from->endOfMonth() : $from->endOfYear();

        return [$from, $end->gt($today) ? $today : $end];
    }

    private function money(float $value): string
    {
        return '$ '.number_format($value, 2, ',', '.');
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
