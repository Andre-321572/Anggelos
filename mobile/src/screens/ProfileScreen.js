import React, { useRef, useState } from 'react';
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
import { useHoldUpdates } from '../services/autoUpdate';
import { MAP_ORIGIN } from '../services/geo';
import Icon from '../components/Icon';
import PhotoShrinker, { preparePhoto } from '../components/PhotoShrinker';

// Photo de profil : lue en base64 (envoyée en JSON, l'hébergeur bloquant les envois de fichiers)
const AVATAR_PICKER = {
  mediaTypes: ImagePicker.MediaTypeOptions.Images,
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.8,
  base64: true,
};

export default function ProfileScreen({ user, onBack, onLogout, onUserUpdated }) {
  // Modification du profil ou de la photo en cours : pas de redémarrage pour une mise à jour
  useHoldUpdates();
  const shrinkerRef = useRef(null);

  // Profile Information
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [avatarUri, setAvatarUri] = useState(
    user?.avatar ? `${MAP_ORIGIN}/storage/${user.avatar}` : null
  );

  // Password Modification Fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirmation, setNewPasswordConfirmation] = useState('');

  // UI States
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadingPassword, setLoadingPassword] = useState(false);
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' or 'password'

  // Image Picker Logic
  const requestPermissions = async (type) => {
    if (type === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Caméra',
          'L\'accès à l\'appareil photo est requis pour prendre une photo de profil.'
        );
        return false;
      }
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Galerie',
          'L\'accès à la galerie est requis pour sélectionner une photo de profil.'
        );
        return false;
      }
    }
    return true;
  };

  const handlePickAvatarSource = () => {
    Alert.alert(
      'Photo de Profil',
      'Choisissez la source de l\'image :',
      [
        {
          text: 'Appareil photo',
          onPress: async () => {
            const ok = await requestPermissions('camera');
            if (!ok) return;
            const res = await ImagePicker.launchCameraAsync(AVATAR_PICKER);
            if (!res.canceled && res.assets && res.assets.length > 0) {
              uploadAvatar(res.assets[0]);
            }
          },
        },
        {
          text: 'Choisir depuis la galerie',
          onPress: async () => {
            const ok = await requestPermissions('gallery');
            if (!ok) return;
            const res = await ImagePicker.launchImageLibraryAsync(AVATAR_PICKER);
            if (!res.canceled && res.assets && res.assets.length > 0) {
              uploadAvatar(res.assets[0]);
            }
          },
        },
        { text: 'Annuler', style: 'cancel' },
      ]
    );
  };

  const uploadAvatar = async (asset) => {
    setLoadingProfile(true);
    try {
      const avatar = await preparePhoto(shrinkerRef.current, asset, { maxSide: 600, quality: 0.8 });
      if (!avatar) {
        Alert.alert('Photo illisible', 'Cette photo n\'a pas pu être préparée. Choisissez-en une autre.');
        return;
      }

      const res = await authService.updateProfile({ avatar });
      setAvatarUri(asset.uri);
      Alert.alert('Succès', 'Votre photo de profil a été mise à jour avec succès !');
      if (onUserUpdated) onUserUpdated(res.user);
    } catch (err) {
      console.log('Error uploading avatar:', err?.response?.data || err);
      Alert.alert(
        'Erreur',
        err?.response?.data?.message || 'Impossible de mettre à jour la photo de profil.'
      );
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!name.trim() || !phone.trim()) {
      Alert.alert('Champs requis', 'Veuillez remplir votre nom et votre numéro de téléphone.');
      return;
    }

    setLoadingProfile(true);
    try {
      const res = await authService.updateProfile({ name, phone });
      Alert.alert('Profil mis à jour', 'Vos informations personnelles ont été modifiées.');
      if (onUserUpdated) onUserUpdated(res.user);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Échec de la mise à jour du profil.';
      Alert.alert('Erreur', msg);
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !newPasswordConfirmation) {
      Alert.alert('Champs requis', 'Veuillez remplir tous les champs du mot de passe.');
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert('Mot de passe trop court', 'Le nouveau mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    if (newPassword !== newPasswordConfirmation) {
      Alert.alert('Erreur de confirmation', 'Le nouveau mot de passe et sa confirmation ne correspondent pas.');
      return;
    }

    setLoadingPassword(true);
    try {
      await authService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirmation: newPasswordConfirmation,
      });
      Alert.alert('Succès', 'Votre mot de passe a été modifié avec succès !');
      setCurrentPassword('');
      setNewPassword('');
      setNewPasswordConfirmation('');
    } catch (err) {
      const msg = err?.response?.data?.errors?.current_password?.[0] || err?.response?.data?.message || 'Erreur lors du changement de mot de passe.';
      Alert.alert('Erreur', msg);
    } finally {
      setLoadingPassword(false);
    }
  };

  const courierProfile = user?.courier_profile || {};

  return (
    <View style={styles.container}>
      {/* Header Bar */}
      <View style={styles.headerBar}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Icon name="chevron-left" size={14} color="#0052cc" />
          <Text style={styles.backBtnText}>Retour</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mon Profil</Text>
        <TouchableOpacity style={styles.logoutHeaderBtn} onPress={onLogout}>
          <Text style={styles.logoutHeaderBtnText}>Déconnexion</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* User Card Header */}
        <View style={styles.userCard}>
          <TouchableOpacity onPress={handlePickAvatarSource} style={styles.avatarContainer}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>
                  {user?.name ? user.name.substring(0, 2).toUpperCase() : 'AG'}
                </Text>
              </View>
            )}
            <View style={styles.avatarBadge}>
              <Icon name="camera" size={12} color="#ffffff" />
            </View>
          </TouchableOpacity>

          <Text style={styles.userName}>{user?.name}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>

          <View style={styles.badgeRow}>
            <View style={styles.roleBadge}>
              <Icon name={user?.role === 'courier' ? 'motorcycle' : 'user'} size={11} color="#0052cc" />
              <Text style={styles.roleBadgeText}>
                {user?.role === 'courier' ? 'Livreur partenaire' : 'Client particulier'}
              </Text>
            </View>
            {user?.role === 'courier' && (
              <View
                style={[
                  styles.statusBadge,
                  courierProfile.status === 'approved'
                    ? styles.statusApproved
                    : styles.statusPending,
                ]}
              >
                <Icon
                  name={courierProfile.status === 'approved' ? 'check-circle' : 'hourglass-half'}
                  size={11}
                  color={courierProfile.status === 'approved' ? '#15803d' : '#b45309'}
                />
                <Text style={[styles.statusBadgeText, courierProfile.status !== 'approved' && { color: '#b45309' }]}>
                  {courierProfile.status === 'approved' ? 'KYC validé' : 'En attente KYC'}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Tab Navigation */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'profile' && styles.tabButtonActive]}
            onPress={() => setActiveTab('profile')}
          >
            <Icon name="user-edit" size={13} color={activeTab === 'profile' ? '#0052cc' : '#64748b'} />
            <Text style={[styles.tabText, activeTab === 'profile' && styles.tabTextActive]}>
              Informations
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === 'password' && styles.tabButtonActive]}
            onPress={() => setActiveTab('password')}
          >
            <Icon name="lock" size={13} color={activeTab === 'password' ? '#0052cc' : '#64748b'} />
            <Text style={[styles.tabText, activeTab === 'password' && styles.tabTextActive]}>
              Mot de passe
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab Content: Profile Edit */}
        {activeTab === 'profile' && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Modifier mes coordonnées</Text>

            <Text style={styles.inputLabel}>Nom complet</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Ex: Koffi Mensah"
              placeholderTextColor="#94a3b8"
            />

            <Text style={styles.inputLabel}>Numéro de Téléphone (Togo)</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="+22890000000"
              placeholderTextColor="#94a3b8"
            />

            <Text style={styles.inputLabel}>Adresse E-mail (Non modifiable)</Text>
            <TextInput
              style={[styles.input, styles.inputDisabled]}
              value={user?.email}
              editable={false}
            />

            {user?.role === 'courier' && (
              <>
                <Text style={styles.subSectionHeader}>Informations du Véhicule</Text>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Engin de livraison :</Text>
                  <Text style={styles.infoValue}>{courierProfile.vehicle_type || 'Moto'}</Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Plaque d'immatriculation :</Text>
                  <Text style={styles.infoValue}>{courierProfile.vehicle_plate || 'Non renseignée'}</Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Type de pièce d'identité :</Text>
                  <Text style={styles.infoValue}>{courierProfile.id_card_type || 'CNI'}</Text>
                </View>
              </>
            )}

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleSaveProfile}
              disabled={loadingProfile}
            >
              {loadingProfile ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>Enregistrer les modifications</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Tab Content: Change Password */}
        {activeTab === 'password' && (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Changer mon mot de passe</Text>
            <Text style={styles.sectionSubtitle}>
              Pour sécuriser votre compte, choisissez un mot de passe fort d'au moins 6 caractères.
            </Text>

            <Text style={styles.inputLabel}>Mot de passe actuel</Text>
            <TextInput
              style={styles.input}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor="#94a3b8"
            />

            <Text style={styles.inputLabel}>Nouveau mot de passe</Text>
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor="#94a3b8"
            />

            <Text style={styles.inputLabel}>Confirmer le nouveau mot de passe</Text>
            <TextInput
              style={styles.input}
              value={newPasswordConfirmation}
              onChangeText={setNewPasswordConfirmation}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor="#94a3b8"
            />

            <TouchableOpacity
              style={styles.accentBtn}
              onPress={handleChangePassword}
              disabled={loadingPassword}
            >
              {loadingPassword ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.accentBtnText}>Mettre à jour le mot de passe</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
      <PhotoShrinker ref={shrinkerRef} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  headerBar: {
    height: 56,
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingRight: 12,
  },
  backBtnText: {
    color: '#0052cc',
    fontSize: 16,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  logoutHeaderBtn: {
    backgroundColor: '#fef2f2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  logoutHeaderBtnText: {
    color: '#dc2626',
    fontSize: 12,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 16,
  },
  userCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 3,
    borderColor: '#0284c7',
  },
  avatarPlaceholder: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#0284c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: 'bold',
  },
  avatarBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#0052cc',
    borderRadius: 14,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  avatarBadgeIcon: {
    fontSize: 13,
  },
  userName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 2,
  },
  userEmail: {
    fontSize: 14,
    color: '#64748b',
    marginBottom: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#e8f0fe',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  roleBadgeText: {
    color: '#0052cc',
    fontWeight: '600',
    fontSize: 12,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusApproved: {
    backgroundColor: '#dcfce7',
  },
  statusPending: {
    backgroundColor: '#fef3c7',
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803d',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabButtonActive: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
  },
  tabTextActive: {
    color: '#0052cc',
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0f172a',
  },
  inputDisabled: {
    backgroundColor: '#f1f5f9',
    color: '#94a3b8',
  },
  subSectionHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 18,
    marginBottom: 8,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  infoLabel: {
    fontSize: 13,
    color: '#64748b',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
  },
  primaryBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  accentBtn: {
    backgroundColor: '#0052cc',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  accentBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
