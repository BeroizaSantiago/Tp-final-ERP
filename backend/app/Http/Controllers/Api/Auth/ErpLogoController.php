<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Services\ErpLogo;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ErpLogoController extends Controller
{
    public function update(Request $request, ErpLogo $logo): JsonResponse
    {
        $data = $request->validate([
            'logo' => ['required', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048', 'dimensions:max_width=2048,max_height=2048'],
        ], [
            'logo.required' => 'Seleccioná una imagen.',
            'logo.image' => 'El archivo debe ser una imagen.',
            'logo.mimes' => 'Usá una imagen PNG, JPG o WebP.',
            'logo.max' => 'El logo debe pesar hasta 2 MB.',
            'logo.dimensions' => 'La imagen puede medir hasta 2048 × 2048 píxeles.',
        ]);

        return response()->json(['logo_url' => $logo->replace($data['logo'])]);
    }
}
