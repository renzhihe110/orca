const config = require('./electron-builder.config.cjs')
const identity = process.env.CSC_NAME

if (!identity || !/^[A-F0-9]{40}$/.test(identity)) {
  throw new Error(
    'Use pnpm build:mac or pnpm build:mac:github to select the pinned signing certificate.'
  )
}

module.exports = {
  ...config,
  // Local staging may contain system symlinks, old installers and private dev state.
  files: [
    ...(Array.isArray(config.files) ? config.files : [config.files]),
    '!.planning-with-files{,/**/*}',
    '!dist{,/**/*}',
    '!out/dev-instance.json',
    '!update-mac.py'
  ],
  // Reuse the bundle identifier of installed local builds.
  appId: 'local.orca.custom',
  forceCodeSigning: true,
  mac: { ...config.mac, identity }
}
