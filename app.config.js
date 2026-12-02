// Build variant switch. Without APP_VARIANT (or with any value other than "preview") the config is app.json, untouched: production
// resolves byte-identical (checked: npx expo config --json, see docs/ambiente-y-ota.md). APP_VARIANT=preview installs ALONGSIDE the
// team App: its own Android package and iOS bundle id (suffix .preview), its own name, and it disables OTA updates, so no server
// response can replace the JavaScript (and with it the read-only guard). extra.appVariant marks the build for src/services/previewGuard.js.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'preview') return config;
  const { googleServicesFile, ...android } = config.android;
  return {
    ...config,
    name: config.name + ' Preview',
    android: { ...android, package: config.android.package + '.preview' },
    ios: { ...config.ios, bundleIdentifier: config.ios.bundleIdentifier + '.preview' },
    updates: { ...config.updates, enabled: false },
    extra: { ...config.extra, appVariant: 'preview' },
  };
};
