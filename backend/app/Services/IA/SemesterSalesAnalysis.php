<?php

namespace App\Services\IA;

use App\Models\Products\Product;
use App\Services\Reports\Purchases\DetailedPurchasesReportService;
use App\Services\Reports\Sales\DetailedSalesReportService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Str;
use Throwable;

class SemesterSalesAnalysis
{
    private const SEMESTER_PATTERN = '/\b(?<term>primer(?:o)?|1(?:er|ro)?|segundo|2(?:do)?|proximo|siguiente)\s+semestre\b'
        .'(?:\s+(?:(?:de|del)\s+)?(?<year>(?:ano\s+)?20\d{2}|ano\s+(?:proximo|siguiente|que viene|pasado|anterior)|(?:proximo|siguiente|este)\s+ano|ano\s+actual)\b)?/';

    public function __construct(
        private readonly DetailedSalesReportService $sales,
        private readonly DetailedPurchasesReportService $purchases,
    ) {}

    public function understands(string $question): bool
    {
        $text = Str::lower(Str::ascii($question));
        $terms = $this->semesterTerms($text);
        $forecast = preg_match('/\b(?:proyect\w*|proyeccion\w*|estim\w*|preve\w*|pronostic\w*|demanda|solicitar\w*)\b/', $text)
            || preg_match('/\b(?:proximo|siguiente)\s+semestre\b|\bano\s+(?:proximo|siguiente|que viene)\b/', $text);

        return (bool) preg_match('/\b(?:ventas?|vend\w*|compras?|libros?|generos?|demanda|solicitar\w*|proyeccion\w*|anali[sz]\w*)\b/', $text)
            && ($this->isRollingPeriod($text)
                || count($terms) >= 2
                || ($terms !== [] && $forecast));
    }

    private function isRollingPeriod(string $text): bool
    {
        return (bool) preg_match('/\bultimos\s+(?:6|seis)\s+meses\b/', $text);
    }

