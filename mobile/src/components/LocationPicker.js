import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Keyboard,
  Alert,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { LOME_CENTER, MAP_ORIGIN, getCurrentPosition, reverseGeocode, searchPlaces } from '../services/geo';
import Icon from './Icon';
import { ROUTING_JS } from './mapRouting';
import { colors } from '../theme';

// Textes des deux points, selon le service (colis ou déménagement)
export const PARCEL_FIELDS = {
  pickup: {
    label: 'Départ',
    placeholder: 'Où le livreur récupère le colis ?',
    search: 'Rechercher le lieu de départ (quartier, marché…)',
    tap: 'Touchez la carte pour placer le point de départ.',
  },
  dropoff: {
    label: 'Arrivée',
    placeholder: 'Où livrer le colis ?',
    search: 'Rechercher le lieu d\'arrivée (quartier, marché…)',
    tap: 'Touchez la carte pour placer le point d\'arrivée.',
  },
};

export const MOVING_FIELDS = {
  pickup: {
    label: 'Adresse actuelle',
    placeholder: 'Où le déménageur charge vos affaires ?',
    search: 'Rechercher votre adresse actuelle (quartier, rue…)',
    tap: 'Touchez la carte pour placer votre adresse actuelle.',
  },
  dropoff: {
    label: 'Nouvelle adresse',
    placeholder: 'Où emménagez-vous ?',
    search: 'Rechercher la nouvelle adresse (quartier, rue…)',
    tap: 'Touchez la carte pour placer la nouvelle adresse.',
  },
};

const FIELD_STYLE = {
  pickup: { color: colors.pickup, icon: 'circle' },
  dropoff: { color: colors.dropoff, icon: 'map-marker-alt' },
};

/**
 * Choix du point de départ et du point d'arrivée : toucher la carte, rechercher
 * un lieu, ou utiliser la position actuelle du téléphone.
 * pickup / dropoff : { latitude, longitude, address } ou null
 * (resolving: true tant que l'adresse lisible est en cours de recherche).
 */
