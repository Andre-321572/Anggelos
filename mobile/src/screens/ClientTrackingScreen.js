import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking, ActivityIndicator, Alert, Share } from 'react-native';
import { WebView } from 'react-native-webview';
import { clientService } from '../services/api';
import { MAP_ORIGIN } from '../services/geo';
import Icon from '../components/Icon';
import StatusBarBlue from '../components/StatusBarBlue';
import { buildRouteMapHtml } from '../components/routeMap';
import { colors, common } from '../theme';
import { callPhone, openWhatsApp } from '../utils/contact';
import {
  isMoving,
  PAYMENT_METHODS,
  PAYMENT_ICONS,
  PAYMENT_STATUS,
  formatFcfa,
  statusColor,
  statusIcon,
  statusLabel,
  statusSoft,
  vehicleIcon,
  vehicleLabel,
} from '../utils/labels';

const POLL_MS = 5000;
const CLOSED = ['delivered', 'cancelled'];
const WHATSAPP_GREEN = '#25D366';
// Discussion et appel dans l'application tant que la course est en cours
const CHAT_OPEN = ['accepted', 'picked_up', 'in_transit'];

// « il y a 3 min » à partir d'un nombre de secondes
const ago = (seconds) => (seconds < 90 ? 'il y a 1 min' : `il y a ${Math.round(seconds / 60)} min`);

