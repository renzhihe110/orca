import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export function createLocalBuildVersion(baseVersion, timestamp, commit) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(baseVersion)) {
    throw new Error(`Package version is not valid semver: ${baseVersion}`)
  }
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    throw new Error('Local build timestamp is invalid.')
  }
  const sanitizedCommit = commit.replace(/[^0-9A-Za-z-]/g, '').slice(0, 12)
  if (!sanitizedCommit) {
    throw new Error('Git commit identity is empty.')
  }
  const suffix = `local.${timestamp}.${sanitizedCommit}`
  return baseVersion.includes('-') ? `${baseVersion}.${suffix}` : `${baseVersion}-${suffix}`
}

export function getLocalBuildIdentity({ githubZip = false } = {}) {
  const packageJson = JSON.parse(readFileSync(resolve('package.json'), 'utf8'))
  const commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
    encoding: 'utf8'
  }).trim()
  const localVersion = createLocalBuildVersion(packageJson.version, Date.now(), commit)
  return { commit, version: githubZip ? packageJson.version : localVersion }
}

function readSigningIdentity() {
  const configured = spawnSync('git', ['config', '--local', '--get', 'orca.macSigningIdentity'], {
    encoding: 'utf8'
  })
  const identity = configured.stdout?.trim().toUpperCase()
  // Pin a certificate fingerprint so automatic identity selection can't change across builds.
  if (!identity || !/^[A-F0-9]{40}$/.test(identity)) {
    throw new Error(
      'Set git config --local orca.macSigningIdentity to a code signing certificate SHA-1 fingerprint.'
    )
  }
  const available = execFileSync('security', ['find-identity', '-v', '-p', 'codesigning'], {
    encoding: 'utf8'
  })
  const fingerprints = available.split('\n').map((line) => line.trim().split(/\s+/)[1])
  if (!fingerprints.includes(identity)) {
    throw new Error(
      'The configured Orca signing certificate and private key must be available in the macOS keychain.'
    )
  }
  return identity
}

function buildMac(githubZip) {
  if (process.platform !== 'darwin') {
    throw new Error('Local Orca signing requires macOS.')
  }
  const signingIdentity = readSigningIdentity()
  const { commit, version } = getLocalBuildIdentity({ githubZip })
  const env = {
    ...process.env,
    CSC_NAME: signingIdentity,
    ORCA_COMPUTER_MACOS_SIGN_IDENTITY: signingIdentity,
    ORCA_BUILD_COMMIT: commit,
    ORCA_LOCAL_BUILD_VERSION: version,
    ORCA_BACKGROUND_LAUNCH: '1'
  }
  console.log(`[build:mac] signed build version ${version}`)
  for (const script of ['build:desktop', 'build:native', 'ensure:electron-runtime']) {
    execFileSync('pnpm', ['run', script], { env, stdio: 'inherit' })
  }
  const targets = githubZip
    ? ['zip', '--arm64', '--config.mac.artifactName=Orca-${version}-macOS-${arch}.${ext}']
    : process.argv.slice(2)
  execFileSync(
    'pnpm',
    buildMacLocalElectronBuilderArgs({
      env,
      extraArgs: [...targets, '--publish', 'never'],
      config: 'config/electron-builder-local-mac.config.cjs'
    }),
    { env, stdio: 'inherit' }
  )
}

export function buildMacLocalElectronBuilderArgs({
  env = process.env,
  hostArch = process.arch,
  config = 'config/electron-builder.config.cjs',
  extraArgs = []
} = {}) {
  const args = ['exec', 'electron-builder', '--config', config, '--mac']
  const hasExplicitArch = extraArgs.some(
    (arg) => arg === '--x64' || arg === '--arm64' || arg === '--universal'
  )
  const configuredBunAot = env.ORCA_BUNDLED_BUN_AOT_RUNTIME?.trim()
  // Restrict to host arch unless the configured path explicitly provides both macOS slices.
  // Explicit target names (`dmg zip`) prevent electron-builder from expanding `mac.target` back to both arches.
  if (!hasExplicitArch && configuredBunAot && !configuredBunAot.includes('${arch}')) {
    const resolved = resolve(configuredBunAot)
    const hasBothMacSlices =
      existsSync(resolved) &&
      lstatSync(resolved).isDirectory() &&
      existsSync(join(resolved, 'orca-runtime-darwin-x64')) &&
      existsSync(join(resolved, 'orca-runtime-darwin-arm64'))
    if (!hasBothMacSlices && (hostArch === 'x64' || hostArch === 'arm64')) {
      args.push('dmg', 'zip', `--${hostArch}`)
    }
  }
  args.push(...extraArgs)
  return args
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  buildMac(process.argv[2] === '--github')
}
