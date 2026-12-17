// Copie dans public/ les polices, icônes et la carte servies par le site,
// pour ne dépendre d'aucun CDN externe. À relancer après une mise à jour
// de ces paquets : `npm run vendor:copy`.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const modules = 'node_modules';

function copyDir(from, to, filter = () => true) {
    rmSync(to, { recursive: true, force: true });
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from).filter(filter)) {
        cpSync(`${from}/${name}`, `${to}/${name}`, { recursive: true });
    }
}

// Font Awesome : CSS + polices woff2 (tous les navigateurs actuels les lisent).
copyDir(`${modules}/@fortawesome/fontawesome-free/css`, 'public/vendor/fontawesome/css', (f) => f === 'all.min.css');
copyDir(`${modules}/@fortawesome/fontawesome-free/webfonts`, 'public/vendor/fontawesome/webfonts', (f) => f.endsWith('.woff2'));

// Leaflet (carte du tableau de bord admin).
copyDir(`${modules}/leaflet/dist`, 'public/vendor/leaflet', (f) => ['leaflet.css', 'leaflet.js', 'images'].includes(f));

// Police Inter (variable, alphabet latin : couvre les accents français).
mkdirSync('public/fonts', { recursive: true });
cpSync(
    `${modules}/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2`,
    'public/fonts/inter-latin-wght-normal.woff2',
);

console.log('Fichiers copiés dans public/vendor et public/fonts.');
