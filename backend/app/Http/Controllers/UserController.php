<?php

namespace App\Http\Controllers;

use App\Http\Requests\UpdateProfilePasswordRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

/**
 * Controlador de Usuario.
 *
 * Coordina las solicitudes, validaciones y respuestas del módulo Usuario del ERP.
 */
class UserController extends Controller
{
    public function edit(Request $request): View
    {
        return view('users.profile', ['user' => $request->user()]);
    }

    public function updatePassword(UpdateProfilePasswordRequest $request): RedirectResponse
    {
        $request->user()->update([
            'password' => $request->validated('password'),
        ]);

        return back()->with('success', 'Contraseña actualizada correctamente.');
    }
}
