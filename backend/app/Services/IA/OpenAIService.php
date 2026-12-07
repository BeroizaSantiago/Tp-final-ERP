<?php

namespace App\Services\IA;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Cache;
use RuntimeException;

class OpenAIService
{
    public function generarTexto(string $instruccion): array
    {
        $cooldown = 'openai:cooldown:'.hash('sha256', (string) config('openai.api_key').'|'.config('openai.model'));
        if (Cache::has($cooldown)) {
            throw new RuntimeException('OpenAI está en pausa temporal.');
        }

        $certificado = config('gemini.verify');
        $cliente = Http::withToken(config('openai.api_key'))->acceptJson()
            ->connectTimeout(5)->timeout(25);
        if (is_string($certificado) && is_file($certificado)) {
            $cliente = $cliente->withOptions(['verify' => $certificado]);
        }

        $respuesta = $cliente->post('https://api.openai.com/v1/responses', [
            'model' => config('openai.model'),
            'input' => $instruccion,
            'store' => false,
            'max_output_tokens' => 1500,
        ]);

        if (!$respuesta->successful()) {
            $status = $respuesta->status();
            if (in_array($status, [401, 403, 429], true) || $status >= 500) {
                Cache::put($cooldown, true, now()->addMinutes(
                    $respuesta->json('error.code') === 'insufficient_quota' ? 5 : 2
                ));
            }
            throw new RuntimeException('OpenAI no pudo responder (HTTP '.$respuesta->status().').');
        }

        $texto = collect($respuesta->json('output', []))
            ->where('type', 'message')->flatMap(fn ($mensaje) => $mensaje['content'] ?? [])
            ->where('type', 'output_text')->pluck('text')->implode("\n");

        if (trim($texto) === '') {
            throw new RuntimeException('OpenAI no devolvió texto.');
        }

        return ['texto' => $texto, 'modelo' => 'openai:'.$respuesta->json('model', config('openai.model'))];
    }
}
