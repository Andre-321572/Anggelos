// Illustrations vectorielles du parcours d'accueil et du choix de compte.
// Ce sont des chaînes SVG affichées avec <SvgXml> (react-native-svg) : nettes à toutes
// les tailles d'écran, et on peut les ouvrir telles quelles dans un navigateur pour les retoucher.

const C = {
  blue: '#0052cc',
  blueDark: '#003399',
  blueSoft: '#e8f0fe',
  blueLine: '#c7d7f5',
  green: '#10b981',
  greenDark: '#059669',
  greenSoft: '#d1fae5',
  red: '#ef4444',
  amber: '#f59e0b',
  amberDark: '#d97706',
  amberLight: '#fbbf24',
  amberTape: '#fde68a',
  ink: '#0f172a',
  slate: '#1e293b',
  muted: '#64748b',
  soft: '#94a3b8',
  line: '#cbd5e1',
  faint: '#e2e8f0',
  white: '#ffffff',
  skin: '#8d5524',
};

const svg = (body, defs = '', viewBox = '0 0 320 260') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><defs>${defs}</defs>${body}</svg>`;

// Grand disque dégradé en fond de chaque scène
const backdrop = (id) => ({
  defs: `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.blueSoft}"/><stop offset="1" stop-color="#f7faff"/></linearGradient>`,
  body: `<circle cx="160" cy="132" r="120" fill="url(#${id})"/>`,
});

// Carte blanche flottante avec ombre douce
const card = (x, y, w, h, r = 14) => `
<rect x="${x}" y="${y + 6}" width="${w}" height="${h}" rx="${r}" fill="${C.ink}" opacity="0.04"/>
<rect x="${x}" y="${y + 3}" width="${w}" height="${h}" rx="${r}" fill="${C.ink}" opacity="0.05"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${C.white}"/>`;

// Repère de carte, pointe en (x, y)
const pin = (x, y, color, s = 1) => `
<g transform="translate(${x} ${y}) scale(${s})">
<ellipse cx="0" cy="1" rx="7" ry="2.5" fill="${C.ink}" opacity="0.15"/>
<path d="M0 0 C-3 -7 -13 -13 -13 -24 A13 13 0 1 1 13 -24 C13 -13 3 -7 0 0 Z" fill="${color}"/>
<circle cx="0" cy="-24" r="5" fill="${C.white}"/>
</g>`;

// Colis en perspective : (cx, top) = sommet du dessus, w = demi-largeur, h = hauteur des faces
const parcel = (cx, top, w, h) => {
  const q = w / 2;
  const A = [cx, top];
  const B = [cx + w, top + q];
  const M = [cx, top + 2 * q];
  const D = [cx - w, top + q];
  const p = (pts) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];

  // Ruban adhésif : sur le dessus, puis il descend sur la face droite
  const off = [0.12 * w, -0.12 * q];
  const t1 = [cx - w / 2, top + q / 2];
  const t2 = [cx + w / 2, top + 1.5 * q];
  const down = [0, h];

  // Étiquette d'expédition sur la face gauche
  const u = [w, q];
  const l0 = add(add(D, u, 0.18), down, 0.34);
  const l1 = add(l0, u, 0.46);
  const l2 = add(l1, down, 0.26);
  const l3 = add(l0, down, 0.26);
  const r0 = add(add(l0, u, 0.08), down, 0.08);
  const r1 = add(r0, u, 0.3);

  return `
<polygon points="${p([A, B, M, D])}" fill="${C.amberLight}"/>
<polygon points="${p([D, M, add(M, down), add(D, down)])}" fill="${C.amber}"/>
<polygon points="${p([M, B, add(B, down), add(M, down)])}" fill="${C.amberDark}"/>
<polygon points="${p([add(t1, off, -1), add(t1, off), add(t2, off), add(t2, off, -1)])}" fill="${C.amberTape}"/>
<polygon points="${p([add(t2, off, -1), add(t2, off), add(add(t2, off), down), add(add(t2, off, -1), down)])}" fill="${C.amberLight}"/>
<polygon points="${p([l0, l1, l2, l3])}" fill="${C.white}" opacity="0.92"/>
<polygon points="${p([r0, r1, add(r1, down, 0.035), add(r0, down, 0.035)])}" fill="${C.soft}"/>
<polygon points="${p([add(r0, down, 0.1), add(r1, down, 0.1), add(add(r1, down, 0.1), down, 0.035), add(add(r0, down, 0.1), down, 0.035)])}" fill="${C.line}"/>`;
};

