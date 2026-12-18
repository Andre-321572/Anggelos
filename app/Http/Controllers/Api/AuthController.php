<?php

namespace App\Http\Controllers\Api;

use App\Support\Base64Uploads;
use App\Support\Vehicles;
use App\Http\Controllers\Controller;
use App\Models\CourierProfile;
use App\Models\User;
use App\Notifications\AdminAlert;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /** Photos du dossier livreur, avec leur nom affiché dans les messages d'erreur. */
    private const KYC_PHOTOS = ['id_card_recto', 'id_card_verso', 'vehicle_photo', 'vehicle_plate_photo'];

    private const PHOTO_NAMES = [
        'id_card_recto' => 'La photo recto de la pièce d\'identité',
        'id_card_verso' => 'La photo verso de la pièce d\'identité',
        'vehicle_photo' => 'La photo du véhicule',
        'vehicle_plate_photo' => 'La photo de la plaque d\'immatriculation',
        'avatar' => 'La photo de profil',
    ];

    /** Messages en français pour une photo illisible ou trop lourde. */
    private static function photoMessages(): array
    {
        $messages = [];
        foreach (self::PHOTO_NAMES as $field => $name) {
            $messages["$field.image"] = "$name est illisible : reprenez la photo.";
            $messages["$field.mimes"] = "$name doit être une image JPEG, PNG ou WebP.";
            $messages["$field.max"] = "$name est trop lourde : reprenez-la.";
        }

        return $messages;
    }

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

        // L'administration est prévenue de chaque nouveau client
        AdminAlert::toAdmins(AdminAlert::newClient($user));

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
        // Photos du dossier envoyées en base64 par l'application (envoi de fichier bloqué par l'hébergeur)
        Base64Uploads::apply($request, self::KYC_PHOTOS);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'phone' => 'required|string|max:30|unique:users',
            'password' => 'required|string|min:6',
            // Pièce d'identité : informations + photos recto/verso
            'id_card_type' => 'required|string|in:CNI,Passport,Carte Electeur',
            'id_card_number' => 'required|string|max:100',
            'id_card_recto' => 'required|image|mimes:jpeg,png,jpg,webp|max:10240',
            'id_card_verso' => 'required|image|mimes:jpeg,png,jpg,webp|max:10240',
            // Moyen de déplacement : Moto, Voiture ou Van, tous immatriculés
            'vehicle_type' => 'required|string|' . Vehicles::rule(),
            'vehicle_plate' => 'required|string|max:50',
            'vehicle_photo' => 'required|image|mimes:jpeg,png,jpg,webp|max:10240',
            'vehicle_plate_photo' => 'required|image|mimes:jpeg,png,jpg,webp|max:10240',
        ], [
            'id_card_number.required' => 'Le numéro de la pièce d\'identité est obligatoire.',
            'id_card_recto.required' => 'La photo recto de la pièce d\'identité est obligatoire.',
            'id_card_verso.required' => 'La photo verso de la pièce d\'identité est obligatoire.',
            'vehicle_type.in' => 'Choisissez Moto, Voiture, Van ou Camion de déménagement.',
            'vehicle_plate.required' => 'Le numéro de plaque d\'immatriculation est obligatoire.',
            'vehicle_photo.required' => 'La photo du véhicule est obligatoire.',
            'vehicle_plate_photo.required' => 'La photo de la plaque d\'immatriculation est obligatoire.',
        ] + self::photoMessages());

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'role' => 'courier',
            'password' => Hash::make($validated['password']),
        ]);

        // Stockage des pièces d'identité & du véhicule (dossier transmis à l'admin)
        $idCardRectoPath = $request->file('id_card_recto')->store('kyc/id_cards/recto', 'public');
        $idCardVersoPath = $request->file('id_card_verso')->store('kyc/id_cards/verso', 'public');
        $vehiclePhotoPath = $request->file('vehicle_photo')->store('kyc/vehicles/photos', 'public');
        $vehiclePlatePhotoPath = $request->file('vehicle_plate_photo')->store('kyc/vehicles/plates', 'public');

        $profile = CourierProfile::create([
            'user_id' => $user->id,
            'id_card_type' => $validated['id_card_type'],
            'id_card_number' => $validated['id_card_number'],
            'id_card_recto_path' => $idCardRectoPath,
            'id_card_verso_path' => $idCardVersoPath,
            'id_card_image_path' => $idCardRectoPath,
            'vehicle_type' => $validated['vehicle_type'],
            'vehicle_plate' => $validated['vehicle_plate'],
            'vehicle_plate_photo_path' => $vehiclePlatePhotoPath,
            'vehicle_photo_path' => $vehiclePhotoPath,
            'status' => 'pending', // Validation Admin obligatoire
        ]);

        $token = $user->createToken('anggelos_courier_token')->plainTextToken;

        // Dossier à vérifier : l'administration est prévenue
        AdminAlert::toAdmins(AdminAlert::newCourier($user->setRelation('courierProfile', $profile)));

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
        $validated = $request->validate([
            'push_token' => 'required|string|max:255',
        ]);

        $user = $request->user();

        // Un téléphone = un compte : si quelqu'un d'autre s'était connecté sur ce téléphone,
        // il ne doit plus y recevoir ses alertes
        User::where('expo_push_token', $validated['push_token'])
            ->whereKeyNot($user->id)
            ->update(['expo_push_token' => null]);

        $user->expo_push_token = $validated['push_token'];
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

        // Photo de profil envoyée en base64 par l'application (envoi de fichier bloqué par l'hébergeur)
        Base64Uploads::apply($request, ['avatar']);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'phone' => 'sometimes|required|string|max:30|unique:users,phone,' . $user->id,
            'avatar' => 'nullable|image|mimes:jpeg,png,jpg,webp|max:5120',
        ], self::photoMessages());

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
        $user = $request->user();
        $user->currentAccessToken()->delete();

        // Plus d'alertes sur ce téléphone une fois déconnecté
        $user->forceFill(['expo_push_token' => null])->save();

        // Un livreur déconnecté passe hors ligne : il ne reçoit plus de courses
        $user->courierProfile()->where('is_online', true)->update(['is_online' => false]);

        return response()->json(['message' => 'Déconnexion réussie']);
    }
}