export default function ClientTrackingScreen({ deliveryId, onBack, chatUnread = 0, onOpenChat, onCall }) {
  const [delivery, setDelivery] = useState(null);
  const [eta, setEta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const webRef = useRef(null);

  const fetchDetail = async () => {
    try {
      const res = await clientService.getDeliveryDetail(deliveryId);
      setDelivery(res.delivery);
      setEta(res.courier_eta || null);
    } catch (err) {
      console.log('Error fetching delivery detail', err?.message);
    } finally {
      setLoading(false);
    }
  };

  // Suivi en direct tant que la course n'est pas terminée
  const isClosed = CLOSED.includes(delivery?.status);
  useEffect(() => {
    fetchDetail();
    if (isClosed) return undefined;
    const interval = setInterval(fetchDetail, POLL_MS);
    return () => clearInterval(interval);
  }, [deliveryId, isClosed]);

  // La carte est construite une fois ; seule la position du livreur est mise à jour
  const mapHtml = useMemo(() => (delivery ? buildRouteMapHtml(delivery) : null), [delivery?.id]);

  const courier = delivery?.courier;
  const courierProfile = courier?.courier_profile;
  const courierLat = courierProfile?.current_latitude;
  const courierLng = courierProfile?.current_longitude;
  const showCourierOnMap = !!courier && !isClosed && courierLat != null && courierLng != null;

  // Le livreur glisse sur la carte jusqu'à sa nouvelle position, entre deux actualisations
  const etaTarget = eta?.target || null;
  useEffect(() => {
    if (!mapReady || !webRef.current) return;
    const point = showCourierOnMap ? [Number(courierLat), Number(courierLng)] : null;
    const options = { target: etaTarget, durationMs: POLL_MS - 300 };
    webRef.current.injectJavaScript(`window.setCourier(${JSON.stringify(point)}, ${JSON.stringify(options)}); true;`);
  }, [mapReady, showCourierOnMap, courierLat, courierLng, etaTarget]);

  const shareCode = () => {
    Share.share({
      message: `Bonjour ${delivery.recipient_name}, votre colis Anggelos (${delivery.tracking_code}) arrive. Code de remise à donner au livreur : ${delivery.otp_code}`,
    }).catch(() => {});
  };

  const cancelDelivery = () => {
    Alert.alert('Annuler la course ?', 'La recherche de livreur sera arrêtée.', [
      { text: 'Non', style: 'cancel' },
      {
        text: 'Oui, annuler',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await clientService.cancelDelivery(delivery.id);
          } catch (err) {
            Alert.alert('Annulation impossible', err.response?.data?.message || err.message);
          } finally {
            fetchDetail();
            setCancelling(false);
          }
        },
      },
    ]);
  };

  const rate = async (star) => {
    try {
      await clientService.rateDelivery(delivery.id, star);
      Alert.alert('Merci', `Vous avez donné ${star} étoile(s) à cette livraison.`);
      fetchDetail();
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || 'Impossible d\'enregistrer l\'évaluation.');
    }
  };

  const header = (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerBtn} onPress={onBack} accessibilityLabel="Retour">
        <Icon name="arrow-left" size={15} color={colors.white} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={styles.headerTitle}>Suivi de la course</Text>
        {!!delivery && <Text style={styles.headerSub}>{delivery.tracking_code}</Text>}
      </View>
    </View>
  );

  if (loading || !delivery) {
    return (
      <View style={common.screen}>
        <StatusBarBlue />
        {header}
        <View style={styles.center}>
          {loading ? <ActivityIndicator size="large" color={colors.primary} /> : <Text style={styles.mutedText}>Course introuvable.</Text>}
        </View>
      </View>
    );
  }

  const status = delivery.status;
  const storageUrl = (path) => `${MAP_ORIGIN}/storage/${path}`;

  return (
    <View style={common.screen}>
      <StatusBarBlue />
      {header}

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.mapContainer}>
          <WebView
            ref={webRef}
            originWhitelist={['*']}
            source={{ html: mapHtml, baseUrl: MAP_ORIGIN }}
            onMessage={(event) => event.nativeEvent.data === 'ready' && setMapReady(true)}
            style={{ flex: 1 }}
          />
        </View>

        {/* Temps d'arrivée du livreur, sinon le statut */}
        {eta ? (
          <EtaCard eta={eta} delivery={delivery} />
        ) : (
          <View style={[styles.statusCard, { backgroundColor: statusSoft(status) }]}>
            <Icon name={statusIcon(status)} size={16} color={statusColor(status)} />
            <Text style={[styles.statusText, { color: statusColor(status) }]}>{statusLabel(status)}</Text>
          </View>
        )}

        {/* Livreur */}
        {status === 'pending' ? (
          <View style={styles.card}>
            <View style={styles.searchRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.searchText}>
                Recherche d'un livreur ({vehicleLabel(delivery.vehicle_type)}) près du point de départ…
              </Text>
            </View>
            <TouchableOpacity style={styles.cancelBtn} onPress={cancelDelivery} disabled={cancelling}>
              {cancelling ? (
                <ActivityIndicator color={colors.danger} />
              ) : (
                <>
                  <Icon name="times" size={13} color={colors.danger} />
                  <Text style={styles.cancelText}>Annuler la course</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        ) : courier ? (
          <View style={styles.card}>
            <View style={styles.courierRow}>
              <View style={styles.courierAvatar}>
                <Icon name={vehicleIcon(courierProfile?.vehicle_type)} size={16} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.courierName}>{courier.name}</Text>
                <Text style={styles.mutedText}>
                  {vehicleLabel(courierProfile?.vehicle_type)}
                  {courierProfile?.vehicle_plate ? ` · ${courierProfile.vehicle_plate}` : ''}
                </Text>
              </View>
              {!isClosed && (
                <>
                  <TouchableOpacity
                    style={[styles.callBtn, { backgroundColor: WHATSAPP_GREEN }]}
                    onPress={() =>
                      openWhatsApp(courier.phone, `Bonjour ${courier.name}, je suis le client de la course ${delivery.tracking_code} sur Anggelos.`)
                    }
                    accessibilityLabel="Écrire au livreur sur WhatsApp">
                    <Icon name="whatsapp" brand size={18} color={colors.white} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.callBtn} onPress={() => callPhone(courier.phone)} accessibilityLabel="Appeler le livreur">
                    <Icon name="phone" size={14} color={colors.white} />
                  </TouchableOpacity>
                </>
              )}
            </View>

            {/* Écrire, envoyer une note vocale ou appeler sans quitter l'application */}
            {CHAT_OPEN.includes(status) && (
              <View style={styles.chatRow}>
                <TouchableOpacity style={styles.chatBtn} onPress={onOpenChat} accessibilityLabel="Écrire au livreur">
                  <Icon name="comment-dots" size={15} color={colors.white} />
                  <Text style={styles.chatBtnText}>Message</Text>
                  {chatUnread > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{chatUnread > 9 ? '9+' : chatUnread}</Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.chatBtn, { backgroundColor: colors.success }]}
                  onPress={() => onCall?.({ deliveryId: delivery.id, otherName: courier.name, otherPhone: courier.phone })}
                  accessibilityLabel="Appeler le livreur dans l'application">
                  <Icon name="headset" size={15} color={colors.white} />
                  <Text style={styles.chatBtnText}>Appel dans l'app</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : null}

        {/* Code de remise */}
        {!!delivery.otp_code && !isClosed && (
          <View style={[styles.card, styles.otpCard]}>
            <Text style={styles.otpTitle}>Code de remise</Text>
            <Text style={styles.otpCode}>{delivery.otp_code}</Text>
            <Text style={styles.otpNotice}>
              Transmettez ce code à {delivery.recipient_name} : le livreur le lui demandera avant de remettre le colis.
            </Text>
            <TouchableOpacity style={styles.shareBtn} onPress={shareCode}>
              <Icon name="share-alt" size={13} color={colors.primary} />
              <Text style={styles.shareText}>Envoyer le code au destinataire</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Paiement */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardLabel}>Frais de livraison</Text>
            <Text style={styles.feeText}>{formatFcfa(delivery.delivery_fee)}</Text>
          </View>
          <View style={styles.payRow}>
            <Icon name={PAYMENT_ICONS[delivery.payment_method] || 'file-invoice'} size={12} color={colors.textMuted} />
            <Text style={styles.mutedText}>
              {delivery.payment_method
                ? `${PAYMENT_METHODS[delivery.payment_method] || delivery.payment_method} · ${PAYMENT_STATUS[delivery.payment_status] || delivery.payment_status}`
                : 'Facturé au marchand'}
            </Text>
          </View>
        </View>

        {/* Destinataire et trajet */}
        <View style={styles.card}>
          <InfoLine icon="user" color={colors.primary} label="Destinataire" value={`${delivery.recipient_name} · ${delivery.recipient_phone}`} />
          <InfoLine icon="circle" color={colors.pickup} label="Départ" value={delivery.pickup_address} />
          <InfoLine icon="map-marker-alt" color={colors.dropoff} label="Arrivée" value={delivery.dropoff_address} last />
        </View>

        {/* Preuve de livraison et évaluation */}
        {status === 'delivered' && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Colis remis</Text>
            {!!delivery.pod_photo_path && (
              <TouchableOpacity style={styles.linkRow} onPress={() => Linking.openURL(storageUrl(delivery.pod_photo_path))}>
                <Icon name="camera" size={13} color={colors.primary} />
                <Text style={styles.linkText}>Voir la photo de remise</Text>
              </TouchableOpacity>
            )}
            {!!delivery.recipient_signature_path && (
              <TouchableOpacity style={styles.linkRow} onPress={() => Linking.openURL(storageUrl(delivery.recipient_signature_path))}>
                <Icon name="signature" size={13} color={colors.primary} />
                <Text style={styles.linkText}>Voir la signature</Text>
              </TouchableOpacity>
            )}

            <View style={styles.ratingSection}>
              <Text style={styles.ratingTitle}>Notez votre livreur</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => rate(star)} accessibilityLabel={`${star} étoile(s)`}>
                    <Icon name="star" size={28} regular={!(delivery.rating >= star)} color={delivery.rating >= star ? '#f59e0b' : colors.textSoft} />
                  </TouchableOpacity>
                ))}
              </View>
              {!!delivery.rating && <Text style={styles.mutedText}>Note enregistrée : {delivery.rating} / 5</Text>}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function EtaCard({ eta, delivery }) {
  const moving = isMoving(delivery.vehicle_type);
  const who = moving ? 'Le déménageur' : 'Le livreur';
  const goods = moving ? 'Vos affaires sont' : 'Le colis est';
  const toPickup = eta.target === 'pickup';
  const recipient = (delivery.recipient_name || '').split(' ')[0] || 'le destinataire';

  let title;
  let text;
  if (!eta.available) {
    title = `${who} est en route`;
    text = 'Le temps d\'arrivée s\'affichera dès que sa position sera disponible.';
  } else if (eta.arrived) {
    title = toPickup ? `${who} est arrivé` : `${who} est chez ${recipient}`;
    text = toPickup ? 'Il est au point de départ.' : 'La remise est en cours.';
  } else {
    title = toPickup ? `Arrive dans ${eta.minutes} min` : `Livraison dans ${eta.minutes} min`;
    text = toPickup
      ? `${who} vient au point de départ · ${String(eta.distance_km).replace('.', ',')} km`
      : `${goods} en route vers ${recipient} · ${String(eta.distance_km).replace('.', ',')} km`;
  }

  const tint = eta.arrived ? colors.success : colors.primary;
  return (
    <View style={[styles.etaCard, { borderColor: tint }]}>
      <View style={[styles.etaIcon, { backgroundColor: eta.arrived ? colors.successSoft : colors.primarySoft }]}>
        <Icon name={eta.arrived ? 'map-marker-alt' : eta.available ? 'clock' : 'route'} size={18} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.etaTitle, { color: tint }]}>{title}</Text>
        <Text style={styles.etaText}>{text}</Text>
        {eta.available && eta.stale && eta.location_age_seconds != null && (
          <Text style={styles.etaStale}>Dernière position reçue {ago(eta.location_age_seconds)}</Text>
        )}
      </View>
    </View>
  );
}

