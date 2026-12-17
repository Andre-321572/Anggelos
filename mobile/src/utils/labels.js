// Libellés affichés dans l'application (les valeurs techniques restent celles de l'API)

export const VEHICLES = [
  { value: 'Motorcycle', label: 'Moto', emoji: '🏍️', hint: 'Petits colis, documents, repas' },
  { value: 'Car', label: 'Voiture', emoji: '🚗', hint: 'Colis moyens ou fragiles' },
  { value: 'Van', label: 'Van', emoji: '🚐', hint: 'Gros volumes, cartons' },
];

export const vehicleLabel = (value) => {
  const vehicle = VEHICLES.find((v) => v.value === value);
  return vehicle ? `${vehicle.emoji} ${vehicle.label}` : value || '';
};

export const DELIVERY_STATUS = {
  pending: { label: 'Recherche d\'un livreur', color: '#f59e0b' },
  accepted: { label: 'Livreur en route', color: '#38bdf8' },
  picked_up: { label: 'Colis récupéré', color: '#38bdf8' },
  in_transit: { label: 'En livraison', color: '#38bdf8' },
  delivered: { label: 'Livré', color: '#10b981' },
  cancelled: { label: 'Annulé', color: '#f43f5e' },
};

export const statusLabel = (status) => DELIVERY_STATUS[status]?.label || status;
export const statusColor = (status) => DELIVERY_STATUS[status]?.color || '#94a3b8';

export const PAYMENT_METHODS = {
  cash: 'Espèces',
  mixx: 'Mixx by Yas',
  moov: 'Moov Money (Flooz)',
};

export const PAYMENT_STATUS = {
  unpaid: 'À payer à l\'arrivée',
  pending: 'Paiement en attente de validation',
  paid: 'Payé',
};

// Format "2 500 FCFA" (sans dépendre du support Intl du moteur JavaScript)
export const formatFcfa = (amount) =>
  `${String(Math.round(Number(amount) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
