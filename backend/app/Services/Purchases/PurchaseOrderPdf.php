<?php

namespace App\Services\Purchases;

use App\Models\Purchases\PurchaseOrder;
use App\Services\ErpLogo;
use Dompdf\Dompdf;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class PurchaseOrderPdf
{
    private const FORMAT_VERSION = 5;

    public function __construct(private readonly ErpLogo $logo) {}

    public function path(PurchaseOrder $order): string
    {
        return $this->pathForLogo($order, $this->logo->contents());
    }

    private function pathForLogo(PurchaseOrder $order, ?string $logo): string
    {
        $reference = substr(hash('sha256', self::FORMAT_VERSION.':'.$order->order_number.':'.hash('sha256', $logo ?? '')), 0, 16);

        return "purchase-orders/{$order->id}-{$reference}.pdf";
    }

    public function filename(PurchaseOrder $order): string
    {
        $number = Str::slug($order->order_number) ?: $order->id;

        return "orden-de-compra-{$number}.pdf";
    }

    public function store(PurchaseOrder $order): string
    {
        $order->loadMissing('provider', 'items.product');
        $logo = $this->logo->contents();
        $path = $this->pathForLogo($order, $logo);
        if (!Storage::disk('local')->put($path, $this->render($order, $logo))) {
            throw new RuntimeException('No se pudo guardar el PDF de la orden de compra.');
        }

        return $path;
    }

    private function render(PurchaseOrder $order, ?string $logo): string
    {
        $pdf = new Dompdf();
        $logoFile = null;
        try {
            if ($logo !== null) {
                $disk = Storage::disk('local');
                $disk->makeDirectory('purchase-orders/render');
                $directory = $disk->path('purchase-orders/render');
                $logoFile = tempnam($directory, 'logo-');
                if ($logoFile === false || file_put_contents($logoFile, $logo) !== strlen($logo)) {
                    throw new RuntimeException('No se pudo preparar el logo para el PDF.');
                }
                $pdf->getOptions()->setChroot($directory);
                $pdf->setBasePath($directory);
            }

            $pdf->setPaper('A4');
            $pdf->loadHtml(view('purchases.purchase-orders.pdf', [
                'order' => $order,
                'issuer' => config('app.name'),
                'logo' => $logoFile ? basename($logoFile) : null,
            ])->render(), 'UTF-8');
            $pdf->render();

            $document = $pdf->output();
            if ($logoFile && !preg_match('~/Subtype\s*/Image\b~', $document)) {
                throw new RuntimeException('No se pudo incorporar el logo al PDF.');
            }

            return $document;
        } finally {
            if ($logoFile && is_file($logoFile)) {
                unlink($logoFile);
            }
        }
    }
}
