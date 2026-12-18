import React, { useEffect, useRef, useState } from 'react';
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
  BackHandler,
} from 'react-native';
import { SvgXml } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import { authService } from '../services/api';
import { useHoldUpdates } from '../services/autoUpdate';
import Icon from '../components/Icon';
import PhotoShrinker, { preparePhoto } from '../components/PhotoShrinker';
import { ROLE_ILLUSTRATIONS } from '../components/onboarding/illustrations';
import { colors, shadow } from '../theme';

// Moyens de déplacement proposés aux livreurs (valeur envoyée à l'API → libellé affiché)
const VEHICLES = [
  { value: 'Motorcycle', label: 'Moto', icon: 'motorcycle', noun: 'votre moto' },
  { value: 'Car', label: 'Voiture', icon: 'car', noun: 'votre voiture' },
  { value: 'Van', label: 'Van', icon: 'shuttle-van', noun: 'votre van' },
  { value: 'Truck', label: 'Camion de déménagement', icon: 'truck-moving', noun: 'votre camion' },
];

// Photos du dossier : la photo est lue en base64 (envoyée en JSON, l'hébergeur bloquant
// les envois de fichiers), puis réduite avant l'envoi
const PICKER_OPTIONS = {
  mediaTypes: ImagePicker.MediaTypeOptions.Images,
  allowsEditing: true,
  quality: 0.8,
  base64: true,
};

// Les deux types de compte proposés après « Créer un compte »
const ROLES = {
  register_client: {
    art: ROLE_ILLUSTRATIONS.client,
    tint: colors.primarySoft,
    choice: 'Je suis client',
    choiceText: 'J\'envoie des colis et je suis leur livraison en direct, jusqu\'à destination.',
    title: 'Compte client',
    subtitle: 'Quelques informations, et vous pourrez envoyer votre premier colis.',
  },
  register_courier: {
    art: ROLE_ILLUSTRATIONS.courier,
    tint: colors.successSoft,
    choice: 'Je suis livreur ou déménageur',
    choiceText: 'Je livre des colis ou je fais des déménagements, et je gagne de l\'argent. Mon dossier est vérifié avant l\'activation.',
    title: 'Devenir livreur',
    subtitle: 'Renseignez vos informations et votre dossier. Notre équipe le vérifie avant d\'activer votre compte.',
  },
};

// Champ de saisie avec icône (défini hors de l'écran pour garder le focus pendant la frappe)
function Field({ label, icon, right, ...inputProps }) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <Icon name={icon} size={14} color={colors.textSoft} style={styles.inputIcon} />
        <TextInput style={styles.input} placeholderTextColor={colors.textSoft} {...inputProps} />
        {right}
      </View>
    </>
  );
}

function RoleCard({ role, onPress }) {
  return (
    <TouchableOpacity style={styles.roleCard} onPress={onPress} activeOpacity={0.85}>
      <View style={[styles.roleArt, { backgroundColor: role.tint }]}>
        <SvgXml xml={role.art} width={58} height={58} />
      </View>
      <View style={styles.roleBody}>
        <Text style={styles.roleTitle}>{role.choice}</Text>
        <Text style={styles.roleText}>{role.choiceText}</Text>
      </View>
      <Icon name="chevron-right" size={14} color={colors.textSoft} />
    </TouchableOpacity>
  );
}