// Livreur sur son scooter, roue arrière en (x, y), tourné vers la droite
const scooter = (x, y, s = 1, { speed = true } = {}) => `
<g transform="translate(${x} ${y}) scale(${s})">
${speed ? `<path d="M-50 -44 H-38 M-60 -30 H-38 M-48 -16 H-36" stroke="${C.soft}" stroke-width="3.5" stroke-linecap="round"/>` : ''}
<ellipse cx="28" cy="12" rx="46" ry="4" fill="${C.ink}" opacity="0.1"/>
<circle cx="0" cy="0" r="11" fill="${C.ink}"/><circle cx="0" cy="0" r="4.5" fill="${C.line}"/>
<circle cx="58" cy="0" r="11" fill="${C.ink}"/><circle cx="58" cy="0" r="4.5" fill="${C.line}"/>
<path d="M-14 -6 C-16 -22 -6 -30 8 -30 L26 -30 C30 -30 31 -26 30 -22 L28 -12 L44 -12 L46 -6 Z" fill="${C.blue}"/>
<path d="M40 -8 L50 -46 L57 -46 L52 -6 Z" fill="${C.blueDark}"/>
<path d="M46 -4 A13 13 0 0 1 70 -4" fill="none" stroke="${C.blue}" stroke-width="5" stroke-linecap="round"/>
<circle cx="57" cy="-38" r="3.5" fill="${C.amberTape}"/>
<rect x="-24" y="-60" width="28" height="27" rx="4" fill="${C.amber}"/>
<rect x="-24" y="-60" width="28" height="8" rx="4" fill="${C.amberDark}"/>
<rect x="-13.5" y="-60" width="7" height="27" fill="${C.amberTape}" opacity="0.85"/>
<rect x="-27" y="-33" width="34" height="3.5" rx="1.75" fill="${C.ink}"/>
<path d="M-20 -30 L-12 -22" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>
<path d="M18 -34 L38 -31 L43 -14" fill="none" stroke="${C.slate}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="2" y="-37" width="26" height="7" rx="3.5" fill="${C.ink}"/>
<path d="M9 -35 C7 -50 13 -62 23 -64 L32 -62 C36 -54 34 -44 31 -35 Z" fill="${C.green}"/>
<path d="M28 -57 L50 -47" stroke="${C.greenDark}" stroke-width="6.5" stroke-linecap="round"/>
<path d="M46 -47 L61 -49" stroke="${C.ink}" stroke-width="3.5" stroke-linecap="round"/>
<circle cx="30" cy="-73" r="9" fill="${C.skin}"/>
<path d="M19.5 -74 A10.5 10.5 0 0 1 40.5 -74 L40.5 -72 L19.5 -72 Z" fill="${C.ink}"/>
<rect x="32" y="-77" width="10" height="4.5" rx="2.2" fill="#93c5fd"/>
</g>`;

// Petit scooter pour les marqueurs de carte, centré en (x, y)
const miniScooter = (x, y, color) => `
<circle cx="${x - 5}" cy="${y + 4}" r="2.8" fill="${color}"/>
<circle cx="${x + 6}" cy="${y + 4}" r="2.8" fill="${color}"/>
<path d="M${x - 8.5} ${y + 2} Q${x - 8.5} ${y - 4} ${x - 3} ${y - 4} L${x + 1} ${y - 4} L${x + 3.5} ${y + 2} Z" fill="${color}"/>
<path d="M${x + 3} ${y + 1} L${x + 6} ${y - 7} M${x + 4} ${y - 7} H${x + 8.5}" stroke="${color}" stroke-width="1.8" stroke-linecap="round" fill="none"/>`;

