<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Connexion Administrateur - Anggelos</title>
    <link rel="icon" type="image/png" href="{{ asset('images/logo.png') }}">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-50 text-slate-900 min-h-screen flex items-center justify-center p-4 font-sans">
    
    <div class="w-full max-w-md p-8 rounded-2xl bg-white border border-slate-200 shadow-xl">
        
        <div class="text-center mb-8">
            <div class="w-24 h-24 rounded-2xl bg-blue-50 border border-blue-100 p-2 flex items-center justify-center mx-auto mb-4 shadow-sm">
                <img src="{{ asset('images/logo.png') }}" alt="Anggelos Logo" class="max-h-full max-w-full object-contain">
            </div>
            <h1 class="text-2xl font-black text-blue-700 tracking-wide">ANGGELOS ADMIN</h1>
            <p class="text-slate-500 text-sm mt-1 font-medium">Espace de gestion logistique & modération KYC</p>
        </div>

        @if($errors->any())
            <div class="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
                {{ $errors->first() }}
            </div>
        @endif

        <form action="{{ route('admin.login') }}" method="POST" class="space-y-5">
            @csrf

            <div>
                <label for="email" class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Adresse E-mail Admin</label>
                <input type="email" name="email" id="email" required value="{{ old('email') }}" 
                    class="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition font-medium"
                    placeholder="admin@anggelos.com">
            </div>

            <div>
                <label for="password" class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Mot de passe</label>
                <input type="password" name="password" id="password" required 
                    class="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition font-medium"
                    placeholder="••••••••">
            </div>

            <button type="submit" 
                class="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 text-white font-bold text-sm hover:from-blue-700 hover:to-emerald-700 transition shadow-lg shadow-blue-600/20 active:scale-[0.99]">
                Se Connecter au Dashboard
            </button>
        </form>

        <div class="mt-8 text-center text-xs text-slate-400 font-medium">
            Anggelos Delivery Management System &copy; {{ date('Y') }}
        </div>
    </div>

</body>
</html>
