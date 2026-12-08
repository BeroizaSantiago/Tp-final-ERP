<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchases', function (Blueprint $table) {
            $table->foreignId('purchase_reception_id')->nullable()->unique()
                ->constrained('purchase_receptions')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('purchases', function (Blueprint $table) {
            $table->dropForeign(['purchase_reception_id']);
            $table->dropUnique(['purchase_reception_id']);
            $table->dropColumn('purchase_reception_id');
        });
    }
};