function InfoLine({ icon, color, label, value, last = false }) {
  return (
    <View style={[styles.infoLine, last && { marginBottom: 0 }]}>
      <Icon name={icon} size={12} color={color} style={styles.infoIcon} />
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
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
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  mapContainer: {
    height: 230,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  etaCard: {
    ...common.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    marginBottom: 12,
  },
  etaIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  etaTitle: {
    fontSize: 19,
    fontWeight: '900',
  },
  etaText: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  etaStale: {
    color: colors.warning,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    marginBottom: 12,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '800',
  },
  card: {
    ...common.card,
    marginBottom: 12,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.danger,
  },
  cancelText: {
    color: colors.danger,
    fontWeight: '700',
    fontSize: 13,
  },
  courierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  chatRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  chatBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  chatBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  courierAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courierName: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 15,
  },
  callBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpCard: {
    alignItems: 'center',
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  otpTitle: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  otpCode: {
    color: colors.text,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 10,
    marginVertical: 6,
  },
  otpNotice: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
  },
  shareText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 13,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  feeText: {
    color: colors.text,
    fontWeight: '800',
    fontSize: 18,
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  mutedText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  infoIcon: {
    width: 14,
    textAlign: 'center',
    marginTop: 3,
  },
  infoLabel: {
    color: colors.textSoft,
    fontSize: 11,
    fontWeight: '600',
  },
  infoValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '500',
    marginTop: 1,
  },
  sectionTitle: {
    color: colors.success,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  linkText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  ratingSection: {
    marginTop: 10,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    alignItems: 'center',
  },
  ratingTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 10,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 8,
  },
});
