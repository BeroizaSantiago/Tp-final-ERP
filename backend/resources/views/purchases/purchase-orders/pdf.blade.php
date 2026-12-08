<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <title>Orden de compra {{ $order->order_number }}</title>
    <style>
        @page { margin: 14pt 13pt 20pt; }
        body { margin: 0; color: #111; font: 8pt/1.25 Helvetica, sans-serif; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        th, td { padding: 4pt 6pt; border: 0.8pt solid #1f1f1f; vertical-align: middle; word-wrap: break-word; }
        p { margin: 0; }
        h1 { margin: 5pt 0 0; color: #55228a; font-size: 16pt; line-height: 1.05; }
        .masthead td { height: 65pt; }
        .mark, .identity { text-align: center; }
        .mark p { font-weight: bold; font-size: 10pt; }
        .mark .monogram { color: #55228a; font-size: 24pt; line-height: 1.05; }
        .mark img { display: block; margin: 0 auto; max-width: 69pt; max-height: 49pt; }
        .reference { vertical-align: top; }
        .reference strong { font-size: 10pt; }
        .order-number { color: #55228a; font-size: 11pt; font-weight: bold; margin: 2pt 0 5pt; }
        .provider { height: 21pt; }
        .provider small { margin-left: 4pt; font-size: 7.5pt; }
        .intro { margin-top: 3pt; }
        .intro td { padding: 5pt 4pt; text-align: center; font-weight: bold; }
        .items { font-size: 7.5pt; }
        .items thead { display: table-header-group; background: #f1f1f1; }
        .items th { text-align: center; font-size: 7pt; padding: 5pt 2pt; }
        .items tr, .closing { page-break-inside: avoid; }
        .items td { padding: 3pt 4pt; }
        .items .blank td { height: 20pt; }
        .watermark {
            position: absolute; top: 330pt; left: 0; right: 0;
            color: #9c8baa; opacity: 0.12; text-align: center; font-size: 35pt; font-weight: bold;
        }
        .watermark strong { display: block; font-size: 69pt; line-height: 1; }
        .watermark img { max-width: 190pt; max-height: 120pt; }
        .center { text-align: center; }
        .number { text-align: right; }
        .product-code { margin-top: 1pt; font-size: 7pt; }
        .closing table { margin: 0; }
        .order-footer td { height: 30pt; padding: 7pt 8pt; }
        .order-total { background: #f1f1f1; text-align: center; font-weight: bold; }
        .order-total strong { display: block; margin-top: 6pt; font-size: 16pt; }
        .issued p + p { margin-top: 3pt; }
        .notes { padding: 5pt 6pt; border: 0.8pt solid #1f1f1f; margin-top: 4pt; }
    </style>
</head>
<body>
    @php
        $provider = $order->provider;
        $currency = $order->currency_name === 'Dólares' ? 'USD' : '$';
        $blankRows = $order->items->count() <= 10 ? 19 - $order->items->count() : 0;
    @endphp
    @if($blankRows)
        <div class="watermark">
            @if($logo)
                <img src="{{ $logo }}" alt="">
            @else
                <strong>ERP</strong>{{ $issuer }}
            @endif
        </div>
    @endif
    <table class="masthead">
        <tr>
            <td class="mark" style="width: 16%">
                @if($logo)
                    <img src="{{ $logo }}" alt="{{ $issuer }}">
                @else
                    <p class="monogram">ERP</p>
                    <p>{{ $issuer }}</p>
                @endif
            </td>
            <td class="identity" style="width: 56%">
                <p>{{ $issuer }}</p>
                <h1>ORDEN DE COMPRA</h1>
            </td>
            <td class="reference" style="width: 28%">
                <strong>Orden de compra N.º</strong>
                <p class="order-number">{{ $order->order_number }}</p>
                <p>Fecha: {{ \Illuminate\Support\Carbon::parse($order->issue_date)->format('d/m/Y') }}</p>
            </td>
        </tr>
    </table>

    <table>
        <tr>
            <td class="provider">
                <strong>PROVEEDOR:</strong> {{ $order->provider_name ?: $provider?->name ?: '-' }}
                @if($provider?->identification_number)
                    <small>Identificación {{ $provider->identification_number }}</small>
                @endif
            </td>
        </tr>
    </table>
    <table class="intro">
        <tr><td>Solicitamos la entrega de los libros detallados a continuación.</td></tr>
    </table>

    <table class="items">
        <thead>
            <tr>
                <th style="width: 6%">ÍTEM</th>
                <th style="width: 10%">CANTIDAD</th>
                <th style="width: 10%">UNIDAD</th>
                <th style="width: 44%">DESCRIPCIÓN / ESPECIFICACIÓN</th>
                <th style="width: 14%">P. UNITARIO</th>
                <th style="width: 16%">IMPORTE TOTAL</th>
            </tr>
        </thead>
        <tbody>
            @foreach($order->items as $item)
                <tr>
                    <td class="center">{{ $loop->iteration }}</td>
                    <td class="center">{{ rtrim(rtrim(number_format((float) $item->quantity, 4, ',', '.'), '0'), ',') }}</td>
                    <td class="center">{{ $item->product?->unit_measure_name ?: 'Unidad' }}</td>
                    <td>
                        <p>{{ $item->description ?: $item->product?->name ?: '-' }}</p>
                        @if($item->product?->code)
                            <p class="product-code">Código: {{ $item->product->code }}</p>
                        @endif
                    </td>
                    <td class="number">{{ $currency }} {{ number_format((float) $item->unit_price, 2, ',', '.') }}</td>
                    <td class="number">{{ $currency }} {{ number_format((float) $item->total_amount, 2, ',', '.') }}</td>
                </tr>
            @endforeach
            @for($row = 0; $row < $blankRows; $row++)
                <tr class="blank"><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr>
            @endfor
        </tbody>
    </table>

    <div class="closing">
        <table class="order-footer">
            <tr>
                <td class="issued" style="width: 70%">
                    <p><strong>Orden emitida por:</strong> {{ $order->created_by === 'system' ? $issuer : ($order->created_by ?: $issuer) }}</p>
                    @if($order->created_at)
                        <p><strong>Fecha de registro:</strong> {{ $order->created_at->format('d/m/Y H:i') }}</p>
                    @endif
                    <p><strong>Moneda:</strong> {{ $order->currency_name ?: 'Pesos' }}</p>
                </td>
                <td class="order-total" style="width: 30%">
                    TOTAL DE LA ORDEN
                    <strong>{{ $currency }} {{ number_format((float) $order->total_amount, 2, ',', '.') }}</strong>
                </td>
            </tr>
        </table>
    </div>
    @if($order->notes)
        <p class="notes"><strong>Observaciones:</strong> {{ $order->notes }}</p>
    @endif
</body>
</html>
