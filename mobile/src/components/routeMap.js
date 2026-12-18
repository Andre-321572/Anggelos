// Page Leaflet (OpenStreetMap) affichant un trajet départ → arrivée et le livreur en direct.
//
// window.setCourier([lat, lng] | null, { target: 'pickup' | 'dropoff' | null, durationMs })
//   Le livreur glisse de sa position précédente à la nouvelle pendant durationMs
//   (le temps entre deux actualisations), avec une flèche tournée dans sa direction,
//   la trace de son trajet et une ligne pointillée jusqu'à l'endroit où il se rend.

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
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { height: 100%; margin: 0; padding: 0; background: #e2e8f0; }
    .courier { position: relative; width: 40px; height: 40px; }
    .courier .halo { position: absolute; inset: 0; border-radius: 50%; background: rgba(0,82,204,0.22); animation: pulse 2s ease-out infinite; }
    .courier .dot { position: absolute; left: 7px; top: 7px; width: 26px; height: 26px; border-radius: 50%;
      background: #0052cc; border: 3px solid #fff; box-sizing: border-box; box-shadow: 0 2px 6px rgba(15,23,42,0.35);
      display: flex; align-items: center; justify-content: center; }
    .courier svg { width: 13px; height: 13px; transition: transform 0.6s ease; }
    @keyframes pulse { 0% { transform: scale(0.55); opacity: 0.9; } 100% { transform: scale(1.35); opacity: 0; } }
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
    var line = L.polyline([pickup, dropoff], { color: '#0052cc', weight: 3, opacity: 0.45, dashArray: '6 8' }).addTo(map);
    map.fitBounds(line.getBounds(), { padding: [30, 30], maxZoom: 16 });

    var courier = null;      // marqueur du livreur
    var trail = L.polyline([], { color: '#0052cc', weight: 5, opacity: 0.3, lineCap: 'round' }).addTo(map);
    var toTarget = null;     // ligne pointillée livreur → destination
    var frame = null;        // animation en cours
    var heading = 0;
    var userMovedAt = 0;     // le client a déplacé la carte : on ne recentre pas tout de suite
    var firstFix = true;

    map.on('dragstart', function () { userMovedAt = Date.now(); });

    var ARROW = '<svg viewBox="0 0 24 24"><path d="M12 2 L20 21 L12 16.5 L4 21 Z" fill="#fff"/></svg>';
    var courierIcon = L.divIcon({
      html: '<div class="courier"><div class="halo"></div><div class="dot">' + ARROW + '</div></div>',
      className: '', iconSize: [40, 40], iconAnchor: [20, 20]
    });

    function targetPoint(target) {
      return target === 'pickup' ? pickup : target === 'dropoff' ? dropoff : null;
    }

    function bearing(a, b) {
      var rad = Math.PI / 180;
      var y = Math.sin((b.lng - a.lng) * rad) * Math.cos(b.lat * rad);
      var x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lng - a.lng) * rad);
      return (Math.atan2(y, x) / rad + 360) % 360;
    }

    function rotate(deg) {
      var el = courier && courier.getElement();
      var svg = el && el.querySelector('svg');
      if (svg) svg.style.transform = 'rotate(' + deg + 'deg)';
    }

    function drawTargetLine(pos, target) {
      var t = targetPoint(target);
      if (!t) {
        if (toTarget) { map.removeLayer(toTarget); toTarget = null; }
        return;
      }
      var color = target === 'pickup' ? '#059669' : '#dc2626';
      if (!toTarget) {
        toTarget = L.polyline([pos, t], { color: color, weight: 3, dashArray: '2 8', lineCap: 'round' }).addTo(map);
      } else {
        toTarget.setLatLngs([pos, t]);
        toTarget.setStyle({ color: color });
      }
    }

    function follow(point, target) {
      if (Date.now() - userMovedAt < 15000) return;
      var t = targetPoint(target);
      var pts = t ? [point, t] : [pickup, dropoff, point];
      if (firstFix) {
        map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 16 });
        firstFix = false;
      } else if (!map.getBounds().pad(-0.15).contains(point)) {
        map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 16, animate: true });
      }
    }

    window.setCourier = function (point, options) {
      options = options || {};
      var target = options.target || null;
      if (frame) { cancelAnimationFrame(frame); frame = null; }

      if (!point) {
        if (courier) { map.removeLayer(courier); courier = null; }
        drawTargetLine(null, null);
        return;
      }

      var to = L.latLng(point[0], point[1]);
      if (!courier) {
        courier = L.marker(to, { icon: courierIcon, zIndexOffset: 1000 }).addTo(map);
        trail.addLatLng(to);
        drawTargetLine(to, target);
        var t0 = targetPoint(target);
        if (t0) { heading = bearing(to, L.latLng(t0[0], t0[1])); rotate(heading); }
        follow(to, target);
        return;
      }

      var from = courier.getLatLng();
      var meters = from.distanceTo(to);
      if (meters > 3) { heading = bearing(from, to); rotate(heading); }

      // Saut GPS ou longue absence : pas d'animation sur des kilomètres
      var duration = meters > 2000 ? 0 : Math.max(0, Math.min(options.durationMs || 4000, 8000));
      var start = null;
      function step(now) {
        if (start === null) start = now;
        var k = duration ? Math.min(1, (now - start) / duration) : 1;
        var pos = L.latLng(from.lat + (to.lat - from.lat) * k, from.lng + (to.lng - from.lng) * k);
        courier.setLatLng(pos);
        drawTargetLine(pos, target);
        if (k < 1) {
          frame = requestAnimationFrame(step);
        } else {
          frame = null;
          trail.addLatLng(to);
          var pts = trail.getLatLngs();
          if (pts.length > 300) trail.setLatLngs(pts.slice(-300));
        }
      }
      frame = requestAnimationFrame(step);
      follow(to, target);
    };

    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('ready');
  </script>
</body>
</html>`;
}
