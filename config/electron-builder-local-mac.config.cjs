const config = require('./electron-builder.config.cjs')

module.exports = {
  ...config,
  // Reuse the bundle identifier of installed local builds.
  appId: 'local.orca.custom'
}
