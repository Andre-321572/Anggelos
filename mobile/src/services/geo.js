import * as Location from 'expo-location';
import { BASE_URL } from './api';

// Centre de Lomé, utilisé tant qu'aucune position n'est connue
export const LOME_CENTER = { latitude: 6.1319, longitude: 1.2228 };

// Origine du serveur Anggelos : sert de "Referer" aux tuiles OpenStreetMap
export const MAP_ORIGIN = (BASE_URL.match(/^https?:\/\/[^/]+/) || ['https://anggelos.app'])[0];

// Géocodage OpenStreetMap (Nominatim) : 1 requête/seconde maximum, application identifiée.
// En cas de forte utilisation, prévoir un service de géocodage dédié.
const NOMINATIM = 'https://nominatim.openstreetmap.org';
const NOMINATIM_HEADERS = {
  'User-Agent': 'Anggelos-Livraison/1.0 (application mobile)',
  'Accept-Language': 'fr',
};

const shortAddress = (place) => {
  const a = place.address || {};
  const parts = [
    a.road || a.pedestrian || a.amenity || a.shop || a.building,
    a.neighbourhood || a.suburb || a.quarter || a.village,
    a.city || a.town || a.county,
  ].filter(Boolean);
  const unique = [...new Set(parts)];
  return unique.length ? unique.join(', ') : (place.display_name || '').split(',').slice(0, 3).join(',');
};

/**
 * Recherche d'un lieu au Togo (quartier, marché, rue...).
 */
export async function searchPlaces(query) {
  const url = `${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=tg&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: NOMINATIM_HEADERS });
  if (!res.ok) throw new Error('Recherche indisponible');
  const places = await res.json();
  return places.map((place) => ({
    latitude: parseFloat(place.lat),
    longitude: parseFloat(place.lon),
    address: shortAddress(place),
    details: place.display_name,
  }));
}

/**
 * Adresse lisible d'un point de la carte (repli : coordonnées).
 */
export async function reverseGeocode(latitude, longitude) {
  const fallback = `Point ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  try {
    const url = `${NOMINATIM}/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${latitude}&lon=${longitude}`;
    const res = await fetch(url, { headers: NOMINATIM_HEADERS });
    if (!res.ok) return fallback;
    const place = await res.json();
    return place && !place.error ? shortAddress(place) : fallback;
  } catch (e) {
    return fallback;
  }
}

/**
 * Position actuelle du téléphone (demande l'autorisation si nécessaire).
 * Renvoie null si l'utilisateur refuse ou si le GPS est indisponible.
 */
export async function getCurrentPosition() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;

  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
  } catch (e) {
    const last = await Location.getLastKnownPositionAsync();
    return last ? { latitude: last.coords.latitude, longitude: last.coords.longitude } : null;
  }
}

/** Distance à vol d'oiseau en km entre deux points { latitude, longitude }. */
export function distanceKm(a, b) {
  if (!a || !b) return null;
  const rad = (deg) => (Number(deg) * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
