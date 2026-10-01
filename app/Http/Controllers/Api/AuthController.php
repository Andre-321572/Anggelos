<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CourierProfile;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * Inscription d'un client (Société ou Particulier)
     */
    public function registerClient(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'phone' => 'required|string|max:30|unique:users',
            'password' => 'required|string|min:6',
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'role' => 'client',
            'password' => Hash::make($validated['password']),
        ]);

        $token = $user->createToken('anggelos_client_token')->plainTextToken;

        return response()->json([
            'message' => 'Compte client créé avec succès',
            'user' => $user,
            'token' => $token,
        ], 201);
    }

    /**
     * Inscription d'un livreur avec soumission KYC (Pièce d'identité + photo véhicule)
     */
    public function registerCourier(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'phone' => 'required|string|max:30|unique:users',
            'password' => 'required|string|min:6',
            'id_card_type' => 'required|string|in:CNI,Passport,Carte Electeur',
            'id_card_number' => 'nullable|string|max:100',
            'id_card_recto' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:10240',
            'id_card_verso' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:10240',
            'id_card_image' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:10240',
            'vehicle_type' => 'required|string|in:Motorcycle,Bicycle,Car,Van',
            'vehicle_plate' => 'nullable|string|max:50',
            'vehicle_plate_photo' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:10240',
            'vehicle_photo' => 'required|image|mimes:jpeg,png,jpg,webp|max:10240',
        ]);

        // Validation additionnelle : recto + verso obligatoires si id_card_image non fourni
        if (!$request->hasFile('id_card_image') && (!$request->hasFile('id_card_recto') || !$request->hasFile('id_card_verso'))) {
            throw ValidationException::withMessages([
                'id_card_recto' => ['Les photos recto et verso de la pièce d\'identité sont obligatoires.'],
            ]);
        }

        // Validation additionnelle : photo de plaque obligatoire si la plaque est renseignée
        if (!empty($validated['vehicle_plate']) && !$request->hasFile('vehicle_plate_photo')) {
            throw ValidationException::withMessages([
                'vehicle_plate_photo' => ['La photo de la plaque d\'immatriculation est obligatoire lorsque le numéro de plaque est renseigné.'],
            ]);
        }

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'role' => 'courier',
            'password' => Hash::make($validated['password']),
        ]);

        // Stockage sécurisé des pièces d'identité & du véhicule
        $idCardRectoPath = $request->hasFile('id_card_recto')
            ? $request->file('id_card_recto')->store('kyc/id_cards/recto', 'public')
            : null;

        $idCardVersoPath = $request->hasFile('id_card_verso')
            ? $request->file('id_card_verso')->store('kyc/id_cards/verso', 'public')
            : null;

        $legacyIdCardPath = $request->hasFile('id_card_image')
            ? $request->file('id_card_image')->store('kyc/id_cards', 'public')
            : ($idCardRectoPath ?? $idCardVersoPath);

        $vehiclePhotoPath = $request->file('vehicle_photo')->store('kyc/vehicles/photos', 'public');

        $vehiclePlatePhotoPath = $request->hasFile('vehicle_plate_photo')
            ? $request->file('vehicle_plate_photo')->store('kyc/vehicles/plates', 'public')
            : null;

        $profile = CourierProfile::create([
            'user_id' => $user->id,
            'id_card_type' => $validated['id_card_type'],
            'id_card_number' => $validated['id_card_number'] ?? null,
            'id_card_recto_path' => $idCardRectoPath ?? $legacyIdCardPath,
            'id_card_verso_path' => $idCardVersoPath,
            'id_card_image_path' => $legacyIdCardPath,
            'vehicle_type' => $validated['vehicle_type'],
            'vehicle_plate' => $validated['vehicle_plate'] ?? null,
            'vehicle_plate_photo_path' => $vehiclePlatePhotoPath,
            'vehicle_photo_path' => $vehiclePhotoPath,
            'status' => 'pending', // Validation Admin obligatoire
        ]);

        $token = $user->createToken('anggelos_courier_token')->plainTextToken;

        return response()->json([
            'message' => 'Inscription enregistrée. Votre dossier KYC complet (Recto/Verso ID, Plaque & Engin) est en attente de validation par l\'administration.',
            'user' => $user->load('courierProfile'),
            'token' => $token,
        ], 201);
    }

    /**
     * Connexion générique (Client, Livreur, Admin)
     */
    public function login(Request $request)
    {
        $validated = $request->validate([
            'email' => 'required|string|email',
            'password' => 'required|string',
        ]);

        $user = User::where('email', $validated['email'])->first();

        if (!$user || !Hash::check($validated['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Identifiants incorrects.'],
            ]);
        }

        if (!$user->is_active) {
            return response()->json(['message' => 'Compte désactivé. Veuillez contacter l\'administration.'], 403);
        }

        $token = $user->createToken('anggelos_auth_token')->plainTextToken;

        return response()->json([
            'message' => 'Connexion réussie',
            'user' => $user->load('courierProfile'),
            'token' => $token,
        ]);
    }

    /**
     * Profil de l'utilisateur connecté
     */
    public function me(Request $request)
    {
        return response()->json([
            'user' => $request->user()->load('courierProfile'),
        ]);
    }

    /**
     * Enregistrer le token de notifications push Expo
     */
    public function savePushToken(Request $request)
    {
        $request->validate([
            'push_token' => 'required|string',
        ]);

        $user = $request->user();
        $user->expo_push_token = $request->push_token;
        $user->save();

        return response()->json([
            'message' => 'Token de notifications enregistré avec succès',
        ]);
    }

    /**
     * Mettre à jour le profil (Nom, Téléphone, Photo de profil)
     */
    public function updateProfile(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'phone' => 'sometimes|required|string|max:30|unique:users,phone,' . $user->id,
            'avatar' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:5120',
        ]);

        if (isset($validated['name'])) {
            $user->name = $validated['name'];
        }

        if (isset($validated['phone'])) {
            $user->phone = $validated['phone'];
        }

        if ($request->hasFile('avatar')) {
            if ($user->avatar && Storage::disk('public')->exists($user->avatar)) {
                Storage::disk('public')->delete($user->avatar);
            }
            $user->avatar = $request->file('avatar')->store('avatars', 'public');
        }

        $user->save();

        return response()->json([
            'message' => 'Profil mis à jour avec succès',
            'user' => $user->fresh()->load('courierProfile'),
        ]);
    }

    /**
     * Changer le mot de passe utilisateur
     */
    public function changePassword(Request $request)
    {
        $user = $request->user();

        $validated = $request->validate([
            'current_password' => 'required|string',
            'new_password' => 'required|string|min:6|confirmed',
        ]);

        if (!Hash::check($validated['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Le mot de passe actuel est incorrect.'],
            ]);
        }

        $user->password = Hash::make($validated['new_password']);
        $user->save();

        return response()->json([
            'message' => 'Mot de passe modifié avec succès.',
        ]);
    }

    /**
     * Déconnexion
     */
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Déconnexion réussie']);
    }
}
