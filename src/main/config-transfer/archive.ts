import { app, dialog } from 'electron'
import { open } from 'node:fs/promises'
import { crc32 } from 'node:zlib'
import { strToU8, unzipSync, zipSync } from 'fflate'
import {
  record,
  type NativeRequest,
  type PackageData,
  type Values
} from '#shared/config-transfer/types'
import { readStaticRasterImageHeader } from '#shared/plugins/images/plugin-image-format'
import { isRasterImagePreviewDimensions } from '#shared/file-preview/raster-image-preview-limits'
import { writePluginFileAtomically } from '../plugins/installation/plugin-atomic-file-write'

const MB = 1024 * 1024
const limits = new Map([
  ['manifest.json', 16384],
  ['settings.json', MB],
  ['keybindings.json', MB],
  ['assets/wallpaper', 32 * MB]
])
const filters = [{ name: 'Orca', extensions: ['orca-config'] }]

function invalid(): never {
  throw new Error('Invalid or incompatible Orca configuration')
}

function document(bytes: Uint8Array): Values {
  if (!bytes?.length) {
    invalid()
  }
  const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  if (!record(parsed) || Object.keys(parsed).length > 1000) {
    invalid()
  }
  return parsed
}

// Read a bounded regular file. Entries are never extracted to paths supplied by the archive.
export async function openPackage(): Promise<PackageData | null> {
  const selection = await dialog.showOpenDialog({ filters, properties: ['openFile'] })
  if (selection.canceled) {
    return null
  }
  const file = await open(selection.filePaths[0], 'r')
  let bytes: Buffer
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size < 22 || stat.size > 35 * MB) {
      invalid()
    }
    bytes = Buffer.alloc(stat.size)
    let offset = 0
    while (offset < bytes.length) {
      const read = await file.read(bytes, offset, bytes.length - offset, offset)
      if (!read.bytesRead) {
        invalid()
      }
      offset += read.bytesRead
    }
  } finally {
    await file.close()
  }
  const seen = new Set<string>()
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize, size, compression }) => {
      const max = limits.get(name)
      if (
        !max ||
        seen.has(name) ||
        originalSize > max ||
        size > max ||
        ![0, 8].includes(compression)
      ) {
        invalid()
      }
      seen.add(name)
      return true
    }
  })
  const manifest = document(files['manifest.json'])
  const { format, schemaVersion, appVersion, platform, exportedAt, shade, checksums } = manifest
  if (
    format !== 'orca-config' ||
    schemaVersion !== 1 ||
    typeof appVersion !== 'string' ||
    appVersion.length > 64 ||
    typeof platform !== 'string' ||
    !['darwin', 'linux', 'win32'].includes(platform) ||
    typeof exportedAt !== 'string' ||
    !Number.isFinite(Date.parse(exportedAt)) ||
    !record(checksums)
  ) {
    invalid()
  }
  for (const [name, data] of Object.entries(files)) {
    if (
      data.length > (limits.get(name) ?? 0) ||
      (name !== 'manifest.json' && crc32(data) !== checksums[name])
    ) {
      invalid()
    }
  }
  if (Object.keys(checksums).some((name) => !seen.has(name))) {
    invalid()
  }
  const result: PackageData = {
    meta: { appVersion, platform, exportedAt },
    settings: document(files['settings.json']),
    shortcuts: document(files['keybindings.json'])
  }
  const image = files['assets/wallpaper']
  if (shade !== undefined || image) {
    if (typeof shade !== 'number' || !Number.isFinite(shade) || shade < 0 || shade > 100) {
      invalid()
    }
    const info = image ? readStaticRasterImageHeader(image) : null
    if (typeof info === 'string' || (info && !isRasterImagePreviewDimensions(info))) {
      invalid()
    }
    result.wallpaper = { bytes: image ?? null, shade, name: info ? `wallpaper.${info.format}` : '' }
  }
  return result
}

export async function savePackage(
  request: Extract<NativeRequest, { action: 'save' }>,
  shortcuts: Values
): Promise<boolean> {
  const exportedAt = new Date().toISOString()
  const files: Record<string, Uint8Array> = {
    'settings.json': strToU8(JSON.stringify(request.settings)),
    'keybindings.json': strToU8(JSON.stringify(shortcuts))
  }
  const wallpaper = request.sections.includes('wallpaper') ? request.wallpaper : undefined
  if (wallpaper?.bytes) {
    files['assets/wallpaper'] = wallpaper.bytes
  }
  const checksums = Object.fromEntries(
    Object.entries(files).map(([name, data]) => {
      if (data.length > (limits.get(name) ?? 0)) {
        invalid()
      }
      return [name, crc32(data)]
    })
  )
  files['manifest.json'] = strToU8(
    JSON.stringify({
      format: 'orca-config',
      schemaVersion: 1,
      appVersion: app.getVersion(),
      platform: process.platform,
      exportedAt,
      sections: request.sections,
      shade: wallpaper?.shade,
      checksums
    })
  )
  const stamp = exportedAt.slice(0, 19).replace('T', '-').replaceAll(':', '')
  const { canceled, filePath } = await dialog.showSaveDialog({
    filters,
    defaultPath: `Orca-Config-${stamp}.orca-config`
  })
  if (canceled || !filePath) {
    return false
  }
  if (!filePath.toLowerCase().endsWith('.orca-config')) {
    invalid()
  }
  // Raster assets are already compressed. Store them directly to avoid blocking on recompression.
  await writePluginFileAtomically(filePath, zipSync(files, { level: 0 }), { mode: 0o600 })
  return true
}
