<?php

namespace App\Services\Purchases;

use App\Models\Purchases\PurchaseOrder;
use App\Models\Purchases\PurchaseReception;
use App\Models\Purchases\PurchaseReceptionItem;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

class PurchaseReceptionBilling
{
    /** La última entrega registrada es el punto de entrada para facturar la orden. */
    public function available(): Builder
    {
        return PurchaseReception::query()
            ->whereIn('status_name', PurchaseReception::REGISTERED_STATUSES)
            ->whereDoesntHave('purchase')
            ->whereHas('purchaseOrder', fn (Builder $order) => $order
                ->where('status_name', PurchaseOrder::RECEIVED_STATUS)
                ->whereHas('receptions', fn (Builder $receptions) => $this->unbilled($receptions)
                    ->whereHas('items', fn (Builder $items) => $items->where('quantity_accepted', '>', 0))))
            ->whereNotExists(fn ($newer) => $newer->selectRaw('1')
                ->from('purchase_receptions as newer')
                ->whereColumn('newer.purchase_order_id', 'purchase_receptions.purchase_order_id')
                ->whereColumn('newer.id', '>', 'purchase_receptions.id')
                ->whereIn('newer.status_name', PurchaseReception::REGISTERED_STATUSES));
    }

    public function acceptedItems(int $orderId): Collection
    {
        return PurchaseReceptionItem::query()
            ->where('quantity_accepted', '>', 0)
            ->whereHas('reception', fn (Builder $reception) => $this->unbilled($reception)
                ->where('purchase_order_id', $orderId))
            ->with(['product', 'purchaseOrderItem'])
            ->orderBy('id')
            ->get();
    }

    public function lines(Collection $items): Collection
    {
        return $items->groupBy('purchase_order_item_id')->map(function (Collection $group) {
            $line = clone $group->first();
            $line->quantity_accepted = $group->sum('quantity_accepted');

            return $line;
        })->values();
    }

    private function unbilled(Builder $receptions): Builder
    {
        return $receptions->whereIn('status_name', PurchaseReception::REGISTERED_STATUSES)
            ->whereDoesntHave('purchase');
    }
}
