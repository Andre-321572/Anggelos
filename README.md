# 🚀 Anggelos - Plateforme Intelligente de Gestion de Livraisons & Livreurs

[![Laravel](https://img.shields.io/badge/Laravel-12.0-FF2D20?style=for-the-badge&logo=laravel)](https://laravel.com)
[![React Native](https://img.shields.io/badge/React_Native-Mobile-61DAFB?style=for-the-badge&logo=react)](https://reactnative.dev)
[![OpenStreetMap](https://img.shields.io/badge/OpenStreetMap-Leaflet-7EBC6F?style=for-the-badge&logo=openstreetmap)](https://leafletjs.com)
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)

**Anggelos** est un système complet et automatisé de gestion de livraisons express en temps réel, connectant les particuliers et entreprises avec des livreurs indépendants rigoureusement vérifiés.

---

## 🎯 1. Analyse du Problème & Objectifs Métier

Dans le secteur de la logistique du dernier kilomètre, les défis majeurs sont :
1. **La sécurité et la vérification des livreurs** : Risques de fraudes, vols ou usurpations d'identité.
2. **Le suivi en temps réel sans frais de cartographie exorbitants** : Dépendance vis-à-vis d'APIs payantes (Google Maps).
3. **L'expérience client & livreur** : Communication instantanée (appels directs, statuts en temps réel).

### Solution **Anggelos** :
- **Flux KYC Obligatoire (Admin Verification)** : Tout livreur s'inscrit avec ses pièces d'identité (CNI, Passport, Carte d'électeur) et la photo de son engin. Le compte reste inactif (`pending`) jusqu'à validation manuelle par l'administrateur.
- **Cartographie OpenSource Leaflet / OpenStreetMap** : Géolocalisation interactive et calcul d'itinéraires 100% open-source, sans coûts par requête.
- **Plateforme Hybride** : Backend API REST + Dashboard Web d'administration Laravel Blade et Application Mobile Cross-Platform React Native (`/mobile`).

---

## 🏗️ 2. Architecture Système

```mermaid
graph TD
    subgraph Clients & Livreurs
        C[Client App / Web] -->|Demande de Livraison| API[Laravel REST API]
        L[Livreur App React Native] -->|Soumission KYC & Maj Statut| API
        L -->|Appel Téléphonique tel:| R[Destinataire Colis]
    end

    subgraph Administration & Core Backend
        API --> DB[(Base de Données MySQL / SQLite)]
        API -->|Modération KYC & Live Tracking| Admin[Dashboard Admin Blade + Leaflet]
        Admin -->|Approbation / Rejet| DB
    end
```

---

## 💻 3. Backend & Dashboard Admin (Laravel 12)

Le backend gère la logique métier, la sécurité Sanctum, le stockage sécurisé des documents KYC et le tableau de bord d'administration.

### Core Architecture :
- **Controllers API** :
  - `Api/AuthController.php` : Inscription Client, Inscription Livreur (upload CNI + Photo engin), Authentification Sanctum.
  - `Api/CourierController.php` : Gestion de disponibilité (`is_online`), mise à jour des coordonnées GPS, acceptation des livraisons, mise à jour des étapes (`picked_up`, `in_transit`, `delivered`).
  - `Api/ClientDeliveryController.php` : Création de course, calcul du tarif, suivi en temps réel de la position du livreur.
- **Administration Web (`/admin`)** :
  - Dashboard d'analyse métrique (Courses actives, Livreurs en attente, Revenus).
  - Centre de vérification KYC : Inspection en plein écran de la CNI et du moyen de transport avant approbation/rejet avec motif.
  - Carte globale d'activité Leaflet.js.

---

## 📱 4. Application Mobile (React Native)

L'application mobile située dans le dossier `mobile/` offre deux interfaces selon le rôle de l'utilisateur :

1. **Espace Livreur** :
   - Inscription avec sélection de pièces justificatives (CNI + Engin).
   - Écran de blocage avec statut *En cours de validation par l'administration*.
   - Une fois validé : Switch En Ligne / Hors Ligne.
   - Réception des alertes de livraison proches.
   - Boutons d'action : *Accepter la course*, *Colis Ramassé*, *En Transit*, *Livré*.
   - **Bouton d'Appel Rapide (`tel:`)** pour joindre directement le destinataire.

2. **Espace Client (Société / Particulier)** :
   - Formulaire intuitif de demande de livraison avec sélection des points de départ/arrivée sur carte OpenStreetMap.
   - Saisie du nom et numéro du destinataire.
   - Estimation du coût et validation.
   - Suivi en direct du livreur sur la carte.

---

## 🗄️ 5. Schéma de Base de Données

```sql
-- Utilisateurs
users (
    id, name, email, phone, password, role ('admin', 'courier', 'client'), avatar, created_at
)

-- Profils Livreurs & KYC
courier_profiles (
    id, user_id, id_card_type, id_card_number, id_card_image_path,
    vehicle_type, vehicle_plate, vehicle_photo_path,
    status ('pending', 'approved', 'rejected'), rejection_reason,
    is_online, current_latitude, current_longitude, updated_at
)

-- Livraisons
deliveries (
    id, tracking_code, client_id, courier_id,
    pickup_address, pickup_lat, pickup_lng,
    dropoff_address, dropoff_lat, dropoff_lng,
    recipient_name, recipient_phone, parcel_description,
    delivery_fee, status ('pending', 'accepted', 'picked_up', 'in_transit', 'delivered', 'cancelled'),
    created_at, delivered_at
)
```

---

## ⚙️ 6. Stratégie d'Automatisations & Workflow

1. **Workflow KYC Automatisé** :
   - Lors de l'inscription d'un livreur, le statut passe automatiquement à `pending`.
   - L'admin reçoit une notification dans son tableau de bord.
   - En cas d'approbation, un e-mail/notification push débloque l'application du livreur.
2. **Dispatch & Notification de Proximité** :
   - Détection automatique des livreurs en ligne situés dans le rayon de collecte.
3. **Historique & Logs d'Audit** :
   - Traçabilité complète de chaque changement de statut avec horodatage et coordonnées GPS.

---

## 🔒 7. Sécurité & Protection des Données

- **Authentification Sanctum** : Jetons d'API sécurisés pour l'application mobile.
- **Contrôle d'Accès Basé sur les Rôles (RBAC)** : Middleware strict interdisant l'accès aux fonctionnalités de livraison si le compte livreur n'est pas au statut `approved`.
- **Validation des Fichiers Uploadés** : Inspection des types MIME (JPEG, PNG, PDF) et restriction des tailles pour les CNI et photos de véhicules.
- **Protection des Endpoints** : Validation systématique des données entrantes (anti-XSS, anti-injection SQL via ORM Eloquent).

---

## 💰 8. Impact Business & Modèle Economique

- **Modèle de Commision SaaS** : Prélèvement d'une commission (ex: 15% à 20%) sur chaque course effectuée via la plateforme.
- **Abonnement Entreprises / Sociétés** : Offre de facturation mensuelle pour les sociétés effectuant des livraisons récurrentes.
- **Zéro Frais Cartographie** : L'utilisation d'OpenStreetMap / Leaflet permet d'économiser des milliers d'euros par mois en frais d'APIs tierces.
- **ROI & Scalabilité** : Architecture modulaire préparée pour un passage à l'échelle (support multi-villes et flotte illimitée).

---

## 🛠️ Configuration & Installation

### Backend Laravel :
```bash
# 1. Cloner le projet & Installer les dépendances Composer
composer install

# 2. Configurer l'environnement
cp .env.example .env
php artisan key:generate

# 3. Exécuter les migrations & seeders
php artisan migrate:fresh --seed

# 4. Lancer le serveur de développement
php artisan serve
```

### Application Mobile React Native (`/mobile`) :
```bash
cd mobile
npm install
npm run android # ou npm run ios
```