    public function answer(string $question): array
    {
        $text = Str::lower(Str::ascii($question));
        $cutoff = now()->toImmutable()->startOfMonth();
        [$base, $target] = $this->analysisPeriods($text, $cutoff);
        $local = ['modelo_ia' => 'catalogo-local'];
        if ($base->addMonths(6)->gt($cutoff)) {
            return $local + ['respuesta' => 'El período histórico solicitado ('.$this->periodLabel($base).') todavía no cerró. Indicame un semestre completo para usar como referencia.'];
        }

        $period = ['date_from' => $base->toDateString(), 'date_to' => $base->addMonths(6)->subDay()->toDateString()];
        $baseLabel = $this->periodLabel($base);
        $targetLabel = $this->periodLabel($target);
        $sales = collect($this->sales->generate($period + ['with_variant' => false, 'finalized_only' => true])['rows']);
        $purchases = collect($this->purchases->generate($period)['rows']);
        $sold = round($sales->sum('quantity'), 4);
        $bought = round($purchases->sum('quantity'), 4);
        $summary = "Para {$baseLabel}, el ERP registró {$sold} ejemplares vendidos netos y {$bought} ejemplares comprados netos.";
        if ($sales->where('quantity', '>', 0)->isEmpty()) {
            return $local + ['respuesta' => $summary."\n\nNo hay ventas positivas en ese período para estimar la demanda de {$targetLabel}."];
        }

        $genres = $sales->groupBy('category')->map(fn ($items) => round($items->sum('quantity'), 4))
            ->filter(fn ($units, $genre) => $units > 0 && !in_array(Str::ascii(Str::lower($genre)), ['sin categoria', 'sin genero'], true))
            ->sortDesc()->take(5);
        $soldByBook = $sales->whereNotNull('product_id')->groupBy('product_id')
            ->map(fn ($items) => round($items->sum('quantity'), 4))->filter(fn ($units) => $units > 0);
        $boughtByBook = $purchases->whereNotNull('product_id')->groupBy('product_id')->map(fn ($items) => round($items->sum('quantity'), 4));
        $books = Product::query()->whereIn('id', $soldByBook->keys())->where('is_active', true)
            ->get(['id', 'name', 'code', 'current_stock'])->map(function (Product $book) use ($soldByBook, $boughtByBook) {
                $units = $soldByBook[$book->id];
                $stock = (float) $book->current_stock;
                return ['titulo' => $book->name, 'codigo' => $book->code, 'vendidos' => $units,
                    'comprados' => $boughtByBook[$book->id] ?? 0, 'stock' => $stock,
                    'faltante' => max(0, (int) ceil($units - $stock))];
            });
        $top = $books->sortByDesc('vendidos')->take(5)->values();
        $shortages = $books->where('faltante', '>', 0)->sortByDesc('faltante')->take(5)->values();
        $response = $summary."\n\nPara {$targetLabel}, la referencia es repetir el volumen de ventas del período analizado. No ajusta por estacionalidad ni descuenta pedidos pendientes.";
        if ($genres->isNotEmpty()) {
            $response .= "\n\nGéneros con mayor demanda estimada:\n".$genres->map(fn ($units, $genre) => "- {$genre}: {$units} ejemplares.")->implode("\n");
        }
        if ($top->isNotEmpty()) {
            $response .= "\n\nLibros con mayor demanda estimada:\n".$top->map(fn ($row) =>
                "- {$row['titulo']} ({$row['codigo']}): {$row['vendidos']} estimados, {$row['comprados']} comprados en el período y {$row['stock']} en stock hoy.")->implode("\n");
        }
        if ($shortages->isNotEmpty()) {
            $response .= "\n\nMayores faltantes estimados al comparar la demanda de un semestre completo con el stock de hoy:\n"
                .$shortages->map(fn ($row) => "- {$row['titulo']} ({$row['codigo']}): {$row['faltante']} ejemplares.")->implode("\n");
        }

        if (config('openai.api_key') && $top->isNotEmpty()) {
            try {
                @set_time_limit(35);
                $analysis = app(OpenAIService::class)->generarTexto(
                    'Redactá una recomendación breve de compra en español a partir de estos datos agregados. '
                    .'No agregues cifras, títulos, causas ni conclusiones que los datos no sostienen. '
                    .'El escenario supone que se repiten las ventas netas del período analizado y los faltantes comparan ese volumen con el stock actual. '
                    .'La reposición es orientativa. Respondé en un solo párrafo de texto plano. Datos: '
                    .json_encode([
                        'periodo_historico' => $baseLabel, 'periodo_proyectado' => $targetLabel,
                        'generos' => $genres, 'libros' => $top, 'faltantes' => $shortages,
                    ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)
                );
                return ['modelo_ia' => $analysis['modelo'], 'respuesta' => $response."\n\n".$analysis['texto']];
            } catch (Throwable $error) {
                report($error);
            }
        }

        return $local + ['respuesta' => $response];
    }

    private function semesterTerms(string $text): array
    {
        preg_match_all(self::SEMESTER_PATTERN, $text, $matches, PREG_SET_ORDER);

        return $matches;
    }

    private function analysisPeriods(string $text, CarbonImmutable $cutoff): array
    {
        $terms = $this->semesterTerms($text);
        if ($this->isRollingPeriod($text)) {
            return [$cutoff->subMonths(6), $terms === [] ? $cutoff : $this->semesterStart(end($terms), $cutoff)];
        }

        if (count($terms) >= 2) {
            [$baseTerm, $targetTerm] = $terms;
            $betweenTerms = Str::before(Str::after($text, $baseTerm[0]), $targetTerm[0]);
            if (preg_match('/\b(?:a partir de|en base a|con base en|segun|usando|tomando como (?:referencia|base))\b/', $betweenTerms)) {
                [$baseTerm, $targetTerm] = [$targetTerm, $baseTerm];
            }

            $base = $this->semesterStart($baseTerm, $cutoff);
            $target = $this->semesterStart($targetTerm, $cutoff, $base);

            return [$base, $target];
        }

        $target = $this->semesterStart($terms[0], $cutoff);
        $base = $target->subYear();
        while ($base->addMonths(6)->gt($cutoff)) {
            $base = $base->subYear();
        }

        return [$base, $target];
    }

    private function semesterStart(array $term, CarbonImmutable $cutoff, ?CarbonImmutable $base = null): CarbonImmutable
    {
        $yearText = $term['year'] ?? '';
        $year = match ($yearText) {
            'ano proximo', 'ano siguiente', 'ano que viene', 'proximo ano', 'siguiente ano' => $cutoff->year + 1,
            'ano pasado', 'ano anterior' => $cutoff->year - 1,
            'este ano', 'ano actual' => $cutoff->year,
            '' => $base?->year ?? $cutoff->year,
            default => (int) Str::after($yearText, 'ano '),
        };

        if (in_array($term['term'], ['proximo', 'siguiente'], true)) {
            if ($yearText !== '') {
                return $cutoff->setDate($year, 1, 1);
            }

            $reference = $base ?? $cutoff;
            $month = $reference->month <= 6 ? 1 : 7;

            return $reference->setDate($year, $month, 1)->addMonths(6);
        }

        $month = in_array($term['term'], ['segundo', '2', '2do'], true) ? 7 : 1;

        return $cutoff->setDate($year, $month, 1);
    }

    private function periodLabel(CarbonImmutable $start): string
    {
        return match ($start->month) {
            1 => "enero a junio de {$start->year}",
            7 => "julio a diciembre de {$start->year}",
            default => 'el período del '.$start->format('d/m/Y').' al '.$start->addMonths(6)->subDay()->format('d/m/Y'),
        };
    }
}
