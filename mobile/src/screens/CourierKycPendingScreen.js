import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import Icon from '../components/Icon';

export default function CourierKycPendingScreen({ user, onRefresh, onLogout }) {
  const profile = user?.courier_profile || {};
  const status = profile.status || 'pending';

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.logoBadge}>
          <Image
            source={require('../../assets/logo.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>

        <Text style={styles.title}>
          {status === 'rejected' ? 'Dossier Rejeté' : 'Vérification KYC En Cours'}
        </Text>

        <Text style={styles.description}>
          {status === 'rejected'
            ? `Votre demande d'approbation a été refusée par l'administration.`
            : `Merci ${user.name} ! Vos pièces d'identité (${profile.id_card_type}) et la photo de votre engin (${profile.vehicle_type}) ont bien été transmises.`}
        </Text>

        {status === 'rejected' && profile.rejection_reason && (
          <View style={styles.reasonCard}>
            <Text style={styles.reasonTitle}>Motif du Refus :</Text>
            <Text style={styles.reasonText}>{profile.rejection_reason}</Text>
          </View>
        )}

        {status === 'pending' && (
          <View style={styles.infoBox}>
            <Icon name="shield-alt" size={16} color="#0052cc" style={{ marginTop: 1 }} />
            <Text style={styles.infoText}>
              Pour des raisons de sécurité, un administrateur examine manuellement vos documents avant de débloquer votre accès livreur.
            </Text>
          </View>
        )}

        <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
          <Icon name="sync-alt" size={13} color="#ffffff" />
          <Text style={styles.refreshBtnText}>Actualiser le statut</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
          <Text style={styles.logoutBtnText}>Se Déconnecter</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    padding: 24,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  logoBadge: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 6,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
    fontWeight: '500',
  },
  infoBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#e8f0fe',
    padding: 14,
    borderRadius: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#c7d8f8',
  },
  infoText: {
    flex: 1,
    color: '#334155',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },
  reasonCard: {
    backgroundColor: '#fef2f2',
    padding: 14,
    borderRadius: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#fecaca',
    width: '100%',
  },
  reasonTitle: {
    color: '#b91c1c',
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  reasonText: {
    color: '#991b1b',
    fontSize: 12,
    fontWeight: '500',
  },
  refreshBtn: {
    backgroundColor: '#0052cc',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  refreshBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  logoutBtn: {
    paddingVertical: 10,
  },
  logoutBtnText: {
    color: '#ef4444',
    fontSize: 13,
    fontWeight: 'bold',
  },
});
