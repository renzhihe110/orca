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
