// Page Leaflet (OpenStreetMap) affichant un trajet départ → arrivée, avec la
// position du livreur pouvant être mise à jour par window.setCourier([lat, lng]).

// Texte sûr dans la page de la carte (les adresses sont saisies par les utilisateurs)
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsString = (value) => JSON.stringify(escapeHtml(value)).replace(/</g, '\\u003c');

export function buildRouteMapHtml(delivery) {
  const pickup = [Number(delivery.pickup_latitude), Number(delivery.pickup_longitude)];
  const dropoff = [Number(delivery.dropoff_latitude), Number(delivery.dropoff_longitude)];

  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { height: 100%; margin: 0; padding: 0; background: #e2e8f0; }
    .courier { width: 18px; height: 18px; border-radius: 50%; background: #0052cc; border: 3px solid #fff; box-shadow: 0 0 0 4px rgba(0,82,204,0.25); }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    var pickup = ${JSON.stringify(pickup)};
    var dropoff = ${JSON.stringify(dropoff)};
    L.circleMarker(pickup, { radius: 9, color: '#fff', weight: 3, fillColor: '#059669', fillOpacity: 1 })
      .addTo(map).bindPopup('<b>Départ</b><br>' + ${jsString(delivery.pickup_address)});
    L.circleMarker(dropoff, { radius: 9, color: '#fff', weight: 3, fillColor: '#dc2626', fillOpacity: 1 })
      .addTo(map).bindPopup('<b>Arrivée</b><br>' + ${jsString(delivery.dropoff_address)});
    var line = L.polyline([pickup, dropoff], { color: '#0052cc', weight: 3, dashArray: '6 8' }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [30, 30], maxZoom: 16 });

    var courier = null;
    var courierIcon = L.divIcon({ html: '<div class="courier"></div>', className: '', iconSize: [24, 24], iconAnchor: [12, 12] });
    var followed = false;
    window.setCourier = function (point) {
      if (!point) {
        if (courier) { map.removeLayer(courier); courier = null; }
        return;
      }
      if (!courier) {
        courier = L.marker(point, { icon: courierIcon }).addTo(map);
      } else {
        courier.setLatLng(point);
      }
      if (!followed) {
        map.fitBounds(L.latLngBounds([pickup, dropoff, point]), { padding: [30, 30], maxZoom: 16 });
        followed = true;
      }
    };
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('ready');
  </script>
</body>
</html>`;
}
