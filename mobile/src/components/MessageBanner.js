import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from './Icon';
import { colors, shadow } from '../theme';

const VISIBLE_MS = 6000;

/**
 * Bandeau d'alerte en haut de l'écran, quel que soit l'écran ouvert
 * (nouveau message, nouvelle course…).
 * banner : { key, from, preview, kind?: 'message' | 'order', action? } ; onOpen ; onHide
 */
export default function MessageBanner({ banner, onOpen, onHide }) {
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!banner) return undefined;
    slide.setValue(0);
    Animated.spring(slide, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
    const timer = setTimeout(() => onHide?.(), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [banner?.key]);

  if (!banner) return null;

  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [-120, 0] });
  // Appel manqué ou refusé inscrit dans la discussion, ou nouvelle course
  const isCall = /^appel (manqué|refusé)/i.test(banner.preview || '');
  const isOrder = banner.kind === 'order';
  const accent = isOrder ? colors.success : isCall ? colors.danger : colors.primary;
  const soft = isOrder ? colors.successSoft : isCall ? colors.dangerSoft : colors.primarySoft;
  const icon = banner.icon || (isOrder ? 'box' : isCall ? 'phone-slash' : 'comment-dots');

  return (
    <Animated.View style={[styles.wrap, { transform: [{ translateY }] }]}>
      <TouchableOpacity style={[styles.banner, { borderLeftColor: accent }]} onPress={onOpen} activeOpacity={0.85}>
        <View style={[styles.icon, { backgroundColor: soft }]}>
          <Icon name={icon} size={16} color={accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.from} numberOfLines={1}>
            {banner.from || 'Nouveau message'}
          </Text>
          <Text style={styles.preview} numberOfLines={2}>
            {banner.preview || 'Nouveau message'}
          </Text>
        </View>
        <Text style={[styles.open, { color: accent }]}>{banner.action || 'Ouvrir'}</Text>
        <TouchableOpacity onPress={onHide} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityLabel="Fermer">
          <Icon name="times" size={13} color={colors.textSoft} />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 8,
    left: 10,
    right: 10,
    zIndex: 50,
    elevation: 12,
  },
  banner: {
    borderLeftWidth: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
    elevation: 12,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  from: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  preview: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 1,
  },
  open: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
});