export default function LocationPicker({ pickup, dropoff, onChange, fields = PARCEL_FIELDS }) {
  const webRef = useRef(null);
  const requestSeq = useRef({ pickup: 0, dropoff: 0 });
  const [active, setActive] = useState('pickup');
  const [mapReady, setMapReady] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

  const html = useMemo(() => buildMapHtml(LOME_CENTER), []);

  // Le départ est pré-rempli avec la position du téléphone, comme dans une appli de VTC
  useEffect(() => {
    if (!pickup) {
      locateMe('pickup', { silent: true });
    }
  }, []);

  // Synchronise les marqueurs de la carte avec les points choisis
  useEffect(() => {
    if (mapReady && webRef.current) {
      webRef.current.injectJavaScript(`window.setPoints(${JSON.stringify({ pickup, dropoff })}); true;`);
    }
  }, [mapReady, pickup, dropoff]);

  const applyPoint = (field, point) => {
    onChange(field, point);
    if (field === 'pickup' && !dropoff) {
      setActive('dropoff');
    }
  };

  // Place le point tout de suite, puis complète l'adresse lisible
  const placeAt = async (field, latitude, longitude) => {
    const seq = ++requestSeq.current[field];
    onChange(field, { latitude, longitude, address: 'Recherche de l\'adresse…', resolving: true });
    const address = await reverseGeocode(latitude, longitude);
    if (seq === requestSeq.current[field]) {
      applyPoint(field, { latitude, longitude, address });
    }
  };

  const locateMe = async (field = active, { silent = false } = {}) => {
    const seqBefore = requestSeq.current[field];
    setLocating(true);
    const position = await getCurrentPosition();
    setLocating(false);

    // Pré-remplissage automatique : ne pas écraser un point choisi entre-temps
    if (silent && requestSeq.current[field] !== seqBefore) return;

    if (!position) {
      if (!silent) {
        Alert.alert('Position indisponible', 'Autorisez la localisation, ou touchez la carte pour placer le point.');
      }
      return;
    }
    await placeAt(field, position.latitude, position.longitude);
  };

  const handleMessage = (event) => {
    let data;
    try {
      data = JSON.parse(event.nativeEvent.data);
    } catch (e) {
      return;
    }

    if (data.type === 'ready') {
      setMapReady(true);
    } else if (data.type === 'tap') {
      placeAt(active, data.lat, data.lng);
    }
  };

  const runSearch = async () => {
    const text = query.trim();
    if (text.length < 3) return;

    Keyboard.dismiss();
    setSearching(true);
    try {
      setResults(await searchPlaces(text));
    } catch (e) {
      Alert.alert('Recherche indisponible', 'Vérifiez votre connexion, ou touchez la carte pour placer le point.');
    } finally {
      setSearching(false);
    }
  };

  const chooseResult = (place) => {
    setResults(null);
    setQuery('');
    requestSeq.current[active] += 1; // annule une recherche d'adresse en cours pour ce point
    applyPoint(active, { latitude: place.latitude, longitude: place.longitude, address: place.address });
  };

  const renderField = (field) => {
    const point = field === 'pickup' ? pickup : dropoff;
    const meta = { ...FIELD_STYLE[field], ...fields[field] };
    const isActive = active === field;

    return (
      <TouchableOpacity
        key={field}
        style={[styles.fieldRow, isActive && styles.fieldRowActive]}
        onPress={() => setActive(field)}>
        <View style={styles.fieldIcon}>
          <Icon name={meta.icon} size={field === 'pickup' ? 11 : 15} color={meta.color} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.fieldLabel}>{meta.label}</Text>
          <Text style={[styles.fieldValue, !point && styles.fieldPlaceholder]} numberOfLines={2}>
            {point ? point.address : meta.placeholder}
          </Text>
        </View>
        {isActive ? (
          <Text style={styles.editingTag}>Modifier</Text>
        ) : (
          <Icon name="pen" size={11} color={colors.textSoft} />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View>
      {renderField('pickup')}
      {renderField('dropoff')}

      {/* Recherche d'un lieu pour le point actif */}
      <View style={styles.searchRow}>
        <View style={styles.searchInputWrap}>
          <Icon name="search" size={13} color={colors.textSoft} />
          <TextInput
            style={styles.searchInput}
            placeholder={fields[active].search}
            placeholderTextColor={colors.textSoft}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={runSearch}
            returnKeyType="search"
          />
        </View>
        <TouchableOpacity style={styles.searchBtn} onPress={runSearch} disabled={searching} accessibilityLabel="Rechercher">
          {searching ? <ActivityIndicator color={colors.white} size="small" /> : <Icon name="arrow-right" size={15} color={colors.white} />}
        </TouchableOpacity>
      </View>

      {results && (
        <View style={styles.results}>
          {results.length === 0 ? (
            <Text style={styles.noResult}>Aucun lieu trouvé. Touchez la carte pour placer le point.</Text>
          ) : (
            results.map((place, index) => (
              <TouchableOpacity
                key={`${place.latitude}-${index}`}
                style={[styles.resultItem, index === results.length - 1 && { borderBottomWidth: 0 }]}
                onPress={() => chooseResult(place)}>
                <Icon name="map-marker-alt" size={13} color={colors.textMuted} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.resultTitle}>{place.address}</Text>
                  <Text style={styles.resultDetails} numberOfLines={1}>{place.details}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      {/* Carte : toucher pour placer le point actif */}
      <View style={styles.mapBox}>
        <WebView
          ref={webRef}
          originWhitelist={['*']}
          source={{ html, baseUrl: MAP_ORIGIN }}
          onMessage={handleMessage}
          nestedScrollEnabled
          style={styles.map}
        />
        <TouchableOpacity style={styles.locateBtn} onPress={() => locateMe(active)} disabled={locating}>
          {locating ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <>
              <Icon name="crosshairs" size={13} color={colors.primary} />
              <Text style={styles.locateText}>Ma position</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
      <View style={styles.mapHintRow}>
        <Icon name="hand-pointer" size={11} color={colors.textSoft} />
        <Text style={styles.mapHint}>{fields[active].tap}</Text>
      </View>
    </View>
  );
}

function buildMapHtml(center) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <meta charset="utf-8" />
  <style>html, body, #map { height: 100%; margin: 0; padding: 0; background: #e2e8f0; }</style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false }).setView([${center.latitude}, ${center.longitude}], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    ${ROUTING_JS}

    // Départ et arrivée toujours au-dessus de l'itinéraire
    map.createPane('points');
    map.getPane('points').style.zIndex = 450;

    var markers = { pickup: null, dropoff: null };
    var colors = { pickup: '${colors.pickup}', dropoff: '${colors.dropoff}' };
    var line = null;       // trait droit discret en attendant l'itinéraire (ou s'il est indisponible)
    var route = createRouteLayer(map, { color: '${colors.primary}', weight: 5 });
    var routeRequest = 0;  // seule la dernière demande d'itinéraire compte

    function send(message) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(message));
      }
    }

    map.on('click', function (e) {
      send({ type: 'tap', lat: e.latlng.lat, lng: e.latlng.lng });
    });

    window.setPoints = function (points) {
      ['pickup', 'dropoff'].forEach(function (key) {
        if (markers[key]) { map.removeLayer(markers[key]); markers[key] = null; }
        var p = points[key];
        if (p) {
          markers[key] = L.circleMarker([p.latitude, p.longitude], {
            pane: 'points', radius: 11, color: '#ffffff', weight: 3, fillColor: colors[key], fillOpacity: 1
          }).addTo(map);
        }
      });

      if (line) { map.removeLayer(line); line = null; }
      route.set([]);
      var request = ++routeRequest;

      if (points.pickup && points.dropoff) {
        var a = [points.pickup.latitude, points.pickup.longitude];
        var b = [points.dropoff.latitude, points.dropoff.longitude];
        line = L.polyline([a, b], { color: '#94a3b8', weight: 3, opacity: 0.9, interactive: false }).addTo(map);
        map.fitBounds(line.getBounds(), { padding: [40, 40], maxZoom: 16 });

        // Itinéraire par la route entre les deux points
        fetchRoute(a, b).then(function (r) {
          if (!r || request !== routeRequest) return;
          if (line) { map.removeLayer(line); line = null; }
          route.set(r.coordinates);
          map.fitBounds(route.bounds(), { padding: [40, 40], maxZoom: 16 });
          send({ type: 'route', distanceKm: r.distance_km, durationMin: r.duration_min });
        });
      } else if (points.pickup || points.dropoff) {
        var q = points.pickup || points.dropoff;
        map.setView([q.latitude, q.longitude], Math.max(map.getZoom(), 15));
      }
    };

    send({ type: 'ready' });
  </script>
</body>
</html>`;
}

const styles = StyleSheet.create({
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 8,
  },
  fieldRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  fieldIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  fieldValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  fieldPlaceholder: {
    color: colors.textSoft,
    fontWeight: '400',
  },
  editingTag: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 13,
  },
  searchBtn: {
    width: 46,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  results: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 6,
  },
  resultItem: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  resultTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  resultDetails: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  noResult: {
    color: colors.textMuted,
    fontSize: 12,
    padding: 12,
  },
  mapBox: {
    height: 260,
    overflow: 'hidden',
    marginTop: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  map: {
    flex: 1,
  },
  locateBtn: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    elevation: 3,
  },
  locateText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  mapHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
  },
  mapHint: {
    color: colors.textMuted,
    fontSize: 11,
  },
});
