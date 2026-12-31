import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { Wallpaper } from '../../../../shared/config-transfer/types'
import { create } from 'zustand'
import {
  committedTransaction,
  indexedDbConnection,
  settledRequest
} from '@/app-shell/storage/indexeddb-connection'
import { isRasterImagePreviewDimensions } from '../../../../shared/file-preview/raster-image-preview-limits'
import {
  PLUGIN_IMAGE_MIME,
  readStaticRasterImageHeader
} from '../../../../shared/plugins/images/plugin-image-format'

const STORE = 'wallpaper'
const DEFAULT_SHADE_OPACITY = 65
const MAX_IMAGE_BYTES = 32 * 1024 * 1024

type SavedImage = { blob: Blob; name: string }
type ActiveImage = { url: string; name: string }

type AppWallpaperState = {
  image: ActiveImage | null
  shadeOpacity: number
  previewShadeOpacity: number | null
  status: 'loading' | 'ready' | 'unavailable'
}

export const useAppWallpaper = create<AppWallpaperState>()(() => ({
  image: null,
  shadeOpacity: DEFAULT_SHADE_OPACITY,
  previewShadeOpacity: null,
  status: 'loading'
}))

let openDatabase: (() => Promise<IDBDatabase>) | undefined
let initialLoad: Promise<void> | undefined

function wallpaperDatabase(): Promise<IDBDatabase> {
  openDatabase ??= indexedDbConnection(indexedDB, 'orca-wallpaper', 1, (database) => {
    database.createObjectStore(STORE)
  })
  return openDatabase()
}

function replaceActiveImage(image: ActiveImage | null): void {
  const previous = useAppWallpaper.getState().image
  useAppWallpaper.setState({ image, status: 'ready', previewShadeOpacity: null })
  if (previous) {
    URL.revokeObjectURL(previous.url)
  }
}

async function readWallpaper(): Promise<void> {
  const database = await wallpaperDatabase()
  const store = database.transaction(STORE).objectStore(STORE)
  const [image, shadeOpacity]: [SavedImage | undefined, number | undefined] = await Promise.all([
    settledRequest(store.get('image')),
    settledRequest(store.get('shadeOpacity'))
  ])
  if (typeof shadeOpacity === 'number' && Number.isFinite(shadeOpacity)) {
    useAppWallpaper.setState({ shadeOpacity: Math.max(0, Math.min(100, shadeOpacity)) })
  }
  replaceActiveImage(
    image?.blob instanceof Blob && typeof image.name === 'string'
      ? { url: URL.createObjectURL(image.blob), name: image.name }
      : null
  )
}

export function loadAppWallpaper(): Promise<void> {
  initialLoad ??= readWallpaper().catch(() => {
    useAppWallpaper.setState({ status: 'unavailable' })
  })
  return initialLoad
}

async function writeWallpaperValue(
  key: 'image' | 'shadeOpacity',
  value: SavedImage | number | null
): Promise<void> {
  const database = await wallpaperDatabase()
  const transaction = database.transaction(STORE, 'readwrite')
  const store = transaction.objectStore(STORE)
  store.put(createNonSecureContextUuid(), 'revision')
  if (value === null) {
    store.delete(key)
  } else {
    store.put(value, key)
  }
  await committedTransaction(transaction)
}

/** Decode before saving so a corrupt file cannot replace a working wallpaper. */
export async function chooseAppWallpaper(file: File): Promise<'invalid-image' | 'saved'> {
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    return 'invalid-image'
  }
  let image: SavedImage
  try {
    const header = readStaticRasterImageHeader(new Uint8Array(await file.arrayBuffer()))
    if (typeof header === 'string' || !isRasterImagePreviewDimensions(header)) {
      return 'invalid-image'
    }
    image = { blob: file.slice(0, file.size, PLUGIN_IMAGE_MIME[header.format]), name: file.name }
  } catch {
    return 'invalid-image'
  }

  const url = URL.createObjectURL(image.blob)
  let saved = false
  try {
    const decoded = new Image()
    decoded.src = url
    try {
      await decoded.decode()
    } catch {
      return 'invalid-image'
    }
    await loadAppWallpaper()
    await writeWallpaperValue('image', image)
    replaceActiveImage({ url, name: image.name })
    saved = true
    return 'saved'
  } finally {
    if (!saved) {
      URL.revokeObjectURL(url)
    }
  }
}

