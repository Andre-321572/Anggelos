import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Linking, Alert, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';
import { courierService, paymentService } from '../services/api';
import { useHoldUpdates } from '../services/autoUpdate';
import { MAP_ORIGIN, distanceKm } from '../services/geo';
import { callPhone, openWhatsApp } from '../utils/contact';
import Icon from '../components/Icon';
import HandoverModal from '../components/HandoverModal';
import StatusBarBlue from '../components/StatusBarBlue';
import { buildRouteMapHtml } from '../components/routeMap';
import { colors, common } from '../theme';
import {
  PAYMENT_METHODS,
  PAYMENT_ICONS,
  formatFcfa,
  isMoving,
  statusColor,
  statusIcon,
  statusLabel,
  statusSoft,
  vehicleIcon,
  vehicleLabel,
} from '../utils/labels';

const ATTEMPT_PROBLEM = {
  failed: 'La dernière demande a été refusée.',
  expired: 'La dernière demande a expiré sans être validée.',
  cancelled: 'La dernière demande a été annulée par le payeur.',
};
const PAYMENT_POLL_MS = 5000;
const WHATSAPP_GREEN = '#25D366';
// Discussion et appel dans l'application avec le client qui a commandé, tant que la course est en cours
const CHAT_OPEN = ['accepted', 'picked_up', 'in_transit'];
// À moins de 200 m du point visé, le livreur est considéré arrivé
const ARRIVED_KM = 0.2;