// Petit camion de déménagement pour les marqueurs et les puces, centré en (x, y).
// bg : couleur du fond, pour détacher la vitre et les roues de la silhouette.
const miniTruck = (x, y, color, { s = 1, bg = C.white } = {}) => `
<g transform="translate(${x} ${y}) scale(${s})">
<rect x="-9.5" y="-6.5" width="12" height="9.5" rx="1.5" fill="${color}"/>
<path d="M3.5 3 V-3 H6.8 L9.8 0.2 V3 Z" fill="${color}"/>
<path d="M4.8 -1.8 H6.3 L8.2 0.2 H4.8 Z" fill="${bg}"/>
<circle cx="-5" cy="4.2" r="2.7" fill="${color}" stroke="${bg}" stroke-width="1.1"/>
<circle cx="6" cy="4.2" r="2.7" fill="${color}" stroke="${bg}" stroke-width="1.1"/>
</g>`;

// Camion de déménagement en couleur (caisse bleue, cabine foncée), centré en (x, y)
const truck = (x, y, s = 1) => `
<g transform="translate(${x} ${y}) scale(${s})">
<ellipse cx="0" cy="9.5" rx="15" ry="1.8" fill="${C.ink}" opacity="0.12"/>
<rect x="-14" y="-10" width="19" height="15" rx="2" fill="${C.blue}"/>
<rect x="-12" y="-5" width="15" height="2.4" rx="1.2" fill="${C.white}" opacity="0.55"/>
<rect x="-12" y="-1" width="9" height="2.4" rx="1.2" fill="${C.white}" opacity="0.35"/>
<path d="M5 5 V-5 H10 L14.5 0 V5 Z" fill="${C.blueDark}"/>
<path d="M6.6 -3.4 H9.4 L12.4 -0.2 H6.6 Z" fill="${C.blueSoft}"/>
<circle cx="-8" cy="6" r="3.6" fill="${C.ink}"/><circle cx="-8" cy="6" r="1.4" fill="${C.line}"/>
<circle cx="9" cy="6" r="3.6" fill="${C.ink}"/><circle cx="9" cy="6" r="1.4" fill="${C.line}"/>
</g>`;

// Pastille blanche ronde posée sur l'orbite (écran d'accueil)
const badge = (x, y, inner) => `
<circle cx="${x}" cy="${y + 4}" r="21" fill="${C.ink}" opacity="0.07"/>
<circle cx="${x}" cy="${y}" r="21" fill="${C.white}"/>
${inner}`;

// Immeuble avec fenêtres, pour la ligne d'horizon
const building = (x, y, w, h, fill) => {
  let windows = '';
  for (let wy = y + 10; wy < y + h - 14; wy += 15) {
    windows += `<rect x="${x + 7}" y="${wy}" width="6" height="8" rx="1.5" fill="${C.white}" opacity="0.85"/>`;
    windows += `<rect x="${x + w - 13}" y="${wy}" width="6" height="8" rx="1.5" fill="${C.white}" opacity="0.85"/>`;
  }
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${fill}"/>${windows}`;
};

