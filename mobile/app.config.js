// Complète app.json : le fichier Firebase (google-services.json) n'est ajouté
// que s'il est présent, pour que l'APK se construise aussi sans lui.
// Sans ce fichier, l'application fonctionne mais ne reçoit pas les alertes.
const fs = require('fs');
const path = require('path');

const GOOGLE_SERVICES_FILE = './google-services.json';

module.exports = ({ config }) => {
  if (fs.existsSync(path.join(__dirname, GOOGLE_SERVICES_FILE))) {
    config.android = { ...config.android, googleServicesFile: GOOGLE_SERVICES_FILE };
  }
  return config;
};