export default function CourierDeliveryDetailScreen({ deliveryId, location, onBack, chatUnread = 0, onOpenChat, onCall }) {
  // Course en cours (Google Maps, appels, photos) : pas de redémarrage pour une mise à jour
  useHoldUpdates();

  const [delivery, setDelivery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const mapRef = useRef(null);
  const [updating, setUpdating] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  // Remise : signature et note du destinataire, gardées si l'envoi échoue (code faux, réseau)
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handover, setHandover] = useState(null);

  // Encaissement
  const [mobileMethods, setMobileMethods] = useState([]);
  const [showMobileMoney, setShowMobileMoney] = useState(false);
  const [mmMethod, setMmMethod] = useState(null);
  const [mmPhone, setMmPhone] = useState('');
  const [latestAttempt, setLatestAttempt] = useState(null);
  const [paying, setPaying] = useState(false);

  const fetchDetail = async () => {
    try {
      const res = await courierService.getMyDeliveries();
      const item = (res.deliveries || []).find((d) => d.id === deliveryId);
      setDelivery(item || null);
      return item;
    } catch (err) {
      console.log('Error fetching delivery detail', err?.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const applyPaymentState = (payment) => {
    if (!payment) return;
    setDelivery((d) => (d ? { ...d, payment_method: payment.payment_method, payment_status: payment.payment_status, paid_at: payment.paid_at } : d));
    setLatestAttempt(payment.latest_attempt || null);
  };

  const refreshPayment = async () => {
    try {
      const res = await courierService.getPaymentStatus(deliveryId);
      applyPaymentState(res.payment);
    } catch (err) {
      console.log('Error fetching payment status', err?.message);
    }
  };

  useEffect(() => {
    fetchDetail().then((item) => {
      if (item && ['picked_up', 'in_transit'].includes(item.status)) refreshPayment();
    });
    paymentService
      .getMethods()
      .then((res) => {
        const available = (res.methods || []).filter((m) => m.code !== 'cash' && m.available);
        setMobileMethods(available);
        if (available.length) setMmMethod(available[0].code);
      })
      .catch(() => {});
  }, [deliveryId]);

  // Numéro du payeur pré-rempli avec celui du destinataire (visible après la récupération)
  useEffect(() => {
    if (delivery?.recipient_phone && !mmPhone) setMmPhone(delivery.recipient_phone);
    if (delivery?.payment_method && ['mixx', 'moov'].includes(delivery.payment_method)) {
      setMmMethod((current) => (mobileMethods.some((m) => m.code === delivery.payment_method) ? delivery.payment_method : current));
    }
  }, [delivery?.recipient_phone, delivery?.payment_method, mobileMethods.length]);

  // Paiement Mobile Money en attente : on vérifie régulièrement s'il a été validé
  const paymentPending = delivery?.payment_status === 'pending';
  useEffect(() => {
    if (!paymentPending) return undefined;
    const timer = setInterval(refreshPayment, PAYMENT_POLL_MS);
    return () => clearInterval(timer);
  }, [paymentPending]);

  const changeStatus = async (newStatus, successMessage) => {
    setUpdating(true);
    try {
      await courierService.updateDeliveryStatus(deliveryId, newStatus);
      const item = await fetchDetail();
      if (item && ['picked_up', 'in_transit'].includes(item.status)) refreshPayment();
      if (successMessage) Alert.alert('C\'est noté', successMessage);
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || err.message || 'Impossible de mettre à jour le statut.');
    } finally {
      setUpdating(false);
    }
  };

  const confirmPickup = () => {
    Alert.alert('Colis récupéré ?', 'Confirmez que vous avez le colis en main.', [
      { text: 'Pas encore', style: 'cancel' },
      {
        text: 'Oui, je l\'ai',
        onPress: () => changeStatus('picked_up', 'Les coordonnées du destinataire sont maintenant affichées.'),
      },
    ]);
  };

  const confirmCash = () => {
    Alert.alert(
      'Espèces reçues ?',
      `Confirmez avoir reçu ${formatFcfa(delivery.delivery_fee)} en espèces. Ce montant sera ajouté à vos espèces à reverser.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Oui, reçu',
          onPress: async () => {
            setPaying(true);
            try {
              const res = await courierService.confirmCashPayment(deliveryId);
              applyPaymentState(res.payment);
            } catch (err) {
              Alert.alert('Encaissement impossible', err.response?.data?.message || err.message);
            } finally {
              setPaying(false);
            }
          },
        },
      ]
    );
  };

  const requestMobileMoney = async () => {
    if (!mmMethod) return;
    if (mmPhone.replace(/\D/g, '').length < 8) {
      Alert.alert('Numéro requis', 'Saisissez le numéro Mobile Money du payeur (8 chiffres).');
      return;
    }

    setPaying(true);
    try {
      const res = await courierService.requestMobileMoneyPayment(deliveryId, mmMethod, mmPhone);
      applyPaymentState(res.payment);
      setShowMobileMoney(false);
      Alert.alert('Demande envoyée', 'Le payeur doit valider le paiement sur son téléphone avec son code secret.');
    } catch (err) {
      Alert.alert('Paiement impossible', err.response?.data?.message || err.message);
    } finally {
      setPaying(false);
    }
  };

  // Étape finale : code du destinataire, puis le téléphone lui est tendu pour signer et noter
  const startHandover = () => {
    if (!otpInput || otpInput.length !== 4) {
      Alert.alert('Code requis', 'Demandez au destinataire son code à 4 chiffres et saisissez-le.');
      return;
    }
    if (handover) submitDelivery(handover);
    else setHandoverOpen(true);
  };

  const submitDelivery = async (hand) => {
    setUpdating(true);
    try {
      const res = await courierService.completeDeliveryWithOtp(deliveryId, {
        otp_code: otpInput,
        recipient_signature_data: hand.signature,
        ...(hand.rating ? { rating: hand.rating } : {}),
      });

      setHandoverOpen(false);
      setHandover(null);
      setOtpInput('');
      Alert.alert(
        'Livraison validée',
        `${formatFcfa(res.courier_earnings)} ajoutés à vos gains. Solde : ${formatFcfa(res.current_balance)}.`
      );
      fetchDetail();
    } catch (err) {
      setHandover(hand);
      setHandoverOpen(false);
      Alert.alert('Validation impossible', err.response?.data?.message || err.message || 'Code incorrect.');
    } finally {
      setUpdating(false);
    }
  };

  const handleOpenNavigation = (lat, lng) => {
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
  };

  // Ma position sur la carte, avec une ligne jusqu'au point où je me rends
  const status0 = delivery?.status;
  const target = status0 === 'accepted' ? 'pickup' : ['picked_up', 'in_transit'].includes(status0) ? 'dropoff' : null;
  const myLat = location?.coords?.latitude;
  const myLng = location?.coords?.longitude;
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const point = target && myLat != null ? [myLat, myLng] : null;
    mapRef.current.injectJavaScript(`window.setCourier(${JSON.stringify(point)}, ${JSON.stringify({ target, durationMs: 4500 })}); true;`);
  }, [mapReady, myLat, myLng, target]);

  const mapHtml = useMemo(() => (delivery ? buildRouteMapHtml(delivery) : null), [delivery?.id]);

  const header = (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerBtn} onPress={onBack} accessibilityLabel="Retour">
        <Icon name="arrow-left" size={15} color={colors.white} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={styles.headerTitle}>Course {delivery?.tracking_code || ''}</Text>
        {!!delivery && <Text style={styles.headerSub}>{statusLabel(delivery.status)}</Text>}
      </View>
    </View>
  );

  if (loading || !delivery) {
    return (
      <View style={common.screen}>
        <StatusBarBlue />
        {header}
        <View style={styles.center}>
          {loading ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : (
            <Text style={styles.mutedText}>Course introuvable.</Text>
          )}
        </View>
      </View>
    );
  }

  const status = delivery.status;
  const goingToPickup = status === 'accepted';
  const atDestinationStep = status === 'picked_up' || status === 'in_transit';
  const billedToMerchant = !delivery.payment_method;
  const isPaid = delivery.payment_status === 'paid';
  const canValidate = atDestinationStep && (billedToMerchant || isPaid);
  const earnings = Math.round((delivery.delivery_fee || 0) * 0.85);

  // Personne à prévenir : l'expéditeur avant le ramassage, le destinataire ensuite
  const moving = isMoving(delivery.vehicle_type);
  const me = moving ? 'votre déménageur Anggelos' : 'votre livreur Anggelos';
  const targetPoint = goingToPickup
    ? { latitude: delivery.pickup_latitude, longitude: delivery.pickup_longitude }
    : { latitude: delivery.dropoff_latitude, longitude: delivery.dropoff_longitude };
  const remainingKm = myLat != null ? distanceKm({ latitude: myLat, longitude: myLng }, targetPoint) : null;
  const arrived = remainingKm != null && remainingKm <= ARRIVED_KM;
  const contact = goingToPickup
    ? delivery.client?.phone
      ? {
          role: 'l\'expéditeur',
          name: delivery.client.name,
          phone: delivery.client.phone,
          message: `Bonjour, je suis ${me} pour la course ${delivery.tracking_code}. J'arrive au point de départ.`,
          arrivedMessage: `Bonjour, je suis ${me} pour la course ${delivery.tracking_code}. Je suis arrivé au point de départ : ${delivery.pickup_address}.`,
        }
      : null
    : atDestinationStep && delivery.recipient_phone
      ? {
          role: 'le destinataire',
          name: delivery.recipient_name,
          phone: delivery.recipient_phone,
          message: `Bonjour ${delivery.recipient_name || ''}, je suis ${me}. J'arrive avec ${moving ? 'vos affaires' : 'votre colis'} (${delivery.tracking_code}).`,
          arrivedMessage: `Bonjour ${delivery.recipient_name || ''}, je suis ${me}. Je suis arrivé avec ${moving ? 'vos affaires' : 'votre colis'} : ${delivery.dropoff_address}.`,
        }
      : null;

  return (
    <View style={common.screen}>
      <StatusBarBlue />
      {header}

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.mapContainer}>
          <WebView
            ref={mapRef}
            originWhitelist={['*']}
            source={{ html: mapHtml, baseUrl: MAP_ORIGIN }}
            onMessage={(event) => event.nativeEvent.data === 'ready' && setMapReady(true)}
            style={{ flex: 1 }}
          />
        </View>

        {/* Client qui a commandé (pas le destinataire) : messages, notes vocales, appel dans l'application */}
        {CHAT_OPEN.includes(status) && !!delivery.client && (
          <View style={styles.card}>
            <View style={styles.arrivedTop}>
              <View style={[styles.arrivedIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon name="user" size={15} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.chatName} numberOfLines={1}>
                  {delivery.client.name}
                </Text>
                <Text style={styles.mutedText}>Client qui a commandé la course</Text>
              </View>
            </View>
            <View style={styles.contactRow}>
              <TouchableOpacity style={[styles.contactBtn, { backgroundColor: colors.primary }]} onPress={onOpenChat} accessibilityLabel="Écrire au client">
                <Icon name="comment-dots" size={15} color={colors.white} />
                <Text style={styles.contactBtnText}>Message</Text>
                {chatUnread > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{chatUnread > 9 ? '9+' : chatUnread}</Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.contactBtn, { backgroundColor: colors.success }]}
                onPress={() => onCall?.({ deliveryId: delivery.id, otherName: delivery.client.name, otherPhone: delivery.client.phone })}
                accessibilityLabel="Appeler le client dans l'application">
                <Icon name="headset" size={15} color={colors.white} />
                <Text style={styles.contactBtnText}>Appel dans l'app</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Arrivé sur place : appeler ou écrire sur WhatsApp à la personne attendue */}
        {contact && (
          <View style={[styles.card, arrived ? styles.arrivedCard : null]}>
            <View style={styles.arrivedTop}>
              <View style={[styles.arrivedIcon, { backgroundColor: arrived ? colors.successSoft : colors.primarySoft }]}>
                <Icon name={arrived ? 'map-marker-alt' : 'route'} size={16} color={arrived ? colors.success : colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.arrivedTitle}>
                  {arrived
                    ? 'Vous êtes arrivé'
                    : remainingKm != null
                      ? `Encore ${String(remainingKm.toFixed(1)).replace('.', ',')} km`
                      : goingToPickup ? 'En route vers le départ' : 'En route vers le destinataire'}
                </Text>
                <Text style={styles.mutedText}>
                  {arrived ? `Prévenez ${contact.name || contact.role} de votre arrivée.` : `Contact : ${contact.name || contact.role}`}
                </Text>
              </View>
            </View>
            <View style={styles.contactRow}>
              <TouchableOpacity style={[styles.contactBtn, { backgroundColor: colors.success }]} onPress={() => callPhone(contact.phone)}>
                <Icon name="phone" size={14} color={colors.white} />
                <Text style={styles.contactBtnText}>Appeler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.contactBtn, { backgroundColor: WHATSAPP_GREEN }]}
                onPress={() => openWhatsApp(contact.phone, arrived ? contact.arrivedMessage : contact.message)}>
                <Icon name="whatsapp" brand size={17} color={colors.white} />
                <Text style={styles.contactBtnText}>WhatsApp</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Étape 1 : récupérer le colis */}
        {goingToPickup && (
          <View style={styles.card}>
            <StepTitle number={1} title="Récupérer le colis" />
            <AddressLine icon="circle" color={colors.pickup} label="Point de ramassage" value={delivery.pickup_address} />
            {!!delivery.parcel_description && (
              <AddressLine icon="box" color={colors.textMuted} label="Colis" value={delivery.parcel_description} />
            )}

            <View style={styles.btnRow}>
              <SmallButton icon="directions" label="Itinéraire" onPress={() => handleOpenNavigation(delivery.pickup_latitude, delivery.pickup_longitude)} />
              {!!delivery.client?.phone && (
                <SmallButton icon="phone" label="Appeler l'expéditeur" onPress={() => callPhone(delivery.client.phone)} />
              )}
            </View>

            <View style={styles.noteBox}>
              <Icon name="lock" size={12} color={colors.textMuted} />
              <Text style={styles.noteText}>
                Le nom et le numéro du destinataire s'affichent après la récupération du colis.
              </Text>
            </View>

            <PrimaryButton icon="box" label="J'ai récupéré le colis" onPress={confirmPickup} loading={updating} />
          </View>
        )}

        {/* Étape 2 : livrer */}
        {atDestinationStep && (
          <>
            <View style={styles.card}>
              <StepTitle number={2} title="Livrer au destinataire" />
              <AddressLine icon="map-marker-alt" color={colors.dropoff} label="Adresse de livraison" value={delivery.dropoff_address} />

              {!!delivery.recipient_phone && (
                <View style={styles.recipientBox}>
                  <View style={styles.recipientAvatar}>
                    <Icon name="user" size={14} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recipientName}>{delivery.recipient_name}</Text>
                    <Text style={styles.recipientPhone}>{delivery.recipient_phone}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.callBtn, { backgroundColor: WHATSAPP_GREEN }]}
                    onPress={() => openWhatsApp(delivery.recipient_phone, contact?.message)}
                    accessibilityLabel="Écrire au destinataire sur WhatsApp">
                    <Icon name="whatsapp" brand size={17} color={colors.white} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.callBtn} onPress={() => callPhone(delivery.recipient_phone)} accessibilityLabel="Appeler le destinataire">
                    <Icon name="phone" size={14} color={colors.white} />
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.btnRow}>
                <SmallButton icon="directions" label="Itinéraire" onPress={() => handleOpenNavigation(delivery.dropoff_latitude, delivery.dropoff_longitude)} />
                {status === 'picked_up' && (
                  <SmallButton icon="shipping-fast" label="Je suis en route" onPress={() => changeStatus('in_transit')} disabled={updating} />
                )}
              </View>
            </View>

            {/* Étape 3 : encaisser */}
            <View style={styles.card}>
              <StepTitle number={3} title={`Encaisser ${formatFcfa(delivery.delivery_fee)}`} />

              {billedToMerchant ? (
                <StatusLine icon="check-circle" color={colors.success} text="Course facturée au marchand : rien à encaisser." />
              ) : isPaid ? (
                <StatusLine
                  icon="check-circle"
                  color={colors.success}
                  text={`Frais encaissés (${PAYMENT_METHODS[delivery.payment_method] || delivery.payment_method})`}
                />
              ) : paymentPending ? (
                <View style={styles.pendingBox}>
                  <ActivityIndicator color={colors.warning} />
                  <Text style={styles.pendingText}>
                    En attente de validation sur le téléphone du payeur ({PAYMENT_METHODS[delivery.payment_method]}). Mise à jour automatique.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.chosenMethod}>
                    <Icon name={PAYMENT_ICONS[delivery.payment_method] || 'money-bill-wave'} size={13} color={colors.textMuted} />
                    <Text style={styles.mutedText}>
                      Choix du client : <Text style={styles.strong}>{PAYMENT_METHODS[delivery.payment_method] || delivery.payment_method}</Text>
                    </Text>
                  </View>
                  {latestAttempt && ATTEMPT_PROBLEM[latestAttempt.status] && (
                    <StatusLine icon="exclamation-triangle" color={colors.warning} text={`${ATTEMPT_PROBLEM[latestAttempt.status]} Vous pouvez réessayer.`} />
                  )}

                  <PrimaryButton icon="money-bill-wave" label="Espèces reçues" onPress={confirmCash} loading={paying && !showMobileMoney} color={colors.success} />

                  {mobileMethods.length > 0 ? (
                    !showMobileMoney ? (
                      <OutlineButton icon="mobile-alt" label="Payer par Mobile Money" onPress={() => setShowMobileMoney(true)} />
                    ) : (
                      <View style={styles.mmBox}>
                        <View style={styles.segment}>
                          {mobileMethods.map((m) => (
                            <TouchableOpacity
                              key={m.code}
                              style={[styles.segmentItem, mmMethod === m.code && styles.segmentItemActive]}
                              onPress={() => setMmMethod(m.code)}>
                              <Text style={[styles.segmentText, mmMethod === m.code && styles.segmentTextActive]}>{m.label}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <Text style={common.label}>Numéro du payeur</Text>
                        <TextInput
                          style={common.input}
                          keyboardType="phone-pad"
                          placeholder="Ex. 90 12 34 56"
                          placeholderTextColor={colors.textSoft}
                          value={mmPhone}
                          onChangeText={setMmPhone}
                        />
                        <View style={styles.btnRow}>
                          <SmallButton icon="times" label="Annuler" onPress={() => setShowMobileMoney(false)} />
                          <SmallButton icon="paper-plane" label="Envoyer la demande" onPress={requestMobileMoney} disabled={paying} filled />
                        </View>
                      </View>
                    )
                  ) : (
                    <Text style={[styles.mutedText, { marginTop: 10 }]}>Mobile Money bientôt disponible : encaissez en espèces.</Text>
                  )}
                </>
              )}
            </View>

            {/* Étape 4 : code, signature et note du destinataire */}
            <View style={[styles.card, !canValidate && styles.cardDisabled]}>
              <StepTitle number={4} title="Remise et signature" />
              <Text style={styles.mutedText}>
                {canValidate
                  ? 'Saisissez le code à 4 chiffres du destinataire, puis tendez-lui le téléphone : il signe et peut noter la livraison.'
                  : 'Disponible une fois les frais encaissés.'}
              </Text>
              <TextInput
                style={styles.otpInput}
                placeholder="• • • •"
                placeholderTextColor={colors.textSoft}
                keyboardType="number-pad"
                maxLength={4}
                value={otpInput}
                onChangeText={setOtpInput}
                editable={canValidate}
              />
              {handover && (
                <View style={styles.signedRow}>
                  <Icon name="signature" size={13} color={colors.success} />
                  <Text style={styles.signedText}>
                    Signature reçue{handover.rating ? ` · ${handover.rating} étoile${handover.rating > 1 ? 's' : ''}` : ''}
                  </Text>
                  <TouchableOpacity onPress={() => { setHandover(null); setHandoverOpen(true); }} disabled={updating}>
                    <Text style={styles.signedLink}>Refaire signer</Text>
                  </TouchableOpacity>
                </View>
              )}
              <PrimaryButton
                icon={handover ? 'check' : 'signature'}
                label={handover ? 'Valider la livraison' : 'Faire signer le destinataire'}
                onPress={startHandover}
                loading={updating && !handoverOpen}
                disabled={!canValidate}
              />
            </View>

            <HandoverModal
              visible={handoverOpen}
              recipientName={delivery.recipient_name}
              moving={isMoving(delivery.vehicle_type)}
              loading={updating}
              onCancel={() => setHandoverOpen(false)}
              onConfirm={submitDelivery}
            />
          </>
        )}

        {status === 'delivered' && (
          <View style={styles.card}>
            <StatusLine icon="check-circle" color={colors.success} text="Livraison terminée" big />
            <Text style={styles.earningsText}>{formatFcfa(earnings)} de gains</Text>
            {!!delivery.rating && (
              <View style={styles.ratingRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Icon key={star} name="star" regular={delivery.rating < star} size={15} color={delivery.rating >= star ? '#f59e0b' : colors.textSoft} />
                ))}
                <Text style={styles.ratingRowText}>Note du destinataire</Text>
              </View>
            )}
          </View>
        )}

        {status === 'cancelled' && (
          <View style={styles.card}>
            <StatusLine icon="times-circle" color={colors.danger} text="Course annulée : rien à faire." big />
          </View>
        )}

        {/* Récapitulatif */}
        <View style={styles.card}>
          <Text style={styles.summaryTitle}>Récapitulatif</Text>
          <AddressLine icon="circle" color={colors.pickup} label="Ramassage" value={delivery.pickup_address} />
          <AddressLine icon="map-marker-alt" color={colors.dropoff} label="Livraison" value={delivery.dropoff_address} />
          <View style={styles.summaryRow}>
            <View style={styles.summaryChip}>
              <Icon name={vehicleIcon(delivery.vehicle_type)} size={11} color={colors.textMuted} />
              <Text style={styles.summaryChipText}>{vehicleLabel(delivery.vehicle_type)}</Text>
            </View>
            <View style={[styles.summaryChip, { backgroundColor: statusSoft(status) }]}>
              <Icon name={statusIcon(status)} size={11} color={statusColor(status)} />
              <Text style={[styles.summaryChipText, { color: statusColor(status) }]}>{statusLabel(status)}</Text>
            </View>
          </View>
          <View style={styles.earningsRow}>
            <Text style={styles.mutedText}>Vos gains (85 % de {formatFcfa(delivery.delivery_fee)})</Text>
            <Text style={styles.earningsValue}>{formatFcfa(earnings)}</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function StepTitle({ number, title }) {
  return (
    <View style={styles.stepTitleRow}>
      <View style={styles.stepNumber}>
        <Text style={styles.stepNumberText}>{number}</Text>
      </View>
      <Text style={styles.stepTitle}>{title}</Text>
    </View>
  );
}

function AddressLine({ icon, color, label, value }) {
  return (
    <View style={styles.addressLine}>
      <Icon name={icon} size={12} color={color} style={styles.addressIcon} />
      <View style={{ flex: 1 }}>
        <Text style={styles.addressLabel}>{label}</Text>
        <Text style={styles.addressValue}>{value}</Text>
      </View>
    </View>
  );
}

function StatusLine({ icon, color, text, big = false }) {
  return (
    <View style={styles.statusLine}>
      <Icon name={icon} size={big ? 18 : 14} color={color} />
      <Text style={[styles.statusLineText, { color }, big && { fontSize: 16 }]}>{text}</Text>
    </View>
  );
}

function PrimaryButton({ icon, label, onPress, loading = false, disabled = false, color = colors.primary }) {
  return (
    <TouchableOpacity
      style={[styles.primaryBtn, { backgroundColor: disabled ? colors.textSoft : color }]}
      onPress={onPress}
      disabled={loading || disabled}>
      {loading ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <>
          <Icon name={icon} size={14} color={colors.white} />
          <Text style={styles.primaryBtnText}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

function OutlineButton({ icon, label, onPress }) {
  return (
    <TouchableOpacity style={styles.outlineBtn} onPress={onPress}>
      <Icon name={icon} size={14} color={colors.primary} />
      <Text style={styles.outlineBtnText}>{label}</Text>
    </TouchableOpacity>
  );
}

function SmallButton({ icon, label, onPress, disabled = false, filled = false }) {
  return (
    <TouchableOpacity
      style={[styles.smallBtn, filled && styles.smallBtnFilled]}
      onPress={onPress}
      disabled={disabled}>
      <Icon name={icon} size={12} color={filled ? colors.white : colors.primary} />
      <Text style={[styles.smallBtnText, filled && { color: colors.white }]}>{label}</Text>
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
    height: 190,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  card: {
    ...common.card,
    marginBottom: 14,
  },
  cardDisabled: {
    opacity: 0.6,
  },
  arrivedCard: {
    borderWidth: 1.5,
    borderColor: colors.success,
  },
  arrivedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  arrivedIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrivedTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  contactRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  contactBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  contactBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  chatName: {
    color: colors.text,
    fontSize: 16,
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
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  stepTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  addressLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  addressIcon: {
    width: 14,
    textAlign: 'center',
    marginTop: 3,
  },
  addressLabel: {
    color: colors.textSoft,
    fontSize: 11,
    fontWeight: '600',
  },
  addressValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '500',
    marginTop: 1,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  smallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
    backgroundColor: colors.primarySoft,
  },
  smallBtnFilled: {
    backgroundColor: colors.primary,
  },
  smallBtnText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.bg,
  },
  noteText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 14,
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  outlineBtnText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  recipientBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    marginTop: 4,
  },
  recipientAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipientName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  recipientPhone: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 1,
  },
  callBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  statusLineText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  pendingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.warningSoft,
  },
  pendingText: {
    flex: 1,
    color: colors.warning,
    fontSize: 12,
    lineHeight: 17,
  },
  chosenMethod: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mutedText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  strong: {
    color: colors.text,
    fontWeight: '700',
  },
  mmBox: {
    marginTop: 12,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: 10,
    padding: 3,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 8,
  },
  segmentItemActive: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.primary,
  },
  signedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.successSoft,
  },
  signedText: {
    flex: 1,
    color: colors.success,
    fontSize: 13,
    fontWeight: '700',
  },
  signedLink: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 10,
  },
  ratingRowText: {
    color: colors.textMuted,
    fontSize: 12,
    marginLeft: 6,
  },
  otpInput: {
    ...common.input,
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 10,
    marginTop: 12,
  },
  earningsText: {
    color: colors.success,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 8,
  },
  summaryTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  summaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: colors.bg,
  },
  summaryChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  earningsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  earningsValue: {
    color: colors.success,
    fontSize: 17,
    fontWeight: '800',
  },
});