const label = (x, y, text, { size = 9, weight = 700, color = C.ink, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-family="sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${text}</text>`;

// ─── 1. Bienvenue : le colis au centre, entouré de ce que promet l'application ───
const welcome = (() => {
  const bg = backdrop('bg1');
  const body = `
${bg.body}
<circle cx="34" cy="108" r="3" fill="${C.blueLine}"/>
<circle cx="292" cy="122" r="4" fill="${C.greenSoft}"/>
<circle cx="118" cy="26" r="3" fill="${C.amberTape}"/>
<circle cx="216" cy="22" r="2.5" fill="${C.blueLine}"/>
${building(50, 118, 32, 78, '#dbe6fb')}
${building(86, 92, 30, 104, '#cfdcf8')}
${building(204, 100, 30, 96, '#cfdcf8')}
${building(238, 126, 32, 70, '#dbe6fb')}
<rect x="34" y="194" width="252" height="5" rx="2.5" fill="${C.blueLine}"/>
<circle cx="160" cy="140" r="98" fill="none" stroke="#b9cdf3" stroke-width="2" stroke-dasharray="3 7" stroke-linecap="round"/>
<ellipse cx="160" cy="198" rx="62" ry="9" fill="${C.ink}" opacity="0.08"/>
${parcel(160, 88, 52, 56)}
${badge(80, 84, pin(80, 96, C.blue, 0.6))}
${badge(240, 84, `
<rect x="237" y="69" width="6" height="4" rx="1" fill="${C.amber}"/>
<circle cx="240" cy="86" r="10" fill="none" stroke="${C.amber}" stroke-width="3"/>
<path d="M240 86 V80 M240 86 L244 89" stroke="${C.amber}" stroke-width="2.5" stroke-linecap="round"/>`)}
${badge(249, 181, `
<path d="M249 169 L259 173 L259 180 C259 187 254 191.5 249 194 C244 191.5 239 187 239 180 L239 173 Z" fill="${C.blue}"/>
<path d="M244.5 181.5 L248 185 L254 178" stroke="${C.white}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`)}
${badge(71, 181, truck(71, 180, 0.95))}`;
  return svg(body, bg.defs);
})();

// ─── 2. Commander : le téléphone avec le formulaire de demande ───
const order = (() => {
  const bg = backdrop('bg2');
  const defs = `${bg.defs}<clipPath id="map2"><rect x="116" y="56" width="88" height="72" rx="10"/></clipPath>`;
  const body = `
${bg.body}
<circle cx="40" cy="160" r="3" fill="${C.blueLine}"/>
<circle cx="294" cy="106" r="4" fill="${C.amberTape}"/>
<circle cx="276" cy="210" r="3" fill="${C.greenSoft}"/>
<rect x="108" y="20" width="112" height="232" rx="22" fill="${C.ink}" opacity="0.08"/>
<rect x="104" y="14" width="112" height="232" rx="22" fill="${C.ink}"/>
<rect x="110" y="20" width="100" height="220" rx="17" fill="${C.white}"/>
<circle cx="160" cy="28" r="2.2" fill="#334155"/>
<rect x="116" y="33" width="88" height="17" rx="8.5" fill="#f1f5f9"/>
<rect x="118" y="35" width="42" height="13" rx="6.5" fill="${C.blue}"/>
<rect x="134.5" y="38" width="9" height="7.5" rx="1.2" fill="${C.white}"/>
<rect x="138.3" y="38" width="1.4" height="7.5" fill="${C.blue}" opacity="0.55"/>
${miniTruck(181, 41.2, C.muted, { s: 0.55, bg: '#f1f5f9' })}
<g clip-path="url(#map2)">
<rect x="116" y="56" width="88" height="72" fill="${C.blueSoft}"/>
<rect x="120" y="102" width="26" height="22" rx="4" fill="${C.greenSoft}"/>
<path d="M116 96 H204 M152 56 V128" stroke="${C.white}" stroke-width="7"/>
<path d="M116 66 L204 120" stroke="${C.white}" stroke-width="4"/>
<path d="M132 112 C142 112 152 106 152 96 C152 86 172 84 186 80" fill="none" stroke="${C.blue}" stroke-width="3" stroke-linecap="round"/>
</g>
${pin(132, 114, C.green, 0.42)}
${pin(186, 82, C.red, 0.42)}
<rect x="116" y="136" width="88" height="22" rx="7" fill="#f1f5f9"/>
<circle cx="126" cy="147" r="4" fill="${C.green}"/>
<rect x="134" y="142" width="52" height="4" rx="2" fill="${C.soft}"/>
<rect x="134" y="150" width="34" height="3" rx="1.5" fill="${C.line}"/>
<rect x="116" y="162" width="88" height="22" rx="7" fill="#f1f5f9"/>
<circle cx="126" cy="173" r="4" fill="${C.red}"/>
<rect x="134" y="168" width="46" height="4" rx="2" fill="${C.soft}"/>
<rect x="134" y="176" width="38" height="3" rx="1.5" fill="${C.line}"/>
<rect x="116" y="190" width="27" height="17" rx="6" fill="${C.blue}"/>
${miniScooter(129.5, 197.5, C.white).replace(/r="2.8"/g, 'r="2.2"')}
<rect x="146.5" y="190" width="27" height="17" rx="6" fill="#f1f5f9"/>
<rect x="152" y="197" width="16" height="5" rx="2" fill="${C.soft}"/>
<rect x="155" y="194" width="9" height="4" rx="1.5" fill="${C.soft}"/>
<circle cx="155.5" cy="202.5" r="1.8" fill="${C.muted}"/>
<circle cx="164.5" cy="202.5" r="1.8" fill="${C.muted}"/>
<rect x="177" y="190" width="27" height="17" rx="6" fill="#f1f5f9"/>
<rect x="182" y="193" width="17" height="9" rx="2" fill="${C.soft}"/>
<rect x="193" y="195" width="4.5" height="3" rx="0.8" fill="${C.white}"/>
<circle cx="186" cy="203" r="1.8" fill="${C.muted}"/>
<circle cx="196" cy="203" r="1.8" fill="${C.muted}"/>
<rect x="116" y="214" width="88" height="18" rx="9" fill="${C.blue}"/>
${label(160, 226.5, 'Commander', { size: 8.5, weight: 700, color: C.white, anchor: 'middle' })}
${card(30, 62, 84, 46, 12)}
<circle cx="47" cy="85" r="10" fill="${C.greenSoft}"/>
<circle cx="47" cy="85" r="4" fill="${C.green}"/>
${label(62, 82, 'Départ', { size: 9 })}
<rect x="62" y="88" width="40" height="4" rx="2" fill="${C.line}"/>
${card(204, 44, 98, 42, 12)}
<circle cx="223" cy="65" r="12" fill="${C.blueSoft}"/>
${miniTruck(223, 65, C.blue, { s: 0.85, bg: C.blueSoft })}
${label(240, 62, 'Déménagement', { size: 8, weight: 800 })}
${label(240, 74, 'Camion et équipe', { size: 7, weight: 500, color: C.muted })}
${card(206, 120, 94, 52, 12)}
${label(218, 140, 'Prix de la course', { size: 7.5, weight: 600, color: C.muted })}
${label(218, 159, '1 500 F', { size: 15, weight: 800, color: C.blue })}`;
  return svg(body, defs);
})();

// ─── 3. Prise en charge : les livreurs proches reçoivent la course, l'un accepte ───
const pickup = (() => {
  const bg = backdrop('bg3');
  const defs = `${bg.defs}<clipPath id="map3"><rect x="28" y="18" width="264" height="196" rx="26"/></clipPath>`;
  const marker = (x, y, vehicle = 'scooter') => `
<circle cx="${x}" cy="${y}" r="13" fill="${C.white}" stroke="${C.line}" stroke-width="2.5"/>
${vehicle === 'truck' ? miniTruck(x, y - 0.5, C.soft, { s: 0.78 }) : miniScooter(x, y, C.soft)}`;
  const body = `
${bg.body}
<rect x="28" y="24" width="264" height="196" rx="26" fill="${C.ink}" opacity="0.06"/>
<rect x="28" y="18" width="264" height="196" rx="26" fill="#eef3fb"/>
<g clip-path="url(#map3)">
<rect x="236" y="92" width="60" height="64" rx="12" fill="${C.greenSoft}"/>
<rect x="104" y="92" width="48" height="26" rx="6" fill="#e1e9f8"/>
<rect x="34" y="176" width="56" height="40" rx="8" fill="#e1e9f8"/>
<path d="M28 84 H292 M28 166 H292 M96 18 V214 M226 18 V214" stroke="${C.white}" stroke-width="12"/>
<path d="M160 84 V166 M96 126 H226" stroke="${C.white}" stroke-width="6"/>
</g>
<circle cx="160" cy="124" r="62" fill="${C.green}" opacity="0.07"/>
<circle cx="160" cy="124" r="62" fill="none" stroke="${C.green}" stroke-opacity="0.4" stroke-width="1.5" stroke-dasharray="4 6"/>
<circle cx="160" cy="124" r="36" fill="${C.green}" opacity="0.12"/>
<path d="M96 84 H150 Q160 84 160 94 V100" fill="none" stroke="${C.blue}" stroke-width="3.5" stroke-dasharray="0.1 7" stroke-linecap="round"/>
${pin(160, 128, C.green, 0.95)}
${marker(226, 46)}
${marker(266, 166, 'truck')}
${marker(56, 166)}
<circle cx="96" cy="84" r="25" fill="${C.blue}" opacity="0.14"/>
<circle cx="96" cy="84" r="16" fill="${C.blue}" stroke="${C.white}" stroke-width="3"/>
${miniScooter(96, 84, C.white)}
${card(46, 196, 228, 52, 16)}
<circle cx="72" cy="222" r="14" fill="${C.blueSoft}"/>
${miniScooter(72, 222, C.blue)}
${label(94, 218, 'Course acceptée', { size: 10.5, weight: 800 })}
${label(94, 233, 'Votre livreur arrive · 4 min', { size: 8.5, weight: 500, color: C.muted })}
<rect x="230" y="211" width="32" height="22" rx="11" fill="${C.greenSoft}"/>
<path d="M239 222 L244 227 L253 217" stroke="${C.greenDark}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  return svg(body, defs);
})();

// ─── 4. Livraison : le livreur arrive à destination, colis remis, paiement à la livraison ───
const delivered = (() => {
  const bg = backdrop('bg4');
  const body = `
${bg.body}
<rect x="200" y="32" width="6" height="6" rx="1" fill="${C.amber}" transform="rotate(20 203 35)"/>
<circle cx="284" cy="42" r="3.5" fill="${C.blue}"/>
<rect x="276" y="74" width="5" height="5" rx="1" fill="${C.green}" transform="rotate(-15 278 76)"/>
<circle cx="196" cy="74" r="2.5" fill="${C.amber}"/>
<rect x="20" y="200" width="280" height="28" rx="14" fill="${C.faint}"/>
<path d="M40 214 H280" stroke="${C.white}" stroke-width="3" stroke-dasharray="12 10" stroke-linecap="round"/>
<rect x="258" y="96" width="12" height="26" fill="${C.blueDark}"/>
<rect x="198" y="130" width="80" height="70" fill="${C.white}" stroke="#dbe3f1" stroke-width="2"/>
<polygon points="188,134 238,92 288,134" fill="${C.blue}"/>
<rect x="227" y="158" width="22" height="42" rx="4" fill="${C.amber}"/>
<circle cx="244" cy="180" r="1.6" fill="${C.white}"/>
<rect x="207" y="146" width="14" height="14" rx="3" fill="${C.blueSoft}" stroke="${C.blueLine}"/>
<rect x="255" y="146" width="14" height="14" rx="3" fill="${C.blueSoft}" stroke="${C.blueLine}"/>
${parcel(211, 177, 12, 12)}
<circle cx="238" cy="56" r="30" fill="${C.green}" opacity="0.14"/>
<circle cx="238" cy="56" r="21" fill="${C.green}"/>
<path d="M228 56 L235 63 L249 49" stroke="${C.white}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
${scooter(74, 214, 0.95)}
${card(22, 34, 150, 52, 14)}
<circle cx="47" cy="60" r="14" fill="${C.greenSoft}"/>
<rect x="38" y="54" width="18" height="12" rx="2" fill="${C.green}"/>
<circle cx="47" cy="60" r="3" fill="${C.greenSoft}"/>
${label(69, 56, 'Paiement à la livraison', { size: 9.5, weight: 800 })}
${label(69, 70, 'En espèces, au livreur', { size: 8, weight: 500, color: C.muted })}`;
  return svg(body, bg.defs);
})();

export const ONBOARDING_ILLUSTRATIONS = { welcome, order, pickup, delivered };

// ─── Choix du type de compte ───
export const ROLE_ILLUSTRATIONS = {
  client: svg(`${parcel(30, 14, 20, 18)}${pin(50, 26, C.blue, 0.46)}`, '', '0 0 64 64'),
  courier: svg(`${scooter(19, 52, 0.46, { speed: false })}
<circle cx="52" cy="14" r="11" fill="${C.white}"/>
${miniTruck(52, 14, C.blue, { s: 0.78 })}`, '', '0 0 64 64'),
};
