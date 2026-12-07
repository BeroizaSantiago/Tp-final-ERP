<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_reception_attachments', function (Blueprint $table) {
            $table->id();

            $table->foreignId('purchase_reception_id')
                ->constrained('purchase_receptions')
                ->cascadeOnDelete();

            $table->unsignedBigInteger('purchase_reception_item_id')->nullable();

            $table->foreign('purchase_reception_item_id', 'pra_item_fk')
                ->references('id')
                ->on('purchase_reception_items')
                ->nullOnDelete();

            $table->string('type', 30)->default('incidence_photo');
            // delivery_note, incidence_photo, other

            $table->string('original_name');
            $table->string('file_path');
            $table->string('mime_type', 100);
            $table->unsignedBigInteger('file_size');

            $table->string('description')->nullable();
            $table->string('uploaded_by')->nullable();

            $table->timestamps();

            $table->index([
                'purchase_reception_id',
                'type',
            ]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_reception_attachments');
    }
};
