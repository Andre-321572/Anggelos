import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

// Réduit une photo avant l'envoi (dossier livreur, photo de profil) : une photo d'appareil
// de 3 à 5 Mo devient une image de 200 à 400 Ko, nette et lisible, envoyée en quelques secondes
// même sur un réseau mobile lent. Le redimensionnement se fait dans une WebView invisible
// (canvas), sans module natif : il fonctionne sur les APK déjà installés.
const HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;background:transparent"><script>
(function () {
  function post(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }
  window.shrink = function (id, src, maxSide, quality) {
    var img = new Image();
    img.onload = function () {
      try {
        var w = img.naturalWidth, h = img.naturalHeight;
        var scale = Math.min(1, maxSide / Math.max(w, h));
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        post({ id: id, data: canvas.toDataURL('image/jpeg', quality) });
      } catch (e) {
        post({ id: id, error: String(e && e.message || e) });
      }
    };
    img.onerror = function () { post({ id: id, error: 'load' }); };
    img.src = src;
  };
  post({ ready: true });
})();
</script></body></html>`;

const SOURCE = { html: HTML };

/**
 * ref.current.shrink(dataUrl, { maxSide, quality }) → Promise<dataUrl>
 * En cas d'échec (ou si la réduction n'allège pas la photo), la photo d'origine est renvoyée.
 */
const PhotoShrinker = forwardRef(function PhotoShrinker(_props, ref) {
  const webRef = useRef(null);
  const ready = useRef(false);
  const queue = useRef([]);
  const pending = useRef(new Map());
  const seq = useRef(0);

  useImperativeHandle(ref, () => ({
    shrink: (dataUrl, { maxSide = 1600, quality = 0.75, timeoutMs = 20000 } = {}) =>
      new Promise((resolve) => {
        if (!dataUrl) {
          resolve(dataUrl);
          return;
        }
        const id = ++seq.current;
        const timer = setTimeout(() => finish(null), timeoutMs);
        function finish(result) {
          if (!pending.current.has(id)) return;
          pending.current.delete(id);
          clearTimeout(timer);
          resolve(result && result.length < dataUrl.length ? result : dataUrl);
        }
        pending.current.set(id, finish);

        const run = () =>
          webRef.current?.injectJavaScript(
            `window.shrink(${id}, ${JSON.stringify(dataUrl)}, ${Number(maxSide)}, ${Number(quality)}); true;`
          );
        if (ready.current) run();
        else queue.current.push(run);
      }),
  }));

  const handleMessage = (event) => {
    let msg;
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch (e) {
      return;
    }
    if (msg.ready) {
      ready.current = true;
      queue.current.splice(0).forEach((run) => run());
      return;
    }
    const finish = pending.current.get(msg.id);
    if (finish) finish(msg.error ? null : msg.data);
  };

  return (
    <View style={styles.hidden} pointerEvents="none">
      <WebView
        ref={webRef}
        originWhitelist={['*']}
        source={SOURCE}
        onMessage={handleMessage}
        javaScriptEnabled
        style={styles.web}
      />
    </View>
  );
});

export default PhotoShrinker;

/**
 * Photo choisie avec ImagePicker (option base64: true) → data URL réduite, prête à envoyer.
 */
export async function preparePhoto(shrinker, asset, options) {
  if (!asset?.base64) return null;
  const mime = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
  const original = `data:${mime};base64,${asset.base64}`;
  if (!shrinker) return original;
  try {
    return await shrinker.shrink(original, options);
  } catch (e) {
    return original;
  }
}

const styles = StyleSheet.create({
  hidden: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: 2,
    height: 2,
    overflow: 'hidden',
  },
  web: {
    width: 2,
    height: 2,
    backgroundColor: 'transparent',
  },
});
