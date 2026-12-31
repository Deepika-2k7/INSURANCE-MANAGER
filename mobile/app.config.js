const staticConfig = require('./app.json').expo;
const fs = require('node:fs');
const path = require('node:path');

module.exports = () => {
  const configuredGoogleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  const localGoogleServicesFile = './google-services.json';
  const googleServicesFile = configuredGoogleServicesFile || (
    fs.existsSync(path.join(__dirname, localGoogleServicesFile)) ? localGoogleServicesFile : undefined
  );
  return {
    ...staticConfig,
    android: {
      ...staticConfig.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
  };
};
