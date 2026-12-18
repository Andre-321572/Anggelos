import { ROUTING_JS } from './mapRouting';

// Page Leaflet (OpenStreetMap) affichant l'itinéraire par la route départ → arrivée
// et le livreur en direct.
//
// window.setCourier([lat, lng] | null, { target: 'pickup' | 'dropoff' | null, durationMs })
//   Le livreur glisse de sa position précédente à la nouvelle pendant durationMs
//   (le temps entre deux actualisations), avec une flèche tournée dans sa direction.
//   Son itinéraire par la route jusqu'à l'endroit où il se rend est tracé, et la partie
//   déjà parcourue s'efface au fur et à mesure. S'il quitte l'itinéraire, il est recalculé.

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
    ${ROUTING_JS}

    // Départ et arrivée toujours au-dessus des tracés
    map.createPane('points');
    map.getPane('points').style.zIndex = 450;

    var pickup = ${JSON.stringify(pickup)};
    var dropoff = ${JSON.stringify(dropoff)};
    L.circleMarker(pickup, { pane: 'points', radius: 9, color: '#fff', weight: 3, fillColor: '#059669', fillOpacity: 1 })
      .addTo(map).bindPopup('<b>Départ</b><br>' + ${jsString(delivery.pickup_address)});
    L.circleMarker(dropoff, { pane: 'points', radius: 9, color: '#fff', weight: 3, fillColor: '#dc2626', fillOpacity: 1 })
      .addTo(map).bindPopup('<b>Arrivée</b><br>' + ${jsString(delivery.dropoff_address)});

    var BLUE = '#0052cc';
    // Itinéraire départ → arrivée, et itinéraire du livreur jusqu'à son prochain arrêt
    var main = createRouteLayer(map, { color: BLUE, weight: 5 });
    var approach = createRouteLayer(map, { color: BLUE, weight: 6 });
    // En attendant l'itinéraire (ou s'il est indisponible) : simple trait droit discret
    var straight = L.polyline([pickup, dropoff], { color: '#94a3b8', weight: 3, opacity: 0.9, interactive: false }).addTo(map);
    var straightCourier = null;
    map.fitBounds(straight.getBounds(), { padding: [30, 30], maxZoom: 16 });

    var courier = null;      // marqueur du livreur
    var currentTarget = null;
    var routePts = [];       // itinéraire complet du livreur (L.LatLng)
    var approachFor = null;  // { target, at, failed } : demande d'itinéraire en vigueur
    var routing = false;
    var frame = null;        // animation en cours
    var heading = 0;
    var userMovedAt = 0;     // le client a déplacé la carte : on ne recentre pas tout de suite
    var firstFix = true;

    map.on('dragstart', function () { userMovedAt = Date.now(); });

    fetchRoute(pickup, dropoff).then(function (route) {
      if (!route) return;
      map.removeLayer(straight);
      straight = null;
      main.set(route.coordinates);
      applyPhase();
      if (!courier) map.fitBounds(main.bounds(), { padding: [30, 30], maxZoom: 16 });
    });

    var ARROW = '<svg viewBox="0 0 24 24"><path d="M12 2 L20 21 L12 16.5 L4 21 Z" fill="#fff"/></svg>';
    var courierIcon = L.divIcon({
      html: '<div class="courier"><div class="halo"></div><div class="dot">' + ARROW + '</div></div>',
      className: '', iconSize: [40, 40], iconAnchor: [20, 20]
    });

    function targetPoint(target) {
      return target === 'pickup' ? pickup : target === 'dropoff' ? dropoff : null;
    }

    // Vers le départ : l'itinéraire du livreur est mis en avant, le trajet de la course reste visible en clair.
    // Vers l'arrivée : l'itinéraire du livreur suffit (il suit le trajet de la course).
    function applyPhase() {
      var hasApproach = !!currentTarget && approach.points().length > 1;
      if (currentTarget === 'dropoff' && hasApproach) {
        main.show(false);
        if (straight) straight.setStyle({ opacity: 0 });
      } else {
        main.show(main.points().length > 1);
        var dim = currentTarget === 'pickup' && hasApproach;
        main.setStyle({ color: BLUE, weight: dim ? 4 : 5, opacity: dim ? 0.35 : 1 });
        if (straight) straight.setStyle({ opacity: 0.9 });
      }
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

    // Point de l'itinéraire le plus proche du livreur (distance en mètres, segment)
    function nearestOnRoute(pos) {
      var k = Math.cos(pos.lat * Math.PI / 180);
      function xy(p) { return { x: (p.lng - pos.lng) * 111320 * k, y: (p.lat - pos.lat) * 110540 }; }
      var best = { d: Infinity, i: 0 };
      for (var i = 0; i < routePts.length - 1; i++) {
        var a = xy(routePts[i]), b = xy(routePts[i + 1]);
        var dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
        var t = len2 ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / len2)) : 0;
        var x = a.x + t * dx, y = a.y + t * dy, d = Math.sqrt(x * x + y * y);
        if (d < best.d) best = { d: d, i: i };
      }
      return best;
    }

    // La partie déjà parcourue s'efface : l'itinéraire part toujours du livreur
    function trimApproach(pos) {
      if (routePts.length < 2) return Infinity;
      var n = nearestOnRoute(pos);
      approach.set([pos].concat(routePts.slice(n.i + 1)));
      return n.d;
    }

    function drawStraightCourier(pos, target) {
      var t = approach.points().length > 1 ? null : targetPoint(target);
      if (!t || !pos) {
        if (straightCourier) { map.removeLayer(straightCourier); straightCourier = null; }
        return;
      }
      if (!straightCourier) {
        straightCourier = L.polyline([pos, t], { color: '#94a3b8', weight: 3, opacity: 0.9, interactive: false }).addTo(map);
      } else {
        straightCourier.setLatLngs([pos, t]);
      }
    }

    function requestApproach(pos, target) {
      var t = targetPoint(target);
      if (!t || routing) return;
      routing = true;
      var asked = { target: target, at: Date.now(), failed: false };
      fetchRoute([pos.lat, pos.lng], t).then(function (route) {
        routing = false;
        if (target !== currentTarget) return;
        approachFor = asked;
        if (!route) {
          asked.failed = true;
          routePts = [];
          approach.set([]);
        } else {
          var first = routePts.length === 0;
          routePts = route.coordinates.map(function (c) { return L.latLng(c[0], c[1]); });
          trimApproach(courier ? courier.getLatLng() : pos);
          // Nouvel itinéraire : on le montre en entier (sauf si la personne déplace la carte)
          if (first && Date.now() - userMovedAt > 15000) {
            map.fitBounds(L.latLngBounds(routePts), { padding: [40, 40], maxZoom: 16, animate: true });
          }
        }
        drawStraightCourier(courier ? courier.getLatLng() : pos, currentTarget);
        applyPhase();
      });
    }

    // Nouvel itinéraire : autre destination, livreur sorti de l'itinéraire, ou nouvel essai après un échec
    function checkRoute(pos, target, offRouteMeters) {
      if (!target) return;
      if (!approachFor || approachFor.target !== target) return requestApproach(pos, target);
      if (approachFor.failed && Date.now() - approachFor.at > 30000) return requestApproach(pos, target);
      if (!approachFor.failed && offRouteMeters > 80 && Date.now() - approachFor.at > 10000) requestApproach(pos, target);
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

      if (target !== currentTarget) {
        currentTarget = target;
        routePts = [];
        approachFor = null;
        approach.set([]);
        firstFix = true; // nouvelle étape : la carte cadre le livreur et sa destination
      }

      if (!point) {
        if (courier) { map.removeLayer(courier); courier = null; }
        drawStraightCourier(null, null);
        applyPhase();
        return;
      }

      var to = L.latLng(point[0], point[1]);
      if (!courier) {
        courier = L.marker(to, { icon: courierIcon, zIndexOffset: 1000 }).addTo(map);
        var t0 = targetPoint(target);
        if (t0) { heading = bearing(to, L.latLng(t0[0], t0[1])); rotate(heading); }
        drawStraightCourier(to, target);
        checkRoute(to, target, trimApproach(to));
        applyPhase();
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
        var off = trimApproach(pos);
        drawStraightCourier(pos, currentTarget);
        if (k < 1) {
          frame = requestAnimationFrame(step);
        } else {
          frame = null;
          checkRoute(pos, currentTarget, off);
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
