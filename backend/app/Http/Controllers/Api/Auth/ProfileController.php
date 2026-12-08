<?php

namespace App\Http\Controllers\Api\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateProfilePasswordRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ProfileController extends Controller
{
    use FormatsUserPayload;

    public function show(Request $request): JsonResponse
    {
        return response()->json(['profile' => $this->profile($request->user())]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['nullable', 'string', 'max:100'],
            'username' => ['nullable', 'string', 'max:100', Rule::unique('users')->ignore($user)],
            'email' => ['required', 'email', 'max:255', Rule::unique('users')->ignore($user)],
        ], [
            'first_name.required' => 'Ingresá tu nombre.',
            'email.required' => 'Ingresá un correo electrónico.',
            'email.email' => 'Ingresá un correo electrónico válido.',
            'email.unique' => 'Ya existe una cuenta con ese correo.',
            'username.unique' => 'Ya existe una cuenta con ese nombre de usuario.',
        ]);

        $user->fill($data);
        $user->name = trim($user->first_name.' '.$user->last_name);
        if ($user->isDirty('email')) {
            $user->email_verified_at = null;
        }
        $user->save();

        return response()->json(['profile' => $this->profile($user), 'user' => $this->payload($user)]);
    }

    public function updatePassword(UpdateProfilePasswordRequest $request): JsonResponse
    {
        $request->user()->update(['password' => $request->validated('password')]);

        return response()->json(['message' => 'Contraseña actualizada correctamente.']);
    }

    private function profile(User $user): array
    {
        return [
            'first_name' => $user->first_name ?: $user->name,
            'last_name' => $user->last_name,
            'username' => $user->username,
            'email' => $user->email,
        ];
    }
}
