const config = require('./electron-builder.config.cjs')

const displayName = config.productName
const legacyStorageName = 'Orca Custom'

module.exports = {
  ...config,
  appId: 'local.orca.custom',
  // Keep Electron's Keychain and helper names paired while shipping the Orca executable.
  productName: legacyStorageName,
  mac: {
    ...config.mac,
    executableName: displayName,
    extendInfo: { ...config.mac.extendInfo, CFBundleDisplayName: displayName }
  }
}
