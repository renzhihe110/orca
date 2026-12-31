// Only portable leaves cross the transfer bridge. An absent value is represented by null in undo records.
export const sections = [
  'appearance',
  'wallpaper',
  'editor',
  'terminal',
  'chat',
  'models',
  'enhancement',
  'notifications',
  'layout',
  'shortcuts'
] as const
export type Section = (typeof sections)[number]
export type Values = Record<string, unknown>
export type Change = { id: string; section: Section; before: unknown; after: unknown }
export type Plan = { token?: string; changes: Change[]; skipped: string[]; unchanged: number }
export type Wallpaper = { bytes: Uint8Array | null; shade: number; name: string }
export type Metadata = { appVersion: string; platform: string; exportedAt: string }
export type PackageData = {
  meta: Metadata
  settings: Values
  shortcuts: Values
  wallpaper?: Wallpaper
}
export type ProfileRequest =
  | { action: 'read'; sections: Section[] }
  | { action: 'preview'; values: Values; restore: boolean }
  | { action: 'apply'; token: string; ids: string[]; restore: boolean }

export type NativeRequest =
  | { action: 'open' }
  | { action: 'save'; settings: Values; sections: Section[]; wallpaper?: Wallpaper }
  | { action: 'preview'; values: Values; restore: boolean; platform: string }
  | { action: 'apply'; token: string; ids: string[]; restore: boolean }

export type TransferApi = {
  profile: <T extends ProfileRequest>(
    request: T
  ) => Promise<
    T extends { action: 'read' } ? Values : T extends { action: 'preview' } ? Plan : boolean
  >
  native: <T extends NativeRequest>(
    request: T
  ) => Promise<
    T extends { action: 'open' }
      ? PackageData | null
      : T extends { action: 'save' }
        ? boolean
        : T extends { action: 'preview' }
          ? Plan
          : boolean
  >
}

export function record(value: unknown): value is Values {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export { persistedUIValuesEqual as same } from '../collections/persisted-ui-equality'
