import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from './Icon';
import SignaturePad from './SignaturePad';
import { colors, shadow } from '../theme';

const LINE = '#cbd5e1';
const STAR_LABELS = ['', 'Très déçu', 'Déçu', 'Correct', 'Satisfait', 'Très satisfait'];

/**
 * Écran de remise : le livreur tend son téléphone au destinataire, qui signe au
 * doigt et peut noter la livraison de 1 à 5 étoiles.
 * onConfirm({ signature, rating }) : signature = PNG en data URL, rating = 1..5 ou null
 */
export default function HandoverModal({ visible, recipientName, moving = false, loading = false, onCancel, onConfirm }) {
  const padRef = useRef(null);
  const [signed, setSigned] = useState(false);
  const [rating, setRating] = useState(0);
  const [reading, setReading] = useState(false);

  // Nouvelle remise : zone vide et aucune étoile
  useEffect(() => {
    if (visible) {
      setSigned(false);
      setRating(0);
    }
  }, [visible]);

  const confirm = async () => {
    if (!signed || reading || loading) return;
    setReading(true);
    const signature = await padRef.current?.read();
    setReading(false);
    if (signature) onConfirm({ signature, rating: rating || null });
  };

  const firstName = (recipientName || '').trim().split(' ')[0];
  const busy = reading || loading;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={busy ? () => {} : onCancel}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Icon name="hand-holding" size={18} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Remise {moving ? 'des affaires' : 'du colis'}</Text>
            <Text style={styles.headerSub}>À remplir par le destinataire</Text>
          </View>
        </View>

        <View style={styles.body}>
          <Text style={styles.title}>{firstName ? `${firstName}, signez ci-dessous` : 'Signez ci-dessous'}</Text>
          <Text style={styles.text}>
            Votre signature confirme que vous avez bien reçu {moving ? 'vos affaires' : 'votre colis'}.
          </Text>

          <View style={[styles.padFrame, signed && styles.padFrameSigned]}>
            <SignaturePad ref={padRef} onDrawnChange={setSigned} style={styles.pad} />
            {!signed && (
              <View style={styles.padHint} pointerEvents="none">
                <Icon name="signature" size={26} color={LINE} />
                <Text style={styles.padHintText}>Signez avec le doigt</Text>
              </View>
            )}
            <View style={styles.padLine} pointerEvents="none" />
          </View>
          <TouchableOpacity style={styles.clearBtn} onPress={() => padRef.current?.clear()} disabled={!signed || busy}>
            <Icon name="eraser" size={12} color={signed ? colors.primary : colors.textSoft} />
            <Text style={[styles.clearText, !signed && { color: colors.textSoft }]}>Effacer</Text>
          </TouchableOpacity>

          <View style={styles.ratingBox}>
            <Text style={styles.ratingTitle}>Êtes-vous satisfait de la livraison ?</Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setRating(star === rating ? 0 : star)}
                  disabled={busy}
                  hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                  accessibilityLabel={`${star} étoile${star > 1 ? 's' : ''}`}>
                  <Icon
                    name="star"
                    regular={rating < star}
                    size={34}
                    color={rating >= star ? '#f59e0b' : colors.textSoft}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.ratingLabel}>{rating ? STAR_LABELS[rating] : 'Touchez une étoile pour noter (facultatif)'}</Text>
          </View>
        </View>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.cancelBtn} onPress={onCancel} disabled={busy}>
            <Text style={styles.cancelText}>Annuler</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.confirmBtn, (!signed || busy) && styles.confirmBtnDisabled]}
            onPress={confirm}
            disabled={!signed || busy}>
            {busy ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Icon name="check" size={14} color={colors.white} />
                <Text style={styles.confirmText}>Je confirme la réception</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 18,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  headerSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    marginTop: 2,
  },
  body: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  text: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 14,
  },
  padFrame: {
    flex: 1,
    minHeight: 170,
    maxHeight: 280,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: LINE,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  padFrameSigned: {
    borderStyle: 'solid',
    borderColor: colors.primary,
  },
  pad: {
    flex: 1,
  },
  padHint: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  padHintText: {
    color: colors.textSoft,
    fontSize: 13,
  },
  padLine: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 34,
    height: 1,
    backgroundColor: colors.border,
  },
  clearBtn: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  clearText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  ratingBox: {
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  ratingTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  stars: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  ratingLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 8,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
  },
  cancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingVertical: 14,
  },
  cancelText: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: '700',
  },
  confirmBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    backgroundColor: colors.success,
    paddingVertical: 14,
    ...shadow,
  },
  confirmBtnDisabled: {
    opacity: 0.5,
  },
  confirmText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
