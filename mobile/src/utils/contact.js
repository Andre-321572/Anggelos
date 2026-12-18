import { Alert, Linking } from 'react-native';

// Indicatif du Togo, ajouté aux numéros locaux à 8 chiffres
const COUNTRY_CODE = '228';

/** Numéro au format international sans « + » (ex. 22890123456), pour WhatsApp. */
export function internationalNumber(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 8) digits = COUNTRY_CODE + digits;
  return digits;
}

/** Appel téléphonique direct. */
export function callPhone(phone) {
  if (!phone) return;
  Linking.openURL(`tel:${String(phone).replace(/[^\d+]/g, '')}`).catch(() =>
    Alert.alert('Appel impossible', `Composez le ${phone} depuis votre téléphone.`)
  );
}

/** Ouvre une discussion WhatsApp avec ce numéro, message pré-rempli. */
export function openWhatsApp(phone, message = '') {
  const number = internationalNumber(phone);
  if (number.length < 8) {
    Alert.alert('Numéro invalide', 'Ce numéro ne peut pas être utilisé sur WhatsApp.');
    return;
  }
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  Linking.openURL(`https://wa.me/${number}${text}`).catch(() =>
    Alert.alert('WhatsApp indisponible', 'Installez WhatsApp ou appelez directement ce numéro.')
  );
}
