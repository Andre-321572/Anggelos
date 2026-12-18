import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { chatService } from '../services/api';
import { useHoldUpdates } from '../services/autoUpdate';
import { MAP_ORIGIN } from '../services/geo';
import Icon from '../components/Icon';
import StatusBarBlue from '../components/StatusBarBlue';
import VoiceEngine from '../components/VoiceEngine';
import { colors, common } from '../theme';
import { ensureMicPermission } from '../utils/device';

// Discussion entre le livreur et le client qui a lancé la commande :
// messages écrits, notes vocales (2 min au plus) et appel dans l'application.

const POLL_MS = 2500;
const MAX_LENGTH = 1000;

const pad = (n) => String(n).padStart(2, '0');
const clock = (seconds) => `${Math.floor(seconds / 60)}:${pad(Math.floor(seconds % 60))}`;

// « 14:05 », ou « 12/12 14:05 » pour un autre jour
function timeLabel(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return date.toDateString() === new Date().toDateString() ? time : `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${time}`;
}

const REC_ERRORS = {
  NotAllowedError: 'Le micro a été refusé. Autorisez-le dans les réglages du téléphone.',
  NotReadableError: 'Le micro est déjà utilisé par une autre application.',
  unsupported: 'Ce téléphone ne permet pas d\'enregistrer dans l\'application. Mettez à jour « Android System WebView » depuis le Play Store.',
};

/**
 * onCall({ deliveryId, otherName }) : lancer un appel dans l'application
 */