export async function removeAppWallpaper(): Promise<void> {
  await loadAppWallpaper()
  await writeWallpaperValue('image', null)
  replaceActiveImage(null)
}

export function previewAppWallpaperShade(shadeOpacity: number | null): void {
  useAppWallpaper.setState({ previewShadeOpacity: shadeOpacity })
}

export async function saveAppWallpaperShade(shadeOpacity: number): Promise<void> {
  try {
    await writeWallpaperValue('shadeOpacity', shadeOpacity)
    useAppWallpaper.setState({ shadeOpacity })
  } finally {
    // A newer keyboard or drag change may already be previewing a different value.
    if (useAppWallpaper.getState().previewShadeOpacity === shadeOpacity) {
      previewAppWallpaperShade(null)
    }
  }
}

// Read the stored Blob, never an object URL or an uncommitted slider preview.
export async function wallpaperSnapshot(): Promise<Wallpaper & { revision?: string }> {
  await loadAppWallpaper()
  const db = await wallpaperDatabase()
  const store = db.transaction(STORE).objectStore(STORE)
  const [image, shade, revision]: [SavedImage | undefined, number | undefined, string | undefined] =
    await Promise.all([
      settledRequest(store.get('image')),
      settledRequest(store.get('shadeOpacity')),
      settledRequest(store.get('revision'))
    ])
  return {
    bytes: image ? new Uint8Array(await image.blob.arrayBuffer()) : null,
    name: image?.name ?? '',
    shade: shade ?? DEFAULT_SHADE_OPACITY,
    revision
  }
}

export function sameWallpaper(a: Wallpaper, b: Wallpaper): boolean {
  const bytes = b.bytes
  return (
    a.shade === b.shade &&
    (a.bytes === bytes ||
      (!!a.bytes &&
        !!bytes &&
        a.bytes.length === bytes.length &&
        a.bytes.every((byte, index) => byte === bytes[index])))
  )
}

export async function wallpaperBlob(value: Wallpaper): Promise<Blob | null> {
  if (!Number.isFinite(value.shade) || value.shade < 0 || value.shade > 100) {
    throw new Error('Invalid shade')
  }
  if (!value.bytes) {
    return null
  }
  const info = readStaticRasterImageHeader(value.bytes)
  if (
    value.bytes.length > MAX_IMAGE_BYTES ||
    typeof info === 'string' ||
    !isRasterImagePreviewDimensions(info)
  ) {
    throw new Error('Invalid wallpaper')
  }
  const blob = new Blob([value.bytes.slice()], { type: PLUGIN_IMAGE_MIME[info.format] })
  const image = await createImageBitmap(blob)
  image.close()
  return blob
}

// Compare inside the same transaction as both writes to protect edits made in another window.
export async function replaceWallpaper(expected: Wallpaper, next: Wallpaper): Promise<boolean> {
  const blob = await wallpaperBlob(next)
  const current = await wallpaperSnapshot()
  if (!sameWallpaper(expected, current)) {
    return false
  }
  const db = await wallpaperDatabase()
  const transaction = db.transaction(STORE, 'readwrite')
  const store = transaction.objectStore(STORE)
  const done = committedTransaction(transaction)
  let changed = false
  const revision = store.get('revision')
  revision.onsuccess = () => {
    if (revision.result !== current.revision) {
      changed = true
      return
    }
    if (blob) {
      store.put({ blob, name: next.name }, 'image')
    } else {
      store.delete('image')
    }
    store.put(next.shade, 'shadeOpacity')
    store.put(createNonSecureContextUuid(), 'revision')
  }
  await done
  if (changed) {
    return false
  }
  await readWallpaper()
  const channel = new BroadcastChannel('orca-wallpaper')
  channel.postMessage('reload')
  channel.close()
  return true
}

export function subscribeToWallpaperTransfers(): () => void {
  const channel = new BroadcastChannel('orca-wallpaper')
  channel.onmessage = () => {
    void readWallpaper().catch(() => useAppWallpaper.setState({ status: 'unavailable' }))
  }
  return () => channel.close()
}
