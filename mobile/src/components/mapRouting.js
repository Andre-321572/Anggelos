// Itinéraire par la route dans les cartes Leaflet (WebView servie depuis l'adresse du site).
// 1. demande au serveur Anggelos (/api/v1/route, résultats en cache) ;
// 2. si le serveur ne répond pas, demande directement au service OSRM ;
// 3. sinon, la carte garde un simple trait droit entre les deux points.
//
// À insérer tel quel dans le <script> d'une page qui charge Leaflet :
//   fetchRoute([lat, lng], [lat, lng]) → Promise<{ coordinates: [[lat, lng]…], distance_km, duration_min } | null>
//   createRouteLayer(map, { color, weight }) → { set(points), setStyle(style), show(bool), points(), bounds() }

export const ROUTING_JS = `
  function fetchRoute(a, b) {
    var from = a[0].toFixed(5) + ',' + a[1].toFixed(5);
    var to = b[0].toFixed(5) + ',' + b[1].toFixed(5);

    function valid(d) {
      if (!d || !d.coordinates || d.coordinates.length < 2) throw new Error('itinéraire vide');
      return d;
    }
    function viaServer() {
      return fetch('/api/v1/route?from=' + from + '&to=' + to, { headers: { Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error('serveur ' + r.status); return r.json(); })
        .then(valid);
    }
    function direct() {
      var url = 'https://router.project-osrm.org/route/v1/driving/' + a[1] + ',' + a[0] + ';' + b[1] + ',' + b[0]
        + '?overview=full&geometries=geojson';
      return fetch(url)
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d.code !== 'Ok' || !d.routes || !d.routes[0]) throw new Error('osrm');
          var r = d.routes[0];
          return valid({
            coordinates: r.geometry.coordinates.map(function (c) { return [c[1], c[0]]; }),
            distance_km: Math.round(r.distance / 10) / 100,
            duration_min: Math.max(1, Math.ceil(r.duration / 60))
          });
        });
    }
    return viaServer().catch(direct).catch(function () { return null; });
  }

  // Tracé « façon GPS » : liseré blanc sous un trait de couleur plein
  function createRouteLayer(map, options) {
    var weight = options.weight || 5;
    var casing = L.polyline([], { color: '#ffffff', weight: weight + 4, opacity: 0.95, lineCap: 'round', lineJoin: 'round', interactive: false });
    var line = L.polyline([], { color: options.color, weight: weight, opacity: options.opacity || 1, lineCap: 'round', lineJoin: 'round', interactive: false });
    var visible = false;
    var points = [];
    return {
      set: function (pts) {
        points = pts || [];
        casing.setLatLngs(points);
        line.setLatLngs(points);
        this.show(points.length > 1);
      },
      setStyle: function (style) {
        line.setStyle(style);
        if (style.weight) casing.setStyle({ weight: style.weight + 4 });
        if (style.opacity !== undefined) casing.setStyle({ opacity: Math.min(0.95, style.opacity + 0.2) });
      },
      show: function (on) {
        if (on && !visible) { casing.addTo(map); line.addTo(map); visible = true; }
        else if (!on && visible) { map.removeLayer(casing); map.removeLayer(line); visible = false; }
      },
      points: function () { return points; },
      bounds: function () { return L.latLngBounds(points); }
    };
  }
`;
