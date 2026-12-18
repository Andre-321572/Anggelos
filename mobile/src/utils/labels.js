// Libellés affichés dans l'application (les valeurs techniques restent celles de l'API)

// Le camion de déménagement est une valeur à part : il n'apparaît pas dans le
// choix des véhicules pour un colis, mais dans le service « Déménagement ».
export const MOVING_VEHICLE = 'Truck';

export const VEHICLES = [
  { value: 'Motorcycle', label: 'Moto', icon: 'motorcycle', hint: 'Petits colis, documents, repas' },
  { value: 'Car', label: 'Voiture', icon: 'car', hint: 'Colis moyens ou fragiles' },
  { value: 'Van', label: 'Van', icon: 'shuttle-van', hint: 'Gros volumes, cartons' },
  { value: MOVING_VEHICLE, label: 'Déménagement', icon: 'truck-moving', hint: 'Meubles, électroménager, cartons' },
];

export const PARCEL_VEHICLES = VEHICLES.filter((v) => v.value !== MOVING_VEHICLE);
export const isMoving = (value) => value === MOVING_VEHICLE;

export const vehicleOf = (value) => VEHICLES.find((v) => v.value === value);
export const vehicleLabel = (value) => vehicleOf(value)?.label || value || '';
export const vehicleIcon = (value) => vehicleOf(value)?.icon || 'motorcycle';

export const DELIVERY_STATUS = {
  pending: { label: 'Recherche d\'un livreur', color: '#b45309', soft: '#fef3c7', icon: 'search' },
  accepted: { label: 'Livreur en route', color: '#0052cc', soft: '#e8f0fe', icon: 'route' },
  picked_up: { label: 'Colis récupéré', color: '#0052cc', soft: '#e8f0fe', icon: 'box' },
  in_transit: { label: 'En livraison', color: '#0052cc', soft: '#e8f0fe', icon: 'shipping-fast' },
  delivered: { label: 'Livré', color: '#059669', soft: '#d1fae5', icon: 'check-circle' },
  cancelled: { label: 'Annulé', color: '#dc2626', soft: '#fee2e2', icon: 'times-circle' },
};

export const statusLabel = (status) => DELIVERY_STATUS[status]?.label || status;
export const statusColor = (status) => DELIVERY_STATUS[status]?.color || '#64748b';
export const statusSoft = (status) => DELIVERY_STATUS[status]?.soft || '#f1f5f9';
export const statusIcon = (status) => DELIVERY_STATUS[status]?.icon || 'circle';

export const PAYMENT_METHODS = {
  cash: 'Espèces',
  mixx: 'Mixx by Yas',
  moov: 'Moov Money (Flooz)',
};

export const PAYMENT_ICONS = {
  cash: 'money-bill-wave',
  mixx: 'mobile-alt',
  moov: 'mobile-alt',
};

export const PAYMENT_STATUS = {
  unpaid: 'À payer à l\'arrivée',
  pending: 'Paiement en attente de validation',
  paid: 'Payé',
};

// Format "2 500 FCFA" (sans dépendre du support Intl du moteur JavaScript)
export const formatFcfa = (amount) =>
  `${String(Math.round(Number(amount) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
