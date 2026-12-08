<?php

namespace App\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class ErpLogo
{
    private const PATH = 'branding/logo.png';

    public function contents(): ?string
    {
        return Storage::disk('public')->get(self::PATH);
    }

    public function url(): ?string
    {
        $contents = $this->contents();

        return $contents ? url('media/'.self::PATH).'?v='.substr(hash('sha256', $contents), 0, 16) : null;
    }

    public function replace(UploadedFile $file): string
    {
        $source = @imagecreatefromstring($file->get());
        if (!$source) {
            throw ValidationException::withMessages(['logo' => 'No se pudo leer la imagen del logo.']);
        }
        $width = imagesx($source);
        $height = imagesy($source);
        $scale = min(1, 480 / max($width, $height));
        $image = imagecreatetruecolor(max(1, (int) round($width * $scale)), max(1, (int) round($height * $scale)));
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagecopyresampled($image, $source, 0, 0, 0, 0, imagesx($image), imagesy($image), $width, $height);

        $disk = Storage::disk('public');
        $disk->makeDirectory(dirname(self::PATH));
        $target = $disk->path(self::PATH);
        $temp = tempnam(dirname($target), 'logo-');
        if ($temp === false) {
            throw new RuntimeException('No se pudo preparar el archivo del logo.');
        }
        try {
            if (!imagepng($image, $temp) || !rename($temp, $target)) {
                throw new RuntimeException('No se pudo guardar el logo.');
            }
        } finally {
            if (is_file($temp)) {
                unlink($temp);
            }
        }

        return $this->url() ?? throw new RuntimeException('No se pudo leer el logo guardado.');
    }
}
