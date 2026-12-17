import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { authService } from '../services/api';
import Icon from '../components/Icon';

// Moyens de déplacement proposés aux livreurs (valeur envoyée à l'API → libellé affiché)
const VEHICLES = [
  { value: 'Motorcycle', label: 'Moto', icon: 'motorcycle', noun: 'votre moto' },
  { value: 'Car', label: 'Voiture', icon: 'car', noun: 'votre voiture' },
  { value: 'Van', label: 'Van', icon: 'shuttle-van', noun: 'votre van' },
];

export default function AuthScreen({ onLoginSuccess }) {
  const [mode, setMode] = useState('login'); // 'login', 'register_client', 'register_courier'
  const [loading, setLoading] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  // Common Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Courier KYC Specific Fields
  const [idCardType, setIdCardType] = useState('CNI');
  const [idCardNumber, setIdCardNumber] = useState('');
  const [vehicleType, setVehicleType] = useState('Motorcycle');
  const [vehiclePlate, setVehiclePlate] = useState('');

  // KYC Photo Attachments
  const [photos, setPhotos] = useState({
    id_card_recto: null,
    id_card_verso: null,
    vehicle_plate_photo: null,
    vehicle_photo: null,
  });

  // Request Camera & Media Library Permissions with Clear Messages
  const requestCameraPermissions = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission Caméra Refusée',
        'L\'accès à l\'appareil photo est nécessaire pour capturer vos pièces justificatives KYC. Veuillez l\'autoriser dans les réglages de votre téléphone.'
      );
      return false;
    }
    return true;
  };

  const requestGalleryPermissions = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission Galerie Refusée',
        'L\'accès à vos photos est nécessaire pour sélectionner vos pièces d\'identité. Veuillez l\'autoriser dans les réglages.'
      );
      return false;
    }
    return true;
  };

  // Launch Camera or Gallery Picker with Image Compression
  const openPhotoSourcePicker = (fieldKey, title) => {
    Alert.alert(
      title || 'Ajouter une photo KYC',
      'Choisissez la source de l\'image :',
      [
        {
          text: 'Ouvrir l\'appareil photo',
          onPress: () => captureFromCamera(fieldKey),
        },
        {
          text: 'Choisir depuis la galerie',
          onPress: () => selectFromGallery(fieldKey),
        },
        { text: 'Annuler', style: 'cancel' },
      ]
    );
  };

  const captureFromCamera = async (fieldKey) => {
    const granted = await requestCameraPermissions();
    if (!granted) return;

    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.6, // Compression optimale pour réseaux mobiles lents
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setPhotos((prev) => ({
          ...prev,
          [fieldKey]: {
            uri: asset.uri,
            name: `${fieldKey}_${Date.now()}.jpg`,
            type: 'image/jpeg',
          },
        }));
        setUploadError(null);
      }
    } catch (err) {
      Alert.alert('Erreur Caméra', 'Impossible d\'ouvrir l\'appareil photo.');
    }
  };

  const selectFromGallery = async (fieldKey) => {
    const granted = await requestGalleryPermissions();
    if (!granted) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.6, // Compression optimale
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setPhotos((prev) => ({
          ...prev,
          [fieldKey]: {
            uri: asset.uri,
            name: `${fieldKey}_${Date.now()}.jpg`,
            type: 'image/jpeg',
          },
        }));
        setUploadError(null);
      }
    } catch (err) {
      Alert.alert('Erreur Galerie', 'Impossible de charger la photo sélectionnée.');
    }
  };

  // Validation Criteria: Submit button is disabled if required photos are missing
  const isCourierFormValid = () => {
    if (!name || !email || !phone || !password) return false;
    if (!idCardNumber.trim()) return false;
    if (!photos.id_card_recto || !photos.id_card_verso) return false;
    if (!vehiclePlate.trim()) return false;
    if (!photos.vehicle_photo || !photos.vehicle_plate_photo) return false;
    return true;
  };

  const selectedVehicle = VEHICLES.find((v) => v.value === vehicleType) || VEHICLES[0];

  const isFormValid = () => {
    if (mode === 'login') return !!(email && password);
    if (mode === 'register_client') return !!(name && email && phone && password);
    if (mode === 'register_courier') return isCourierFormValid();
    return false;
  };

  const handleSubmit = async () => {
    if (!isFormValid()) {
      Alert.alert('Champs Incomplets', 'Veuillez remplir tous les champs et ajouter toutes les photos obligatoires.');
      return;
    }

    setLoading(true);
    setUploadError(null);

    try {
      if (mode === 'login') {
        const res = await authService.login(email, password);
        Alert.alert('Succès', 'Connexion réussie !');
        onLoginSuccess(res.user);
      } else if (mode === 'register_client') {
        const res = await authService.registerClient({ name, email, phone, password });
        Alert.alert('Succès', 'Compte client créé avec succès !');
        onLoginSuccess(res.user);
      } else if (mode === 'register_courier') {
        const formData = new FormData();
        formData.append('name', name);
        formData.append('email', email);
        formData.append('phone', phone);
        formData.append('password', password);
        formData.append('id_card_type', idCardType);
        formData.append('id_card_number', idCardNumber.trim());
        formData.append('vehicle_type', vehicleType);
        formData.append('vehicle_plate', vehiclePlate.trim());

        // Upload photos mandatory fields
        if (photos.id_card_recto) {
          formData.append('id_card_recto', photos.id_card_recto);
        }
        if (photos.id_card_verso) {
          formData.append('id_card_verso', photos.id_card_verso);
        }
        if (photos.vehicle_photo) {
          formData.append('vehicle_photo', photos.vehicle_photo);
        }
        if (photos.vehicle_plate_photo) {
          formData.append('vehicle_plate_photo', photos.vehicle_plate_photo);
        }

        const res = await authService.registerCourier(formData);
        Alert.alert(
          'Dossier KYC transmis',
          'Votre inscription livreur avec pièces recto/verso et véhicule a bien été soumise. L\'administration vérifie vos documents avant d\'activer votre compte.'
        );
        onLoginSuccess(res.user);
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Une erreur est survenue lors de l\'envoi des données.';
      setUploadError(msg);
      Alert.alert('Échec de l\'envoi', msg);
    } finally {
      setLoading(false);
    }
  };

  // Reusable Photo Picker Card Component
  const renderPhotoCard = ({ fieldKey, title, description, isMandatory }) => {
    const photo = photos[fieldKey];

    return (
      <View style={styles.photoCard}>
        <View style={styles.photoCardHeader}>
          <Text style={styles.photoCardTitle}>
            {title} {isMandatory && <Text style={styles.mandatoryStar}>*</Text>}
          </Text>
          {isMandatory && (
            <View style={[styles.badge, photo ? styles.badgeSuccess : styles.badgeWarning]}>
              {photo && <Icon name="check" size={9} color="#047857" />}
              <Text style={[styles.badgeText, photo ? styles.badgeTextSuccess : styles.badgeTextWarning]}>
                {photo ? 'Reçu' : 'Obligatoire'}
              </Text>
            </View>
          )}
        </View>
        <Text style={styles.photoCardDesc}>{description}</Text>

        {photo ? (
          <View style={styles.previewContainer}>
            <Image source={{ uri: photo.uri }} style={styles.previewImage} resizeMode="cover" />
            <View style={styles.previewOverlay}>
              <View style={styles.previewSuccessRow}>
                <Icon name="check-circle" size={12} color="#059669" />
                <Text style={styles.previewSuccessText}>Image capturée et compressée</Text>
              </View>
              <TouchableOpacity
                style={styles.retakeBtn}
                onPress={() => openPhotoSourcePicker(fieldKey, `Reprendre : ${title}`)}>
                <Icon name="redo-alt" size={10} color="#ffffff" />
                <Text style={styles.retakeBtnText}>Reprendre</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.emptyPhotoBox}
            onPress={() => openPhotoSourcePicker(fieldKey, `Capturer : ${title}`)}>
            <Icon name="camera" size={22} color="#0052cc" style={styles.emptyPhotoIcon} />
            <Text style={styles.emptyPhotoText}>Prendre / Choisir la photo</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Brand Header */}
      <View style={styles.header}>
        <View style={styles.logoBadge}>
          <Image source={require('../../assets/logo.png')} style={styles.logoImage} resizeMode="contain" />
        </View>
        <Text style={styles.brandTitle}>ANGGELOS</Text>
        <Text style={styles.brandSubtitle}>Plateforme Intelligente de Livraison Express</Text>
      </View>

      {/* Mode Switcher Tabs */}
      <View style={styles.tabsContainer}>
        <TouchableOpacity
          style={[styles.tab, mode === 'login' && styles.activeTab]}
          onPress={() => setMode('login')}>
          <Text style={[styles.tabText, mode === 'login' && styles.activeTabText]}>Connexion</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, mode === 'register_client' && styles.activeTab]}
          onPress={() => setMode('register_client')}>
          <Text style={[styles.tabText, mode === 'register_client' && styles.activeTabText]}>Client</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, mode === 'register_courier' && styles.activeTab]}
          onPress={() => setMode('register_courier')}>
          <Text style={[styles.tabText, mode === 'register_courier' && styles.activeTabText]}>Livreur KYC</Text>
        </TouchableOpacity>
      </View>

      {/* Form Card */}
      <View style={styles.formCard}>
        {mode !== 'login' && (
          <>
            <Text style={styles.label}>Nom Complet / Raison Sociale *</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: Kofi Mensah"
              placeholderTextColor="#64748b"
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.label}>Numéro de Téléphone *</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: +228 90 12 34 56"
              placeholderTextColor="#64748b"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
          </>
        )}

        <Text style={styles.label}>Adresse E-mail *</Text>
        <TextInput
          style={styles.input}
          placeholder="votre@email.com"
          placeholderTextColor="#64748b"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />

        <Text style={styles.label}>Mot de Passe *</Text>
        <TextInput
          style={styles.input}
          placeholder="••••••••"
          placeholderTextColor="#64748b"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        {/* Courier KYC Section */}
        {mode === 'register_courier' && (
          <View style={styles.kycSection}>
            <View style={styles.titleRow}>
              <Icon name="id-card" size={15} color="#0052cc" />
              <Text style={styles.kycHeader}>Pièce d'identité et véhicule (KYC)</Text>
            </View>
            <Text style={styles.kycNotice}>
              Veuillez fournir des photos claires et lisibles. Vos photos sont compressées pour économiser vos données mobiles.
            </Text>

            {/* Type de pièce */}
            <Text style={styles.label}>Type de Pièce d'Identité *</Text>
            <View style={styles.optionsRow}>
              {['CNI', 'Passport', 'Carte Electeur'].map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[styles.optionChip, idCardType === type && styles.activeOptionChip]}
                  onPress={() => setIdCardType(type)}>
                  <Text style={[styles.optionText, idCardType === type && styles.activeOptionText]}>{type}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Numéro de la Pièce *</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: CNI-TG-2026-001"
              placeholderTextColor="#64748b"
              value={idCardNumber}
              onChangeText={setIdCardNumber}
            />

            {/* Photo 1: Recto ID */}
            {renderPhotoCard({
              fieldKey: 'id_card_recto',
              title: 'Photo du RECTO de la carte',
              description: 'Face avant avec votre nom et votre photo d\'identité.',
              isMandatory: true,
            })}

            {/* Photo 2: Verso ID */}
            {renderPhotoCard({
              fieldKey: 'id_card_verso',
              title: 'Photo du VERSO de la carte',
              description: 'Face arrière de la pièce d\'identité.',
              isMandatory: true,
            })}

            <View style={[styles.titleRow, styles.sectionDividerRow]}>
              <Icon name={selectedVehicle.icon} size={14} color="#0052cc" />
              <Text style={styles.sectionDivider}>Moyen de déplacement et immatriculation</Text>
            </View>

            {/* Type de véhicule : Moto, Voiture ou Van */}
            <Text style={styles.label}>Moyen de Déplacement *</Text>
            <View style={styles.optionsRow}>
              {VEHICLES.map((v) => (
                <TouchableOpacity
                  key={v.value}
                  style={[styles.optionChip, vehicleType === v.value && styles.activeOptionChip]}
                  onPress={() => setVehicleType(v.value)}>
                  <Icon name={v.icon} size={12} color={vehicleType === v.value ? '#ffffff' : '#64748b'} />
                  <Text style={[styles.optionText, vehicleType === v.value && styles.activeOptionText]}>{v.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Saisie de la plaque */}
            <Text style={styles.label}>Plaque d'Immatriculation *</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: TG-4892-AZ"
              placeholderTextColor="#64748b"
              autoCapitalize="characters"
              value={vehiclePlate}
              onChangeText={setVehiclePlate}
            />

            {/* Photo 3 : le véhicule vu en entier */}
            {renderPhotoCard({
              fieldKey: 'vehicle_photo',
              title: `Photo de ${selectedVehicle.noun}`,
              description: `Prenez ${selectedVehicle.noun} en entier, bien visible.`,
              isMandatory: true,
            })}

            {/* Photo 4 : la plaque d'immatriculation */}
            {renderPhotoCard({
              fieldKey: 'vehicle_plate_photo',
              title: 'Photo de la Plaque d\'Immatriculation',
              description: 'Le numéro de la plaque doit être parfaitement lisible.',
              isMandatory: true,
            })}
          </View>
        )}

        {/* Error retry notification */}
        {uploadError && (
          <View style={styles.errorBox}>
            <View style={styles.titleRow}>
              <Icon name="exclamation-circle" size={13} color="#991b1b" />
              <Text style={styles.errorText}>{uploadError}</Text>
            </View>
            <TouchableOpacity style={styles.retryBtn} onPress={handleSubmit}>
              <Icon name="redo-alt" size={11} color="#ffffff" />
              <Text style={styles.retryBtnText}>Réessayer l'envoi</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Submit Button (Disabled if photos missing) */}
        <TouchableOpacity
          style={[styles.submitBtn, !isFormValid() && styles.disabledSubmitBtn]}
          onPress={handleSubmit}
          disabled={loading || !isFormValid()}>
          {loading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.submitBtnText}>
              {mode === 'login'
                ? 'Se Connecter'
                : mode === 'register_client'
                ? 'Créer Compte Client'
                : isFormValid()
                ? 'Soumettre mon dossier'
                : 'Complétez les champs et photos obligatoires'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: '#f8fafc',
    flexGrow: 1,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 20,
  },
  logoBadge: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 6,
    elevation: 2,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0052cc',
    letterSpacing: 1,
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#10b981',
    fontWeight: '700',
    marginTop: 2,
  },
  tabsContainer: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  activeTab: {
    backgroundColor: '#0052cc',
  },
  tabText: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  activeTabText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 2,
  },
  label: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: '#0f172a',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    fontWeight: '500',
  },
  kycSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  kycHeader: {
    color: '#0052cc',
    fontSize: 15,
    fontWeight: 'bold',
  },
  kycNotice: {
    color: '#64748b',
    fontSize: 11,
    marginBottom: 12,
  },
  sectionDividerRow: {
    marginTop: 20,
    marginBottom: 8,
  },
  sectionDivider: {
    color: '#0f172a',
    fontSize: 14,
    fontWeight: 'bold',
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  activeOptionChip: {
    backgroundColor: '#0052cc',
    borderColor: '#0052cc',
  },
  optionText: {
    color: '#64748b',
    fontSize: 12,
  },
  activeOptionText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  photoCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  photoCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  photoCardTitle: {
    color: '#1e293b',
    fontSize: 13,
    fontWeight: 'bold',
    flex: 1,
  },
  mandatoryStar: {
    color: '#ef4444',
  },
  photoCardDesc: {
    color: '#64748b',
    fontSize: 11,
    marginBottom: 10,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeWarning: {
    backgroundColor: '#fef3c7',
  },
  badgeSuccess: {
    backgroundColor: '#d1fae5',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  badgeTextWarning: {
    color: '#b45309',
  },
  badgeTextSuccess: {
    color: '#047857',
  },
  emptyPhotoBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  emptyPhotoIcon: {
    marginBottom: 6,
  },
  emptyPhotoText: {
    color: '#0052cc',
    fontSize: 12,
    fontWeight: 'bold',
  },
  previewContainer: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  previewImage: {
    width: '100%',
    height: 150,
  },
  previewOverlay: {
    backgroundColor: '#ffffff',
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewSuccessRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  previewSuccessText: {
    color: '#059669',
    fontSize: 11,
    fontWeight: 'bold',
  },
  retakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0052cc',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retakeBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
    alignItems: 'center',
  },
  errorText: {
    flexShrink: 1,
    color: '#991b1b',
    fontSize: 12,
    fontWeight: '600',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: '#dc2626',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  submitBtn: {
    backgroundColor: '#0052cc',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
    elevation: 3,
  },
  disabledSubmitBtn: {
    backgroundColor: '#94a3b8',
    elevation: 0,
  },
  submitBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
  },
});
