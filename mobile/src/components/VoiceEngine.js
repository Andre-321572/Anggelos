import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { MAP_ORIGIN } from '../services/geo';

// Notes vocales sans module natif : enregistrement (MediaRecorder) et lecture (<audio>)
// dans une WebView invisible. La page est servie depuis l'adresse https du site :
// Android n'autorise le micro que sur une page sécurisée.
//
// Messages envoyés à onEvent :
//   { type: 'ready' }
//   { type: 'rec-started' } | { type: 'rec-cancelled' } | { type: 'rec-error', reason }
//   { type: 'recorded', data: 'data:audio/webm;base64,…', duration: secondes }
//   { type: 'playing' | 'paused' | 'ended' | 'play-error', id } | { type: 'progress', id, t }
const MAX_SECONDS = 120;

const HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="margin:0;background:transparent">
<script>
(function () {
  var MAX_SECONDS = ${MAX_SECONDS};
  var recorder = null, stream = null, chunks = [], startedAt = 0, wanted = false, sendOnStop = true, autoTimer = null;
  var audio = new Audio();
  var currentId = null, progressTimer = null;

  function post(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }

  function pickMime() {
    var types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    for (var i = 0; i < types.length; i++) if (MediaRecorder.isTypeSupported(types[i])) return types[i];
    return '';
  }

  function releaseMic() {
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
  }

  window.startRecording = function () {
    if (recorder || wanted) return;
    window.pausePlayback();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      return post({ type: 'rec-error', reason: 'unsupported' });
    }
    wanted = true;
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(function (s) {
        stream = s;
        // Annulé pendant la demande du micro
        if (!wanted) { releaseMic(); return post({ type: 'rec-cancelled' }); }
        var mime = pickMime();
        try {
          recorder = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : { audioBitsPerSecond: 32000 });
        } catch (e) {
          recorder = new MediaRecorder(s);
        }
        chunks = [];
        sendOnStop = true;
        recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        recorder.onstop = function () {
          var duration = (Date.now() - startedAt) / 1000;
          var type = (recorder && recorder.mimeType) || mime || 'audio/webm';
          var send = sendOnStop;
          recorder = null;
          wanted = false;
          clearTimeout(autoTimer);
          releaseMic();
          if (!send) { chunks = []; return post({ type: 'rec-cancelled' }); }
          var blob = new Blob(chunks, { type: type });
          chunks = [];
          var reader = new FileReader();
          reader.onloadend = function () { post({ type: 'recorded', data: reader.result, duration: duration, size: blob.size }); };
          reader.onerror = function () { post({ type: 'rec-error', reason: 'read' }); };
          reader.readAsDataURL(blob);
        };
        recorder.start(500);
        startedAt = Date.now();
        // Au bout de 2 minutes, la note part toute seule
        autoTimer = setTimeout(function () { window.stopRecording(true); }, MAX_SECONDS * 1000);
        post({ type: 'rec-started' });
      })
      .catch(function (e) {
        wanted = false;
        releaseMic();
        post({ type: 'rec-error', reason: (e && e.name) || 'error' });
      });
  };

  window.stopRecording = function (send) {
    if (!recorder) { wanted = false; return; }
    sendOnStop = !!send;
    if (recorder.state !== 'inactive') recorder.stop();
  };

  function stopProgress() {
    clearInterval(progressTimer);
    progressTimer = null;
  }

  function startProgress() {
    stopProgress();
    progressTimer = setInterval(function () {
      if (currentId !== null) post({ type: 'progress', id: currentId, t: audio.currentTime });
    }, 250);
  }

  window.play = function (url, id) {
    // Reprise de la note mise en pause
    if (currentId === id && audio.paused && !audio.ended && audio.currentTime > 0) {
      audio.play().then(function () { post({ type: 'playing', id: id }); startProgress(); })
        .catch(function (e) { post({ type: 'play-error', id: id, reason: e && e.name }); });
      return;
    }
    if (currentId !== null && currentId !== id) {
      audio.pause();
      post({ type: 'paused', id: currentId, stopped: true });
    }
    stopProgress();
    currentId = id;
    audio.src = url;
    audio.play().then(function () { post({ type: 'playing', id: id }); startProgress(); })
      .catch(function (e) { if (currentId === id) { currentId = null; post({ type: 'play-error', id: id, reason: e && e.name }); } });
  };

  window.pausePlayback = function () {
    if (currentId === null) return;
    audio.pause();
    stopProgress();
    post({ type: 'paused', id: currentId });
  };

  audio.addEventListener('ended', function () {
    stopProgress();
    var id = currentId;
    currentId = null;
    post({ type: 'ended', id: id });
  });
  audio.addEventListener('error', function () {
    if (currentId === null) return;
    stopProgress();
    var id = currentId;
    currentId = null;
    post({ type: 'play-error', id: id, reason: 'load' });
  });

  post({ type: 'ready' });
})();
</script></body></html>`;

/**
 * ref.current.startRecording() / stopRecording(send) / play(url, id) / pause()
 */
const VoiceEngine = forwardRef(function VoiceEngine({ onEvent }, ref) {
  const webRef = useRef(null);
  const run = (js) => webRef.current?.injectJavaScript(`${js}; true;`);

  useImperativeHandle(ref, () => ({
    startRecording: () => run('window.startRecording && window.startRecording()'),
    stopRecording: (send) => run(`window.stopRecording && window.stopRecording(${send ? 'true' : 'false'})`),
    play: (url, id) => run(`window.play && window.play(${JSON.stringify(url)}, ${JSON.stringify(id)})`),
    pause: () => run('window.pausePlayback && window.pausePlayback()'),
  }));

  const handleMessage = (event) => {
    try {
      onEvent?.(JSON.parse(event.nativeEvent.data));
    } catch (e) {
      // Message illisible : ignoré
    }
  };

  return (
    <View style={styles.hidden} pointerEvents="none">
      <WebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html: HTML, baseUrl: MAP_ORIGIN }}
        onMessage={handleMessage}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        javaScriptEnabled
        style={styles.web}
      />
    </View>
  );
});

export default VoiceEngine;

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