export default function AuthScreen({ onLoginSuccess }) {
  const [mode, setMode] = useState('login'); // 'login', 'choose', 'register_client', 'register_courier'
  const [loading, setLoading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const scrollRef = useRef(null);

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

  // Photos du dossier : { uri (aperçu), data (photo réduite en base64, null pendant la préparation) }
  const [photos, setPhotos] = useState({
    id_card_recto: null,
    id_card_verso: null,
    vehicle_plate_photo: null,
    vehicle_photo: null,
  });
  const shrinkerRef = useRef(null);
  const preparingPhotos = Object.values(photos).some((photo) => photo && !photo.data);

  const isRegister = mode === 'register_client' || mode === 'register_courier';

  // Inscription en cours (champs, photos du dossier) : pas de redémarrage pour une mise à jour
  useHoldUpdates(isRegister);

  const switchMode = (next) => {
    setMode(next);
    setUploadError(null);
    setShowPassword(false);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  // Bouton retour d'Android : formulaire → choix du compte → connexion
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isRegister) {
        switchMode('choose');
        return true;
      }
      if (mode === 'choose') {
        switchMode('login');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [mode]);

  // Request Camera & Media Library Permissions with Clear Messages
  const requestCameraPermissions = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Appareil photo refusé',
        'L\'accès à l\'appareil photo est nécessaire pour photographier vos documents. Autorisez-le dans les réglages de votre téléphone.'
      );
      return false;
    }
    return true;
  };

  const requestGalleryPermissions = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Accès aux photos refusé',
        'L\'accès à vos photos est nécessaire pour choisir vos documents. Autorisez-le dans les réglages.'
      );
      return false;
    }
    return true;
  };

  // Launch Camera or Gallery Picker with Image Compression
  const openPhotoSourcePicker = (fieldKey, title) => {
    Alert.alert(
      title || 'Ajouter une photo',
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

  // Photo choisie : aperçu immédiat, puis réduction (1600 px) pour un envoi rapide
  const keepPhoto = async (fieldKey, asset) => {
    setPhotos((prev) => ({ ...prev, [fieldKey]: { uri: asset.uri, data: null } }));
    setUploadError(null);

    const data = await preparePhoto(shrinkerRef.current, asset, { maxSide: 1600, quality: 0.75 });
    setPhotos((prev) => {
      if (prev[fieldKey]?.uri !== asset.uri) return prev; // photo reprise entre-temps
      return { ...prev, [fieldKey]: data ? { uri: asset.uri, data } : null };
    });
    if (!data) {
      Alert.alert('Photo illisible', 'Cette photo n\'a pas pu être préparée. Reprenez-la, s\'il vous plaît.');
    }
  };

  const captureFromCamera = async (fieldKey) => {
    const granted = await requestCameraPermissions();
    if (!granted) return;

    try {
      const result = await ImagePicker.launchCameraAsync(PICKER_OPTIONS);
      if (!result.canceled && result.assets && result.assets.length > 0) {
        keepPhoto(fieldKey, result.assets[0]);
      }
    } catch (err) {
      Alert.alert('Erreur Caméra', 'Impossible d\'ouvrir l\'appareil photo.');
    }
  };

  const selectFromGallery = async (fieldKey) => {
    const granted = await requestGalleryPermissions();
    if (!granted) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
      if (!result.canceled && result.assets && result.assets.length > 0) {
        keepPhoto(fieldKey, result.assets[0]);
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
    return !preparingPhotos;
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
      Alert.alert('Champs incomplets', 'Veuillez remplir tous les champs et ajouter toutes les photos obligatoires.');
      return;
    }

    setLoading(true);
    setUploadError(null);

    try {
      if (mode === 'login') {
        const res = await authService.login(email, password);
        onLoginSuccess(res.user);
      } else if (mode === 'register_client') {
        const res = await authService.registerClient({ name, email, phone, password });
        Alert.alert('Compte créé', 'Bienvenue sur Anggelos !');
        onLoginSuccess(res.user);
      } else if (mode === 'register_courier') {
        // Dossier envoyé en JSON, photos réduites en base64
        const res = await authService.registerCourier({
          name,
          email,
          phone,
          password,
          id_card_type: idCardType,
          id_card_number: idCardNumber.trim(),
          vehicle_type: vehicleType,
          vehicle_plate: vehiclePlate.trim(),
          id_card_recto: photos.id_card_recto.data,
          id_card_verso: photos.id_card_verso.data,
          vehicle_photo: photos.vehicle_photo.data,
          vehicle_plate_photo: photos.vehicle_plate_photo.data,
        });
        Alert.alert(
          'Dossier envoyé',
          'Votre inscription a bien été reçue. Notre équipe vérifie vos documents avant d\'activer votre compte.'
        );
        onLoginSuccess(res.user);
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Une erreur est survenue lors de l\'envoi des données.';
      setUploadError(msg);
      if (mode !== 'login') {
        Alert.alert('Échec de l\'envoi', msg);
      }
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
            <View style={[styles.badge, photo?.data ? styles.badgeSuccess : styles.badgeWarning]}>
              {photo?.data && <Icon name="check" size={9} color="#047857" />}
              {photo && !photo.data && <ActivityIndicator size="small" color="#b45309" style={styles.badgeSpinner} />}
              <Text style={[styles.badgeText, photo?.data ? styles.badgeTextSuccess : styles.badgeTextWarning]}>
                {photo ? (photo.data ? 'Prête' : 'Préparation…') : 'Obligatoire'}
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
                <Text style={styles.previewSuccessText}>Photo ajoutée</Text>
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
            onPress={() => openPhotoSourcePicker(fieldKey, title)}>
            <Icon name="camera" size={22} color="#0052cc" style={styles.emptyPhotoIcon} />
            <Text style={styles.emptyPhotoText}>Prendre / Choisir la photo</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const passwordToggle = (
    <TouchableOpacity onPress={() => setShowPassword((v) => !v)} hitSlop={10} style={styles.inputAction}>
      <Icon name={showPassword ? 'eye-slash' : 'eye'} size={15} color={colors.textMuted} />
    </TouchableOpacity>
  );

  const errorBox = uploadError && (
    <View style={styles.errorBox}>
      <View style={styles.titleRow}>
        <Icon name="exclamation-circle" size={13} color="#991b1b" />
        <Text style={styles.errorText}>{uploadError}</Text>
      </View>
      {mode === 'register_courier' && (
        <TouchableOpacity style={styles.retryBtn} onPress={handleSubmit}>
          <Icon name="redo-alt" size={11} color="#ffffff" />
          <Text style={styles.retryBtnText}>Réessayer l'envoi</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const submitLabel =
    mode === 'login'
      ? 'Se connecter'
      : mode === 'register_client'
      ? 'Créer mon compte'
      : preparingPhotos
      ? 'Préparation des photos…'
      : isFormValid()
      ? 'Envoyer mon dossier'
      : 'Complétez les champs et photos obligatoires';

  const submitButton = (
    <TouchableOpacity
      style={[styles.submitBtn, !isFormValid() && styles.disabledSubmitBtn]}
      onPress={handleSubmit}
      disabled={loading || !isFormValid()}
      activeOpacity={0.85}>
      {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.submitBtnText}>{submitLabel}</Text>}
    </TouchableOpacity>
  );

  const backButton = (target) => (
    <TouchableOpacity style={styles.backBtn} onPress={() => switchMode(target)} hitSlop={10}>
      <Icon name="arrow-left" size={14} color={colors.text} />
      <Text style={styles.backText}>Retour</Text>
    </TouchableOpacity>
  );

  const loginLink = (
    <TouchableOpacity style={styles.linkRow} onPress={() => switchMode('login')} hitSlop={8}>
      <Text style={styles.linkMuted}>Vous avez déjà un compte ? </Text>
      <Text style={styles.link}>Se connecter</Text>
    </TouchableOpacity>
  );

  // ─── Connexion ───
  const renderLogin = () => (
    <>
      <View style={styles.header}>
        <View style={styles.logoBadge}>
          <Image source={require('../../assets/logo.png')} style={styles.logoImage} resizeMode="contain" />
        </View>
        <Text style={styles.brandTitle}>ANGGELOS</Text>
        <Text style={styles.brandSubtitle}>Plateforme Intelligente de Livraison Express</Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.formTitle}>Connexion</Text>
        <Text style={styles.formSubtitle}>Heureux de vous revoir. Connectez-vous pour continuer.</Text>

        <Field
          label="Adresse e-mail"
          icon="envelope"
          placeholder="votre@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
        <Field
          label="Mot de passe"
          icon="lock"
          placeholder="Votre mot de passe"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={handleSubmit}
          right={passwordToggle}
        />

        {errorBox}
        {submitButton}
      </View>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>Pas encore de compte ?</Text>
        <View style={styles.dividerLine} />
      </View>

      <TouchableOpacity style={styles.outlineBtn} onPress={() => switchMode('choose')} activeOpacity={0.85}>
        <Icon name="user-plus" size={14} color={colors.primary} />
        <Text style={styles.outlineBtnText}>Créer un compte</Text>
      </TouchableOpacity>
    </>
  );

  // ─── Choix : client ou livreur ───
  const renderChooseRole = () => (
    <>
      {backButton('login')}
      <Text style={styles.pageTitle}>Créer un compte</Text>
      <Text style={styles.pageSubtitle}>Comment souhaitez-vous utiliser Anggelos ?</Text>

      <RoleCard role={ROLES.register_client} onPress={() => switchMode('register_client')} />
      <RoleCard role={ROLES.register_courier} onPress={() => switchMode('register_courier')} />

      {loginLink}
    </>
  );

  // ─── Inscription client ou livreur ───
  const renderRegister = () => {
    const role = ROLES[mode];
    const isCourier = mode === 'register_courier';

    return (
      <>
        {backButton('choose')}
        <View style={styles.registerHead}>
          <View style={[styles.registerArt, { backgroundColor: role.tint }]}>
            <SvgXml xml={role.art} width={46} height={46} />
          </View>
          <View style={styles.registerHeadText}>
            <Text style={styles.pageTitleCompact}>{role.title}</Text>
            <Text style={styles.pageSubtitleCompact}>{role.subtitle}</Text>
          </View>
        </View>

        <View style={styles.formCard}>
          <Field
            label={isCourier ? 'Nom complet *' : 'Nom complet ou raison sociale *'}
            icon="user"
            placeholder="ex : Kofi Mensah"
            value={name}
            onChangeText={setName}
          />
          <Field
            label="Numéro de téléphone *"
            icon="phone-alt"
            placeholder="ex : +228 90 12 34 56"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />
          <Field
            label="Adresse e-mail *"
            icon="envelope"
            placeholder="votre@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
          <Field
            label="Mot de passe *"
            icon="lock"
            placeholder="Choisissez un mot de passe"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            value={password}
            onChangeText={setPassword}
            right={passwordToggle}
          />

          {isCourier && (
            <View style={styles.kycSection}>
              <View style={styles.titleRow}>
                <Icon name="id-card" size={15} color="#0052cc" />
                <Text style={styles.kycHeader}>Pièce d'identité</Text>
              </View>
              <Text style={styles.kycNotice}>
                Des photos nettes et lisibles. Elles sont compressées pour économiser vos données mobiles.
              </Text>

              <Text style={styles.label}>Type de pièce *</Text>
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

              <Field
                label="Numéro de la pièce *"
                icon="hashtag"
                placeholder="ex : CNI-TG-2026-001"
                value={idCardNumber}
                onChangeText={setIdCardNumber}
              />

              {renderPhotoCard({
                fieldKey: 'id_card_recto',
                title: 'Photo du RECTO de la carte',
                description: 'Face avant avec votre nom et votre photo d\'identité.',
                isMandatory: true,
              })}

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

              <Text style={styles.label}>Moyen de déplacement *</Text>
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

              <Field
                label="Plaque d'immatriculation *"
                icon="hashtag"
                placeholder="ex : TG-4892-AZ"
                autoCapitalize="characters"
                value={vehiclePlate}
                onChangeText={setVehiclePlate}
              />

              {renderPhotoCard({
                fieldKey: 'vehicle_photo',
                title: `Photo de ${selectedVehicle.noun}`,
                description: `Prenez ${selectedVehicle.noun} en entier, bien visible.`,
                isMandatory: true,
              })}

              {renderPhotoCard({
                fieldKey: 'vehicle_plate_photo',
                title: 'Photo de la plaque d\'immatriculation',
                description: 'Le numéro de la plaque doit être parfaitement lisible.',
                isMandatory: true,
              })}
            </View>
          )}

          {errorBox}
          {submitButton}
        </View>

        {loginLink}
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {mode === 'login' && renderLogin()}
        {mode === 'choose' && renderChooseRole()}
        {isRegister && renderRegister()}
      </ScrollView>
      {mode === 'register_courier' && <PhotoShrinker ref={shrinkerRef} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    padding: 20,
    backgroundColor: '#f8fafc',
    flexGrow: 1,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 22,
    marginTop: 28,
  },
  logoBadge: {
    width: 84,
    height: 84,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 8,
    ...shadow,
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
  formCard: {
    backgroundColor: '#ffffff',
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...shadow,
  },
  formTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
  },
  formSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 6,
  },
  label: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 14,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 14,
  },
  inputIcon: {
    width: 18,
    marginRight: 10,
    textAlign: 'center',
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    color: '#0f172a',
    fontSize: 14,
    fontWeight: '500',
  },
  inputAction: {
    paddingLeft: 10,
    paddingVertical: 8,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 26,
    marginBottom: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingVertical: 14,
  },
  outlineBtnText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingVertical: 8,
    paddingRight: 12,
    marginTop: 8,
    marginBottom: 14,
  },
  backText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  pageTitle: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '800',
  },
  pageSubtitle: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
    marginBottom: 22,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.white,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  roleArt: {
    width: 74,
    height: 74,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleBody: {
    flex: 1,
  },
  roleTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 4,
  },
  roleText: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  registerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 18,
  },
  registerArt: {
    width: 60,
    height: 60,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerHeadText: {
    flex: 1,
  },
  pageTitleCompact: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
  },
  pageSubtitleCompact: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 3,
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 22,
  },
  linkMuted: {
    color: colors.textMuted,
    fontSize: 13,
  },
  link: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  kycSection: {
    marginTop: 20,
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
    marginBottom: 4,
  },
  sectionDividerRow: {
    marginTop: 20,
    marginBottom: 0,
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
    marginBottom: 2,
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
  badgeSpinner: {
    transform: [{ scale: 0.6 }],
    width: 12,
    height: 12,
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
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 22,
    elevation: 3,
  },
  disabledSubmitBtn: {
    backgroundColor: '#94a3b8',
    elevation: 0,
  },
  submitBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 15,
  },
});
