import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { chatService } from '../services/api';
import { useHoldUpdates } from '../services/autoUpdate';
import { MAP_ORIGIN } from '../services/geo';
import Icon from '../components/Icon';
import { colors } from '../theme';
import { callPhone } from '../utils/contact';
import { ensureMicPermission, keepScreenOn, stopVibration, vibrate } from '../utils/device';

// Appel audio dans l'application : les deux téléphones se parlent directement (WebRTC,
// dans une WebView invisible). Le serveur ne transmet que l'offre et la réponse de connexion,
// et sert de signal de présence pendant l'appel.

const POLL_MS = 1500;
// Après le décroché, la voix doit passer dans ce délai, sinon le réseau bloque l'appel
const CONNECT_TIMEOUT_MS = 25000;
// Micro et adresses de connexion prêts dans ce délai, sinon l'appel est abandonné
const PREPARE_TIMEOUT_MS = 20000;
const DEFAULT_ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const BG = '#0b1f4d';

const ENGINE_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="margin:0;background:transparent">
<audio id="remote" autoplay playsinline></audio>
<script>
(function () {
  var pc = null, local = null, ctx = null, toneTimer = null;
  var remote = document.getElementById('remote');

  function post(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }
  function fail(step, e) {
    post({ type: 'error', step: step, reason: (e && (e.name || e.message)) || 'error' });
  }

  // Toutes les adresses de connexion sont jointes à l'offre (pas d'échange au fil de l'eau)
  function waitIce(ms) {
    return new Promise(function (resolve) {
      if (pc.iceGatheringState === 'complete') return resolve();
      var done = false;
      function finish() { if (!done) { done = true; resolve(); } }
      pc.addEventListener('icegatheringstatechange', function () { if (pc && pc.iceGatheringState === 'complete') finish(); });
      pc.addEventListener('icecandidate', function (e) { if (!e.candidate) finish(); });
      setTimeout(finish, ms);
    });
  }

  function setup(iceServers) {
    if (!window.RTCPeerConnection || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject({ name: 'unsupported' });
    }
    pc = new RTCPeerConnection({ iceServers: iceServers || [] });
    pc.ontrack = function (e) {
      remote.srcObject = (e.streams && e.streams[0]) || new MediaStream([e.track]);
      var p = remote.play();
      if (p && p.catch) p.catch(function () {});
    };
    pc.onconnectionstatechange = function () { if (pc) post({ type: 'state', state: pc.connectionState }); };
    pc.oniceconnectionstatechange = function () { if (pc) post({ type: 'ice', state: pc.iceConnectionState }); };
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(function (s) {
        local = s;
        s.getTracks().forEach(function (t) { pc.addTrack(t, s); });
      });
  }

  window.makeOffer = function (iceServers) {
    setup(iceServers)
      .then(function () { return pc.createOffer({ offerToReceiveAudio: true }); })
      .then(function (o) { return pc.setLocalDescription(o); })
      .then(function () { return waitIce(3500); })
      .then(function () { post({ type: 'offer', sdp: JSON.stringify(pc.localDescription) }); })
      .catch(function (e) { fail('offer', e); });
  };

  window.applyAnswer = function (answer) {
    if (!pc) return;
    pc.setRemoteDescription(JSON.parse(answer)).catch(function (e) { fail('apply', e); });
  };

  window.makeAnswer = function (offer, iceServers) {
    setup(iceServers)
      .then(function () { return pc.setRemoteDescription(JSON.parse(offer)); })
      .then(function () { return pc.createAnswer(); })
      .then(function (a) { return pc.setLocalDescription(a); })
      .then(function () { return waitIce(3500); })
      .then(function () { post({ type: 'answer', sdp: JSON.stringify(pc.localDescription) }); })
      .catch(function (e) { fail('answer', e); });
  };

  window.setMuted = function (muted) {
    if (local) local.getAudioTracks().forEach(function (t) { t.enabled = !muted; });
  };

  // Tonalités : « ring » pour un appel reçu, « ringback » pendant que ça sonne chez l'autre
  function beep(freqs, start, dur, level) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(level, start + 0.02);
    g.gain.setValueAtTime(level, start + dur - 0.03);
    g.gain.linearRampToValueAtTime(0, start + dur);
    g.connect(ctx.destination);
    freqs.forEach(function (f) {
      var o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(g);
      o.start(start);
      o.stop(start + dur + 0.05);
    });
  }
  function cycle(kind) {
    if (!ctx) return;
    var t = ctx.currentTime + 0.05;
    if (kind === 'ring') {
      beep([660, 880], t, 0.4, 0.25);
      beep([660, 880], t + 0.6, 0.4, 0.25);
    } else {
      beep([440], t, 1.0, 0.08);
    }
  }
  window.startTone = function (kind) {
    window.stopTone();
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { return; }
    cycle(kind);
    toneTimer = setInterval(function () { cycle(kind); }, kind === 'ring' ? 2500 : 4000);
  };
  window.stopTone = function () {
    clearInterval(toneTimer);
    toneTimer = null;
  };

  window.hangup = function () {
    window.stopTone();
    if (pc) { try { pc.close(); } catch (e) {} pc = null; }
    if (local) { local.getTracks().forEach(function (t) { t.stop(); }); local = null; }
    remote.srcObject = null;
  };

  post({ type: 'ready' });
})();
</script></body></html>`;

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const initials = (name) =>
  String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

/**
 * session :
 *   { mode: 'outgoing', deliveryId, otherName, otherPhone? }  appel lancé depuis ce téléphone
 *   { mode: 'incoming', call }                                 appel reçu (objet renvoyé par le serveur)
 * onClose : l'écran d'appel peut disparaître ; onFinished : l'appel vient de se terminer
 */
export default function CallScreen({ session, onClose, onFinished }) {
  // Pas de redémarrage pour une mise à jour pendant un appel
  useHoldUpdates();

  const outgoing = session.mode === 'outgoing';
  const webRef = useRef(null);
  const [phase, setPhase] = useState(outgoing ? 'preparing' : 'incoming');
  const phaseRef = useRef(phase);
  const [call, setCall] = useState(outgoing ? null : session.call);
  const callRef = useRef(call);
  const [muted, setMuted] = useState(false);
  const [unstable, setUnstable] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [endText, setEndText] = useState('');
  const [failed, setFailed] = useState(false);

  const engineReady = useRef(false);
  const pending = useRef([]);
  const finished = useRef(false);
  const answerApplied = useRef(false);
  const connectedAt = useRef(null);
  const connectTimer = useRef(null);

  const otherName = call?.other_name || session.otherName || 'Votre correspondant';
  const otherPhone = call?.other_phone || session.otherPhone || null;

  const run = (js) => webRef.current?.injectJavaScript(`${js}; true;`);
  const whenReady = (fn) => (engineReady.current ? fn() : pending.current.push(fn));
  const updatePhase = (next) => {
    phaseRef.current = next;
    setPhase(next);
  };
  const updateCall = (next) => {
    callRef.current = next;
    setCall(next);
  };

  const finish = useCallback((text, { fail = false, notifyServer = false } = {}) => {
    if (finished.current) return;
    finished.current = true;
    clearTimeout(connectTimer.current);
    run('window.hangup && window.hangup()');
    stopVibration();
    keepScreenOn(false);

    const id = callRef.current?.id;
    if (id && notifyServer) chatService.endCall(id).catch(() => {});

    const seconds = connectedAt.current ? Math.round((Date.now() - connectedAt.current) / 1000) : 0;
    setEndText(seconds > 0 && !fail ? `${text} · ${clock(seconds)}` : text);
    setFailed(fail);
    updatePhase('ended');
    onFinished?.();
  }, []);

  const startConnectTimeout = () => {
    clearTimeout(connectTimer.current);
    connectTimer.current = setTimeout(() => {
      if (phaseRef.current !== 'active') {
        finish('La connexion n\'a pas abouti : le réseau ne permet pas l\'appel dans l\'application.', { fail: true, notifyServer: true });
      }
    }, CONNECT_TIMEOUT_MS);
  };

  const onConnected = () => {
    if (finished.current) return;
    setUnstable(false);
    if (phaseRef.current === 'active') return;
    clearTimeout(connectTimer.current);
    run('window.stopTone()');
    connectedAt.current = Date.now();
    updatePhase('active');
  };

  // Appel lancé : micro, serveurs de connexion, puis offre envoyée au serveur
  useEffect(() => {
    keepScreenOn(true);
    let cancelled = false;

    if (outgoing) {
      (async () => {
        const ok = await ensureMicPermission('call');
        if (cancelled) return;
        if (!ok) {
          finish('Micro non autorisé : appel impossible.', { fail: true });
          return;
        }
        let ice = DEFAULT_ICE;
        try {
          const config = await chatService.callConfig();
          if (config?.ice_servers?.length) ice = config.ice_servers;
        } catch (e) {
          // Serveurs par défaut
        }
        if (cancelled) return;
        whenReady(() => run(`window.makeOffer(${JSON.stringify(ice)})`));
        // Le téléphone n'arrive pas à préparer l'appel (WebView trop ancienne, micro occupé…)
        setTimeout(() => {
          if (!cancelled && phaseRef.current === 'preparing') {
            finish('Appel impossible sur ce téléphone. Mettez à jour « Android System WebView » depuis le Play Store.', { fail: true });
          }
        }, PREPARE_TIMEOUT_MS);
      })();
    } else {
      // Appel reçu : sonnerie et vibration jusqu'au décroché
      whenReady(() => run("window.startTone('ring')"));
      vibrate([0, 700, 900], true);
    }

    return () => {
      cancelled = true;
      clearTimeout(connectTimer.current);
      stopVibration();
      keepScreenOn(false);
      // Écran fermé en plein appel (déconnexion…) : l'autre téléphone est prévenu
      if (!finished.current && callRef.current?.id) chatService.endCall(callRef.current.id).catch(() => {});
    };
  }, []);

  // Chronomètre de l'appel
  useEffect(() => {
    if (phase !== 'active') return undefined;
    const timer = setInterval(() => {
      setElapsed(Math.round((Date.now() - connectedAt.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase]);

  // État de l'appel sur le serveur (décroché, refusé, raccroché) ; sert aussi de signal de présence
  const handleServerCall = (serverCall) => {
    if (finished.current || !serverCall) return;
    updateCall({ ...callRef.current, ...serverCall });

    if (serverCall.status === 'ringing') return;
    if (serverCall.status === 'active') {
      if (serverCall.i_am === 'caller' && serverCall.answer && !answerApplied.current) {
        answerApplied.current = true;
        run(`window.stopTone(); window.applyAnswer(${JSON.stringify(serverCall.answer)})`);
        if (phaseRef.current !== 'active') updatePhase('connecting');
        startConnectTimeout();
      }
      return;
    }

    const caller = serverCall.i_am === 'caller';
    const name = serverCall.other_name || 'Votre correspondant';
    const texts = {
      ended: 'Appel terminé',
      declined: caller ? `${name} a refusé l'appel` : 'Appel refusé',
      missed: caller ? 'Pas de réponse' : 'Appel manqué',
      cancelled: caller ? 'Appel annulé' : `${name} a raccroché`,
    };
    finish(texts[serverCall.status] || 'Appel terminé');
  };

  const ended = phase === 'ended';
  const callId = call?.id;
  useEffect(() => {
    if (!callId || ended) return undefined;
    let busy = false;
    const tick = async () => {
      if (busy || finished.current) return;
      busy = true;
      try {
        const res = await chatService.getCall(callId);
        handleServerCall(res.call);
      } catch (err) {
        if (err.response?.status === 404) finish('Appel terminé');
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(tick, POLL_MS);
    return () => clearInterval(timer);
  }, [callId, ended]);

  const handleEngine = async (event) => {
    let msg;
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch (e) {
      return;
    }

    if (msg.type === 'ready') {
      engineReady.current = true;
      pending.current.splice(0).forEach((fn) => fn());
      return;
    }
    if (finished.current) return;

    switch (msg.type) {
      case 'offer':
        try {
          const res = await chatService.startCall(session.deliveryId, msg.sdp);
          if (finished.current) {
            chatService.endCall(res.call.id).catch(() => {});
            return;
          }
          updateCall(res.call);
          updatePhase('ringing');
          run("window.startTone('ringback')");
        } catch (err) {
          finish(err.response?.data?.message || 'Appel impossible. Vérifiez votre connexion Internet.', { fail: !err.response });
        }
        break;

      case 'answer':
        try {
          const res = await chatService.answerCall(callRef.current.id, msg.sdp);
          updateCall({ ...callRef.current, ...res.call });
          startConnectTimeout();
        } catch (err) {
          if (err.response?.status === 409) finish(`${otherName} a raccroché`);
          else finish(err.response?.data?.message || 'Connexion impossible. Vérifiez votre connexion Internet.', { fail: true, notifyServer: true });
        }
        break;

      case 'state':
      case 'ice':
        if (msg.state === 'connected' || msg.state === 'completed') onConnected();
        else if (msg.state === 'disconnected') setUnstable(true);
        else if (msg.state === 'failed') {
          finish('La connexion a été coupée : le réseau ne permet pas l\'appel dans l\'application.', { fail: true, notifyServer: true });
        }
        break;

      case 'error':
        finish(
          msg.reason === 'NotAllowedError'
            ? 'Micro non autorisé : appel impossible.'
            : 'Appel impossible sur ce téléphone. Mettez à jour « Android System WebView » depuis le Play Store.',
          { fail: true, notifyServer: true }
        );
        break;

      default:
        break;
    }
  };

  const accept = async () => {
    if (phaseRef.current !== 'incoming') return;
    stopVibration();
    run('window.stopTone()');
    const ok = await ensureMicPermission('call');
    if (finished.current) return;
    if (!ok) {
      finish('Micro non autorisé : appel impossible.', { fail: true, notifyServer: true });
      return;
    }
    updatePhase('connecting');
    const current = callRef.current;
    whenReady(() =>
      run(`window.makeAnswer(${JSON.stringify(current.offer)}, ${JSON.stringify(current.ice_servers?.length ? current.ice_servers : DEFAULT_ICE)})`)
    );
  };

  const hangUp = () => {
    const incomingRinging = phaseRef.current === 'incoming';
    finish(incomingRinging ? 'Appel refusé' : outgoing && phaseRef.current !== 'active' ? 'Appel annulé' : 'Appel terminé', {
      notifyServer: true,
    });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    run(`window.setMuted(${next ? 'true' : 'false'})`);
  };

  // Fermeture automatique un instant après la fin (sauf échec : la personne choisit)
  useEffect(() => {
    if (!ended || failed) return undefined;
    const timer = setTimeout(() => onClose?.(), 1800);
    return () => clearTimeout(timer);
  }, [ended, failed]);

  const statusText = {
    preparing: 'Préparation de l\'appel…',
    ringing: 'Ça sonne…',
    incoming: 'Appel entrant · Anggelos',
    connecting: 'Connexion…',
    active: unstable ? 'Connexion instable…' : clock(elapsed),
    ended: endText,
  }[phase];

  return (
    <Modal visible animationType="slide" onRequestClose={() => ended && onClose?.()}>
      <StatusBar barStyle="light-content" backgroundColor={BG} />
      <View style={styles.screen}>
        <View style={styles.top}>
          <Text style={styles.caption}>
            {call?.tracking_code ? `Course ${call.tracking_code}` : 'Appel Anggelos'}
          </Text>
          <View style={[styles.avatar, phase === 'active' && styles.avatarActive]}>
            <Text style={styles.avatarText}>{initials(otherName)}</Text>
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {otherName}
          </Text>
          <View style={styles.statusRow}>
            {(phase === 'preparing' || phase === 'connecting') && <ActivityIndicator color="rgba(255,255,255,0.8)" size="small" />}
            <Text style={[styles.status, failed && styles.statusFailed]}>{statusText}</Text>
          </View>
          {phase === 'active' && (
            <Text style={styles.hint}>
              <Icon name="volume-up" size={11} color="rgba(255,255,255,0.6)" /> Le son sort par le haut-parleur du téléphone
            </Text>
          )}
        </View>

        {ended ? (
          <View style={styles.bottom}>
            {failed && !!otherPhone && (
              <TouchableOpacity
                style={[styles.wideBtn, { backgroundColor: colors.success }]}
                onPress={() => {
                  onClose?.();
                  callPhone(otherPhone);
                }}>
                <Icon name="phone" size={15} color={colors.white} />
                <Text style={styles.wideBtnText}>Appeler par le réseau téléphonique</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.wideBtn, styles.closeBtn]} onPress={() => onClose?.()}>
              <Text style={styles.wideBtnText}>Fermer</Text>
            </TouchableOpacity>
          </View>
        ) : phase === 'incoming' ? (
          <View style={styles.actions}>
            <RoundButton icon="phone-slash" label="Refuser" color={colors.danger} onPress={hangUp} />
            <RoundButton icon="phone" label="Décrocher" color={colors.success} onPress={accept} />
          </View>
        ) : (
          <View style={styles.actions}>
            <RoundButton
              icon={muted ? 'microphone-slash' : 'microphone'}
              label={muted ? 'Micro coupé' : 'Micro'}
              color={muted ? colors.white : 'rgba(255,255,255,0.16)'}
              iconColor={muted ? BG : colors.white}
              onPress={toggleMute}
              disabled={phase !== 'active'}
            />
            <RoundButton icon="phone-slash" label="Raccrocher" color={colors.danger} onPress={hangUp} />
          </View>
        )}

        <View style={styles.engine} pointerEvents="none">
          <WebView
            ref={webRef}
            originWhitelist={['*']}
            source={{ html: ENGINE_HTML, baseUrl: MAP_ORIGIN }}
            onMessage={handleEngine}
            mediaPlaybackRequiresUserAction={false}
            allowsInlineMediaPlayback
            style={styles.engineWeb}
          />
        </View>
      </View>
    </Modal>
  );
}

function RoundButton({ icon, label, color, iconColor = colors.white, onPress, disabled = false }) {
  return (
    <View style={styles.roundWrap}>
      <TouchableOpacity
        style={[styles.round, { backgroundColor: color }, disabled && { opacity: 0.4 }]}
        onPress={onPress}
        disabled={disabled}
        accessibilityLabel={label}>
        <Icon name={icon} size={24} color={iconColor} />
      </TouchableOpacity>
      <Text style={styles.roundLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 48,
    justifyContent: 'space-between',
  },
  top: {
    alignItems: 'center',
  },
  caption: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 28,
  },
  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  avatarActive: {
    borderColor: colors.success,
  },
  avatarText: {
    color: colors.white,
    fontSize: 38,
    fontWeight: '800',
  },
  name: {
    color: colors.white,
    fontSize: 26,
    fontWeight: '800',
    maxWidth: '100%',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 10,
  },
  status: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  statusFailed: {
    color: '#fecaca',
  },
  hint: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    marginTop: 14,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
  },
  roundWrap: {
    alignItems: 'center',
    width: 110,
  },
  round: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 10,
  },
  bottom: {
    gap: 12,
  },
  wideBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 15,
    borderRadius: 14,
  },
  closeBtn: {
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  wideBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  engine: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: 2,
    height: 2,
    overflow: 'hidden',
  },
  engineWeb: {
    width: 2,
    height: 2,
    backgroundColor: 'transparent',
  },
});
