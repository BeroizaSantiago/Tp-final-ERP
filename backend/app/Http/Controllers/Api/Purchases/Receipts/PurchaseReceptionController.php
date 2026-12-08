<?php

namespace App\Http\Controllers\Api\Purchases\Receipts;

use App\Http\Controllers\Controller;
use App\Models\Products\Product;
use App\Models\Purchases\PurchaseOrder;
use App\Models\Purchases\PurchaseOrderItem;
use App\Models\Purchases\PurchaseReception;
use App\Models\Purchases\PurchaseReceptionItem;
use App\Models\Stock\InventoryItem;
use App\Models\Stock\StockMovement;
use App\Services\Purchases\PurchaseReceptionBilling;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use App\Models\Purchases\PurchaseReceptionAttachment;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class PurchaseReceptionController extends Controller
{
    public function index(Request $request, PurchaseReceptionBilling $billing): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'string', 'max:50'],
            'provider_id' => ['nullable', 'integer', 'exists:providers,id'],
            'per_page' => ['nullable', 'integer', 'between:5,100'],
            'available_for_purchase' => ['sometimes', 'boolean'],
        ]);

        $query = ($request->boolean('available_for_purchase') ? $billing->available() : PurchaseReception::query())
            ->with([
                'provider',
                'purchaseOrder',
                'items.product',
            ]);

        if (!empty($data['search'])) {
            $search = trim($data['search']);

            $query->where(function ($q) use ($search) {
                $q->where('delivery_note_number', 'like', "%{$search}%")
                    ->orWhere('id', is_numeric($search) ? (int) $search : 0)
                    ->orWhereHas('purchaseOrder', function ($order) use ($search) {
                        $order->where('order_number', 'like', "%{$search}%");
                    })
                    ->orWhereHas('provider', function ($provider) use ($search) {
                        $provider->where('name', 'like', "%{$search}%");
                    });
            });
        }

        if (!empty($data['status'])) {
            $query->where('status_name', $data['status']);
        }

        if (!empty($data['provider_id'])) {
            $query->where('provider_id', $data['provider_id']);
        }

        return response()->json(
            $query->orderByDesc('received_at')
                ->orderByDesc('id')
                ->paginate($data['per_page'] ?? 20)
                ->withQueryString()
        );
    }

    /**
     * Órdenes que todavía tienen cantidades pendientes de recepción.
     */
    public function pendingOrders(Request $request): JsonResponse
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'provider_id' => ['nullable', 'integer', 'exists:providers,id'],
            'per_page' => ['nullable', 'integer', 'between:5,100'],
        ]);

        $query = PurchaseOrder::query()
            ->with([
                'provider',
                'items.product',
                'items.receptionItems.reception',
            ])
            ->whereNotIn('status_name', ['Cancelada', 'Anulada']);

        if (!empty($data['search'])) {
            $search = trim($data['search']);

            $query->where(function ($q) use ($search) {
                $q->where('order_number', 'like', "%{$search}%")
                    ->orWhere('provider_name', 'like', "%{$search}%")
                    ->orWhereHas('provider', function ($provider) use ($search) {
                        $provider->where('name', 'like', "%{$search}%");
                    });
            });
        }

        if (!empty($data['provider_id'])) {
            $query->where('provider_id', $data['provider_id']);
        }

        $orders = $query
            ->orderByDesc('issue_date')
            ->orderByDesc('id')
            ->paginate($data['per_page'] ?? 20)
            ->through(function ($order) {
                $order->items->each(function ($item) {
                    $received = $item->receptionItems
                        ->filter(function ($receptionItem) {
                            return $receptionItem->reception
                                && in_array(
                                    $receptionItem->reception->status_name,
                                    PurchaseReception::REGISTERED_STATUSES,
                                    true
                                );
                        })
                        ->sum(fn ($receptionItem) =>
                            (float) $receptionItem->quantity_received
                        );

                    $item->quantity_received_total = round($received, 4);
                    $item->quantity_pending = round(
                        max(0, (float) $item->quantity - $received),
                        4
                    );
                });

                $order->setAttribute(
                    'has_pending_items',
                    $order->items->contains(
                        fn ($item) => $item->quantity_pending > 0
                    )
                );

                return $order;
            });

        // No mostrar órdenes completamente recibidas.
        $orders->setCollection(
            $orders->getCollection()
                ->filter(fn ($order) => $order->has_pending_items)
                ->values()
        );

        return response()->json($orders);
    }

    public function show(int $purchaseReception, PurchaseReceptionBilling $billing)
    {
        $reception = PurchaseReception::query()
            ->with([
                'provider',
                'purchaseOrder',
                'purchase:id,purchase_reception_id,full_number',
                'items.product',
                'items.purchaseOrderItem',
                'attachments',
            ])
            ->findOrFail($purchaseReception);

        $lines = $billing->available()->whereKey($reception->id)->exists()
            ? $billing->lines($billing->acceptedItems($reception->purchase_order_id))
            : collect();

        return response()->json(['data' => [
            ...$reception->toArray(),
            'purchase_items' => $lines,
        ]]);
    }

    /**
     * Registra una recepción y suma al stock únicamente las unidades aceptadas.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'purchase_order_id' => [
                'required',
                'integer',
                'exists:purchase_orders,id',
            ],
            'received_at' => ['required', 'date'],
            'delivery_note_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'received_by' => ['nullable', 'string', 'max:255'],

            'items' => ['required', 'array', 'min:1'],
            'items.*.purchase_order_item_id' => [
                'required',
                'integer',
                'distinct',
                'exists:purchase_order_items,id',
            ],
            'items.*.quantity_received' => [
                'required',
                'numeric',
                'gt:0',
            ],
            'items.*.quantity_accepted' => [
                'required',
                'numeric',
                'min:0',
            ],
            'items.*.quantity_rejected' => [
                'required',
                'numeric',
                'min:0',
            ],
            'items.*.notes' => [
                'nullable',
                'string',
                'max:5000',
            ],
        ]);

        $reception = DB::transaction(function () use ($data) {
            $order = PurchaseOrder::query()
                ->lockForUpdate()
                ->findOrFail($data['purchase_order_id']);

            if (in_array($order->status_name, ['Cancelada', 'Anulada'], true)) {
                throw ValidationException::withMessages([
                    'purchase_order_id' =>
                        'No se puede recibir una orden cancelada o anulada.',
                ]);
            }

            $orderItems = PurchaseOrderItem::query()
                ->where('purchase_order_id', $order->id)
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $preparedItems = [];

            foreach ($data['items'] as $input) {
                $orderItem = $orderItems->get(
                    (int) $input['purchase_order_item_id']
                );

                if (!$orderItem) {
                    throw ValidationException::withMessages([
                        'items' =>
                            'Todos los productos deben pertenecer a la orden seleccionada.',
                    ]);
                }

                $receivedNow = (float) $input['quantity_received'];
                $accepted = (float) $input['quantity_accepted'];
                $rejected = (float) $input['quantity_rejected'];

                if (abs($receivedNow - ($accepted + $rejected)) > 0.0001) {
                    throw ValidationException::withMessages([
                        'items' =>
                            'La cantidad recibida debe ser igual a la suma de las unidades aceptadas y rechazadas.',
                    ]);
                }

                $alreadyReceived = (float) DB::table(
                    'purchase_reception_items as ri'
                )
                    ->join(
                        'purchase_receptions as r',
                        'r.id',
                        '=',
                        'ri.purchase_reception_id'
                    )
                    ->where('ri.purchase_order_item_id', $orderItem->id)
                    ->whereIn('r.status_name', PurchaseReception::REGISTERED_STATUSES)
                    ->sum('ri.quantity_received');

                $pending = max(
                    0,
                    (float) $orderItem->quantity - $alreadyReceived
                );

                if ($receivedNow > $pending + 0.0001) {
                    throw ValidationException::withMessages([
                        'items' => sprintf(
                            'El producto "%s" tiene %.4f unidades pendientes, pero intentás recibir %.4f.',
                            $orderItem->description,
                            $pending,
                            $receivedNow
                        ),
                    ]);
                }

                if (!$orderItem->product_id) {
                    throw ValidationException::withMessages([
                        'items' =>
                            'Un producto de la orden ya no tiene un producto asociado.',
                    ]);
                }

                $preparedItems[] = [
                    'order_item' => $orderItem,
                    'product_id' => $orderItem->product_id,
                    'received' => $receivedNow,
                    'accepted' => $accepted,
                    'rejected' => $rejected,
                    'notes' => $input['notes'] ?? null,
                ];
            }

            $reception = PurchaseReception::create([
                'purchase_order_id' => $order->id,
                'provider_id' => $order->provider_id,
                'received_at' => $data['received_at'],
                'delivery_note_number' => $data['delivery_note_number'] ?? null,
                'notes' => $data['notes'] ?? null,
                'received_by' => $data['received_by'] ?? 'system',
                'status_name' => collect($preparedItems)
                    ->contains(fn ($item) => $item['rejected'] > 0)
                        ? 'Con incidencias'
                        : 'Registrada',
            ]);

            $stockService = app(StockService::class);

            foreach ($preparedItems as $prepared) {
                $orderItem = $prepared['order_item'];

                PurchaseReceptionItem::create([
                    'purchase_reception_id' => $reception->id,
                    'purchase_order_item_id' => $orderItem->id,
                    'product_id' => $prepared['product_id'],
                    'quantity_received' => $prepared['received'],
                    'quantity_accepted' => $prepared['accepted'],
                    'quantity_rejected' => $prepared['rejected'],
                    'notes' => $prepared['notes'],
                ]);

                // Solo las unidades aceptadas ingresan al inventario.
                if ($prepared['accepted'] <= 0) {
                    continue;
                }

                $product = Product::findOrFail($prepared['product_id']);
                $variant = $stockService->ensureTechnicalVariant($product);

                $inventoryItem = InventoryItem::firstOrCreate(
                    [
                        'product_id' => $product->id,
                        'product_variant_id' => $variant->id,
                        'branch_name' => 'SUCURSAL',
                        'warehouse_name' => 'DEPÓSITO PRINCIPAL',
                    ],
                    [
                        'product_external_id' => $product->external_id,
                        'product_variant_external_id' => $variant->external_id,
                        'code' => $product->code,
                        'bar_code' => $product->bar_code,
                        'reference_code' => $product->reference_code,
                        'product_name' => $product->name,
                        'current_stock' => 0,
                        'currency_symbol' => '$',
                    ]
                );

                // Bloquea el registro para evitar lecturas de stock simultáneas.
                $inventoryItem = InventoryItem::query()
                    ->lockForUpdate()
                    ->findOrFail($inventoryItem->id);

                $before = (float) $inventoryItem->current_stock;
                $after = $before + $prepared['accepted'];

                $inventoryItem->update([
                    'current_stock' => $after,
                ]);

                StockMovement::create([
                    'inventory_item_id' => $inventoryItem->id,
                    'movement_type' => 'purchase',
                    'quantity' => $prepared['accepted'],
                    'stock_before' => $before,
                    'stock_after' => $after,
                    'reference_type' => 'purchase_reception',
                    'reference_id' => $reception->id,
                    'notes' => 'Recepción de orden ' . $order->order_number,
                ]);

                $stockService->recalculateVariantStock($variant);
                $stockService->recalculateProductStock($product);
            }

            // Actualizar el estado de la orden a partir de todas sus recepciones.
            $allReceived = true;
            $anyReceived = false;

            foreach ($orderItems as $orderItem) {
                $receivedTotal = (float) DB::table(
                    'purchase_reception_items as ri'
                )
                    ->join(
                        'purchase_receptions as r',
                        'r.id',
                        '=',
                        'ri.purchase_reception_id'
                    )
                    ->where('ri.purchase_order_item_id', $orderItem->id)
                    ->whereIn('r.status_name', PurchaseReception::REGISTERED_STATUSES)
                    ->sum('ri.quantity_received');

                if ($receivedTotal > 0) {
                    $anyReceived = true;
                }

                if ($receivedTotal < (float) $orderItem->quantity - 0.0001) {
                    $allReceived = false;
                }
            }

            $order->update([
                'status_name' => $allReceived
                    ? PurchaseOrder::RECEIVED_STATUS
                    : ($anyReceived
                        ? 'Parcialmente recibida'
                        : 'Pendiente'),
            ]);

            return $reception->load([
                'provider',
                'purchaseOrder',
                'items.product',
                'items.purchaseOrderItem',
            ]);
        });

        return response()->json([
            'message' => 'Recepción registrada correctamente.',
            'data' => $reception,
        ], 201);
    }


    /**
    * Guarda remitos, fotos de incidencias y otros documentos.
    */
    public function uploadAttachments(
        Request $request,
        int $purchaseReception
    ): JsonResponse {
        $data = $request->validate([
            'attachments' => ['required', 'array', 'min:1', 'max:10'],

            'attachments.*.file' => [
                'required',
                'file',
                'max:10240',
                'mimes:pdf,jpg,jpeg,png,webp',
            ],

            'attachments.*.type' => [
                'required',
                Rule::in([
                    'delivery_note',
                    'incidence_photo',
                    'other',
                ]),
            ],

            'attachments.*.purchase_reception_item_id' => [
                'nullable',
                'integer',
                'exists:purchase_reception_items,id',
            ],

            'attachments.*.description' => [
                'nullable',
                'string',
                'max:1000',
            ],
        ]);

        $reception = PurchaseReception::findOrFail($purchaseReception);

        // Verificar que los detalles indicados pertenezcan a esta recepción.
        foreach ($data['attachments'] as $index => $attachment) {
            if (empty($attachment['purchase_reception_item_id'])) {
                continue;
            }

            $belongsToReception = PurchaseReceptionItem::query()
                ->whereKey($attachment['purchase_reception_item_id'])
                ->where('purchase_reception_id', $reception->id)
                ->exists();

            if (!$belongsToReception) {
                throw ValidationException::withMessages([
                    "attachments.$index.purchase_reception_item_id" =>
                        'El detalle seleccionado no pertenece a esta recepción.',
                ]);
            }
        }

        $saved = [];

        try {
            DB::transaction(function () use (
                $data,
                $reception,
                $request,
                &$saved
            ) {
                foreach ($data['attachments'] as $attachment) {
                    $file = $attachment['file'];

                    $path = $file->store(
                        "purchase-receptions/{$reception->id}",
                        'local'
                    );

                    if (!$path) {
                        throw new \RuntimeException(
                            'No se pudo guardar uno de los archivos.'
                        );
                    }

                    $saved[] = $path;

                    $record = PurchaseReceptionAttachment::create([
                        'purchase_reception_id' => $reception->id,
                        'purchase_reception_item_id' =>
                            $attachment['purchase_reception_item_id'] ?? null,
                        'type' => $attachment['type'],
                        'original_name' => $file->getClientOriginalName(),
                        'file_path' => $path,
                        'mime_type' => $file->getMimeType()
                            ?: 'application/octet-stream',
                        'file_size' => $file->getSize(),
                        'description' => $attachment['description'] ?? null,
                        'uploaded_by' => $request->user()?->name ?? 'system',
                    ]);

                    $record->makeVisible('file_path');
                }
            });
        } catch (\Throwable $exception) {
            // La transacción revierte los registros; borrar también
            // los archivos físicos que hayan llegado a guardarse.
            foreach ($saved as $path) {
                Storage::disk('local')->delete($path);
            }

            throw $exception;
        }

        return response()->json([
            'message' => 'Archivos adjuntados correctamente.',
            'data' => $reception->attachments()->latest()->get()
                ->makeVisible('file_path'),
        ], 201);
    }

    /**
    * Elimina un adjunto perteneciente a una recepción concreta.
    */
    public function deleteAttachment(
        int $purchaseReception,
        int $attachment
    ): JsonResponse {
        $reception = PurchaseReception::findOrFail($purchaseReception);

        $record = $reception->attachments()
            ->whereKey($attachment)
            ->firstOrFail();

        Storage::disk('local')->delete($record->file_path);

        $record->delete();

        return response()->json([
            'message' => 'Adjunto eliminado correctamente.',
        ]);
    }

    /**
    * Los usuarios pueden abrir o descargar los archivos guardados
    */
    public function downloadAttachment(
        int $purchaseReception,
        int $attachment
    ) {
        $reception = PurchaseReception::findOrFail($purchaseReception);

        $record = $reception->attachments()
            ->whereKey($attachment)
            ->firstOrFail();

        abort_unless(
            Storage::disk('local')->exists($record->file_path),
            404,
            'El archivo no existe en el almacenamiento.'
        );

        return Storage::disk('local')->response(
            $record->file_path,
            $record->original_name,
            [
                'Content-Type' => $record->mime_type,
                'X-Content-Type-Options' => 'nosniff',
            ]
        );
    }

}
