import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

// Zone de signature au doigt : un <canvas> dans une WebView (aucun module natif en plus).
// L'image renvoyée est un PNG sur fond blanc, en data URL, réduit à 900 px de large au plus.
const HTML = `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
html,body{margin:0;height:100%;background:#fff;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}
canvas{display:block;width:100%;height:100%;touch-action:none}
</style>
</head><body><canvas id="pad"></canvas>
<script>
(function () {
  var canvas = document.getElementById('pad');
  var ctx = canvas.getContext('2d');
  var ratio = Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5));
  var drawing = false, last = null, mid = null, empty = true;

  function post(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }

  function pen() {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = 2.6;
  }

  function resize() {
    var box = canvas.getBoundingClientRect();
    var keep = empty ? null : canvas.toDataURL();
    canvas.width = Math.round(box.width * ratio);
    canvas.height = Math.round(box.height * ratio);
    pen();
    if (keep) {
      var img = new Image();
      img.onload = function () {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        pen();
      };
      img.src = keep;
    }
  }

  function point(e) {
    var box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  function markDrawn() {
    if (empty) {
      empty = false;
      post({ type: 'drawn' });
    }
  }

  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    drawing = true;
    last = mid = point(e);
    ctx.beginPath();
    ctx.arc(last.x, last.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    markDrawn();
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!drawing) return;
    e.preventDefault();
    var p = point(e);
    var m = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
    ctx.beginPath();
    ctx.moveTo(mid.x, mid.y);
    ctx.quadraticCurveTo(last.x, last.y, m.x, m.y);
    ctx.stroke();
    last = p;
    mid = m;
  });

  function stop() {
    if (!drawing) return;
    drawing = false;
    ctx.beginPath();
    ctx.moveTo(mid.x, mid.y);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('pointerleave', stop);

  window.clearPad = function () {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pen();
    empty = true;
    post({ type: 'cleared' });
  };

  window.exportPad = function () {
    if (empty) return post({ type: 'signature', data: null });
    var scale = Math.min(1, 900 / canvas.width);
    var out = document.createElement('canvas');
    out.width = Math.round(canvas.width * scale);
    out.height = Math.round(canvas.height * scale);
    var octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0, out.width, out.height);
    post({ type: 'signature', data: out.toDataURL('image/png') });
  };

  window.addEventListener('resize', resize);
  resize();
})();
</script></body></html>`;

/**
 * ref.current.clear()  : efface la signature
 * ref.current.read()   : Promise<string|null>, l'image PNG en data URL (null si vide)
 * onDrawnChange(bool)  : appelé quand la zone devient signée ou vide
 */
const SignaturePad = forwardRef(function SignaturePad({ onDrawnChange, style }, ref) {
  const webRef = useRef(null);
  const pending = useRef(null);

  useImperativeHandle(ref, () => ({
    clear: () => webRef.current?.injectJavaScript('window.clearPad && window.clearPad(); true;'),
    read: () =>
      new Promise((resolve) => {
        pending.current = resolve;
        webRef.current?.injectJavaScript('window.exportPad && window.exportPad(); true;');
        // Sécurité : ne jamais bloquer l'écran si la WebView ne répond pas
        setTimeout(() => {
          if (pending.current === resolve) {
            pending.current = null;
            resolve(null);
          }
        }, 4000);
      }),
  }));

  const handleMessage = (event) => {
    let msg;
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch (e) {
      return;
    }
    if (msg.type === 'drawn') onDrawnChange?.(true);
    else if (msg.type === 'cleared') onDrawnChange?.(false);
    else if (msg.type === 'signature' && pending.current) {
      const resolve = pending.current;
      pending.current = null;
      resolve(msg.data || null);
    }
  };

  return (
    <View style={[styles.box, style]}>
      <WebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html: HTML }}
        onMessage={handleMessage}
        scrollEnabled={false}
        overScrollMode="never"
        bounces={false}
        style={styles.web}
      />
    </View>
  );
});

export default SignaturePad;

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },
  web: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
});
