<?php

namespace App\Models\Purchases;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseReception extends Model
{
    public const REGISTERED_STATUSES = ['Registrada', 'Con incidencias'];

    protected $guarded = [];

    protected $casts = [
        'received_at' => 'datetime',
    ];

    public function purchaseOrder()
    {
        return $this->belongsTo(PurchaseOrder::class);
    }

    public function purchase()
    {
        return $this->hasOne(Purchase::class);
    }

    public function provider()
    {
        return $this->belongsTo(Provider::class);
    }

    public function items()
    {
        return $this->hasMany(PurchaseReceptionItem::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(PurchaseReceptionAttachment::class);
    }
}
