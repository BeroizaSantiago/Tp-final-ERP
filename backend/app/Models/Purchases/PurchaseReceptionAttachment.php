<?php

namespace App\Models\Purchases;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseReceptionAttachment extends Model
{
    protected $guarded = [];

    protected $hidden = [
        'file_path',
    ];

    public function reception(): BelongsTo
    {
        return $this->belongsTo(
            PurchaseReception::class,
            'purchase_reception_id'
        );
    }

    public function receptionItem(): BelongsTo
    {
        return $this->belongsTo(
            PurchaseReceptionItem::class,
            'purchase_reception_item_id'
        );
    }
}