export default function ChatScreen({ deliveryId, onClose, onCall }) {
  // Note vocale ou message en cours : pas de redémarrage pour une mise à jour
  useHoldUpdates();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [info, setInfo] = useState({ other: null, trackingCode: '', canWrite: true, readUpTo: 0 });
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  // Enregistrement : null | 'starting' | 'recording' | 'sending'
  const [rec, setRec] = useState(null);
  const [recSeconds, setRecSeconds] = useState(0);
  const recStartedAt = useRef(0);
  // Lecture : { id, state: 'loading' | 'playing' | 'paused', t }
  const [playback, setPlayback] = useState(null);

  const engine = useRef(null);
  const lastId = useRef(0);
  const loadedOnce = useRef(false);

  const merge = (incoming) => {
    if (!incoming?.length) return;
    setMessages((current) => {
      const byId = new Map(current.map((m) => [m.id, m]));
      incoming.forEach((m) => byId.set(m.id, m));
      return [...byId.values()].sort((a, b) => a.id - b.id);
    });
  };

  // Seuls les messages reçus du serveur font avancer le curseur : un message
  // envoyé juste avant le mien n'est jamais sauté
  const load = async () => {
    try {
      const res = await chatService.getMessages(deliveryId, lastId.current);
      const list = res.messages || [];
      merge(list);
      list.forEach((m) => {
        if (m.id > lastId.current) lastId.current = m.id;
      });
      setInfo({
        other: res.other || null,
        trackingCode: res.tracking_code || '',
        canWrite: !!res.can_write,
        readUpTo: res.read_up_to || 0,
      });
      setLoadError('');
      loadedOnce.current = true;
    } catch (err) {
      if (err.response?.status === 404) setLoadError('Discussion introuvable.');
      // Coupure passagère après le premier chargement : on réessaie sans rien afficher
      else if (!loadedOnce.current) setLoadError('Connexion impossible. Vérifiez votre connexion Internet.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    lastId.current = 0;
    loadedOnce.current = false;
    load();
    let busy = false;
    const timer = setInterval(async () => {
      if (busy || AppState.currentState !== 'active') return;
      busy = true;
      await load();
      busy = false;
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [deliveryId]);

  // Chronomètre de la note vocale
  useEffect(() => {
    if (rec !== 'recording') return undefined;
    const timer = setInterval(() => setRecSeconds(Math.floor((Date.now() - recStartedAt.current) / 1000)), 250);
    return () => clearInterval(timer);
  }, [rec]);

  const sendText = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const res = await chatService.sendText(deliveryId, body);
      merge([res.message]);
      setText('');
    } catch (err) {
      Alert.alert('Message non envoyé', err.response?.data?.message || err.message);
    } finally {
      setSending(false);
    }
  };

  const startRecording = async () => {
    if (rec) return;
    const ok = await ensureMicPermission('voice');
    if (!ok) return;
    setRecSeconds(0);
    setRec('starting');
    engine.current?.startRecording();
  };

  const sendVoice = async (data, duration) => {
    const seconds = Math.min(120, Math.max(1, Math.round(duration)));
    try {
      const res = await chatService.sendVoice(deliveryId, data, seconds);
      merge([res.message]);
    } catch (err) {
      Alert.alert('Note vocale non envoyée', err.response?.data?.message || err.message);
    } finally {
      setRec(null);
    }
  };

  const handleEngine = (msg) => {
    switch (msg.type) {
      case 'rec-started':
        recStartedAt.current = Date.now();
        setRec('recording');
        break;
      case 'rec-cancelled':
        setRec(null);
        break;
      case 'rec-error':
        setRec(null);
        Alert.alert('Enregistrement impossible', REC_ERRORS[msg.reason] || 'Réessayez dans un instant.');
        break;
      case 'recorded':
        if (!msg.data || msg.duration < 1) {
          setRec(null);
          Alert.alert('Note trop courte', 'Touchez le micro, parlez, puis touchez Envoyer.');
        } else {
          setRec('sending');
          sendVoice(msg.data, msg.duration);
        }
        break;
      case 'playing':
        setPlayback((p) => ({ id: msg.id, state: 'playing', t: p?.id === msg.id ? p.t : 0 }));
        break;
      case 'progress':
        setPlayback((p) => (p?.id === msg.id ? { ...p, t: msg.t } : p));
        break;
      case 'paused':
        setPlayback((p) => (p?.id === msg.id ? (msg.stopped ? null : { ...p, state: 'paused' }) : p));
        break;
      case 'ended':
        setPlayback((p) => (p?.id === msg.id ? null : p));
        break;
      case 'play-error':
        setPlayback((p) => (p?.id === msg.id ? null : p));
        Alert.alert('Lecture impossible', 'La note vocale n\'a pas pu être lue. Vérifiez votre connexion Internet.');
        break;
      default:
        break;
    }
  };

  const togglePlay = (message) => {
    if (rec) return;
    if (playback?.id === message.id && playback.state === 'playing') {
      engine.current?.pause();
      return;
    }
    setPlayback((p) => ({ id: message.id, state: 'loading', t: p?.id === message.id ? p.t : 0 }));
    engine.current?.play(`${MAP_ORIGIN}${message.audio_url}`, message.id);
  };

  const otherName = info.other?.name || (info.other?.role === 'courier' ? 'Votre livreur' : 'Le client');
  const otherRole = info.other?.role === 'courier' ? 'Votre livreur' : info.other?.role === 'client' ? 'Client' : '';
  const reversed = useMemo(() => [...messages].reverse(), [messages]);

  const renderItem = ({ item }) => {
    if (item.type === 'call') {
      const missed = /manqué|refusé/i.test(item.body || '');
      return (
        <View style={styles.callLog}>
          <Icon name={missed ? 'phone-slash' : 'phone'} size={11} color={missed ? colors.danger : colors.textMuted} />
          <Text style={[styles.callLogText, missed && { color: colors.danger }]}>{item.body}</Text>
          <Text style={styles.callLogTime}>{timeLabel(item.created_at)}</Text>
        </View>
      );
    }

    const mine = item.mine;
    const read = mine && item.id <= info.readUpTo;
    return (
      <View style={[styles.bubbleRow, mine ? styles.rowMine : styles.rowTheirs]}>
        <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
          {item.type === 'voice' ? (
            <VoiceBubble message={item} mine={mine} playback={playback?.id === item.id ? playback : null} onPress={() => togglePlay(item)} />
          ) : (
            <Text style={[styles.bubbleText, mine && { color: colors.white }]}>{item.body}</Text>
          )}
          <View style={styles.meta}>
            <Text style={[styles.metaText, mine && styles.metaMine]}>{timeLabel(item.created_at)}</Text>
            {mine && <Icon name={read ? 'check-double' : 'check'} size={9} color={read ? '#bae6fd' : 'rgba(255,255,255,0.7)'} />}
          </View>
        </View>
      </View>
    );
  };

  const recording = rec === 'recording' || rec === 'starting';

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <StatusBarBlue />
      <View style={common.screen}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerBtn} onPress={onClose} accessibilityLabel="Retour">
            <Icon name="arrow-left" size={15} color={colors.white} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {otherName}
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {[otherRole, info.trackingCode && `Course ${info.trackingCode}`].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {info.canWrite && !loadError && (
            <TouchableOpacity
              style={[styles.headerBtn, styles.callHeaderBtn]}
              onPress={() => onCall?.({ deliveryId, otherName })}
              accessibilityLabel={`Appeler ${otherName} dans l'application`}>
              <Icon name="phone" size={15} color={colors.white} />
            </TouchableOpacity>
          )}
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : loadError && !messages.length ? (
          <View style={styles.center}>
            <Icon name="comment-slash" size={28} color={colors.textSoft} />
            <Text style={styles.emptyText}>{loadError}</Text>
          </View>
        ) : (
          <FlatList
            data={reversed}
            inverted
            keyExtractor={(item) => String(item.id)}
            renderItem={renderItem}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Icon name="comments" size={26} color={colors.primary} />
                </View>
                <Text style={styles.emptyTitle}>Discutez avec {otherName}</Text>
                <Text style={styles.emptyText}>
                  Écrivez un message, envoyez une note vocale avec le micro, ou appelez avec le bouton en haut, sans quitter l'application.
                </Text>
              </View>
            }
          />
        )}

        {/* Zone de saisie */}
        {!loading && !info.canWrite ? (
          <View style={styles.closedBar}>
            <Icon name="lock" size={12} color={colors.textMuted} />
            <Text style={styles.closedText}>La course est terminée : la discussion est fermée.</Text>
          </View>
        ) : recording ? (
          <View style={styles.inputBar}>
            <TouchableOpacity style={styles.trashBtn} onPress={() => engine.current?.stopRecording(false)} accessibilityLabel="Annuler la note vocale">
              <Icon name="trash-alt" size={17} color={colors.danger} />
            </TouchableOpacity>
            <View style={styles.recBox}>
              <View style={styles.recDot} />
              <Text style={styles.recText}>
                {rec === 'starting' ? 'Ouverture du micro…' : `Enregistrement ${clock(recSeconds)} / 2:00`}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.sendBtn, rec === 'starting' && { opacity: 0.5 }]}
              onPress={() => engine.current?.stopRecording(true)}
              disabled={rec === 'starting'}
              accessibilityLabel="Envoyer la note vocale">
              <Icon name="paper-plane" size={16} color={colors.white} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder="Votre message…"
              placeholderTextColor={colors.textSoft}
              multiline
              maxLength={MAX_LENGTH}
              editable={!loadError || messages.length > 0}
            />
            {rec === 'sending' ? (
              <View style={styles.sendBtn}>
                <ActivityIndicator color={colors.white} size="small" />
              </View>
            ) : text.trim() ? (
              <TouchableOpacity style={styles.sendBtn} onPress={sendText} disabled={sending} accessibilityLabel="Envoyer le message">
                {sending ? <ActivityIndicator color={colors.white} size="small" /> : <Icon name="paper-plane" size={16} color={colors.white} />}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.sendBtn} onPress={startRecording} accessibilityLabel="Enregistrer une note vocale">
                <Icon name="microphone" size={17} color={colors.white} />
              </TouchableOpacity>
            )}
          </View>
        )}

        <VoiceEngine ref={engine} onEvent={handleEngine} />
      </View>
    </Modal>
  );
}

function VoiceBubble({ message, mine, playback, onPress }) {
  const duration = message.duration_seconds || 0;
  const position = playback ? Math.min(playback.t || 0, duration) : 0;
  const progress = duration > 0 ? position / duration : 0;
  const icon = playback?.state === 'playing' ? 'pause' : 'play';
  const tint = mine ? colors.white : colors.primary;

  return (
    <TouchableOpacity style={styles.voice} onPress={onPress} activeOpacity={0.7} accessibilityLabel="Écouter la note vocale">
      <View style={[styles.playBtn, { backgroundColor: mine ? 'rgba(255,255,255,0.2)' : colors.primarySoft }]}>
        {playback?.state === 'loading' ? (
          <ActivityIndicator size="small" color={tint} />
        ) : (
          <Icon name={icon} size={13} color={tint} style={icon === 'play' ? { marginLeft: 2 } : null} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <View style={[styles.track, { backgroundColor: mine ? 'rgba(255,255,255,0.3)' : colors.border }]}>
          <View style={[styles.trackFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: tint }]} />
        </View>
        <Text style={[styles.voiceTime, mine && { color: 'rgba(255,255,255,0.85)' }]}>
          <Icon name="microphone" size={9} color={mine ? 'rgba(255,255,255,0.85)' : colors.textMuted} />{' '}
          {playback ? clock(Math.floor(position)) : clock(duration)}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  header: {
    ...common.header,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  callHeaderBtn: {
    backgroundColor: colors.success,
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  headerTitle: {
    color: colors.white,
    fontSize: 17,
    fontWeight: '800',
  },
  headerSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    marginTop: 2,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  list: {
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  bubbleRow: {
    flexDirection: 'row',
    marginVertical: 3,
  },
  rowMine: {
    justifyContent: 'flex-end',
  },
  rowTheirs: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
  },
  bubbleMine: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleTheirs: {
    backgroundColor: colors.card,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleText: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 20,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 3,
  },
  metaText: {
    color: colors.textSoft,
    fontSize: 10,
  },
  metaMine: {
    color: 'rgba(255,255,255,0.75)',
  },
  callLog: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginVertical: 6,
  },
  callLogText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  callLogTime: {
    color: colors.textSoft,
    fontSize: 10,
  },
  voice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: 210,
    paddingVertical: 2,
  },
  playBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  trackFill: {
    height: 4,
    borderRadius: 2,
  },
  voiceTime: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 6,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    ...common.input,
    flex: 1,
    maxHeight: 120,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 11,
    fontSize: 15,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recBox: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: 23,
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: colors.border,
  },
  recDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.danger,
  },
  recText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  closedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  closedText: {
    color: colors.textMuted,
    fontSize: 13,
  },
});
