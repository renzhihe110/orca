import { createNonSecureContextUuid } from '../../../../../../shared/identifiers/non-secure-context-uuid'
import type {
  Change,
  Metadata,
  Plan,
  Section,
  TransferApi,
  Values,
  Wallpaper
} from '../../../../../../shared/config-transfer/types'
import { same } from '../../../../../../shared/config-transfer/types'
import {
  indexedDbConnection,
  committedTransaction,
  settledRequest
} from '@/app-shell/storage/indexeddb-connection'
import {
  replaceWallpaper,
  sameWallpaper,
  wallpaperBlob,
  wallpaperSnapshot
} from '@/store/appearance/app-wallpaper'
import { appStoreActions } from '@/store/actions'

type ImageChange = { before: Wallpaper; after: Wallpaper }
type Backup = { id: string; changes: Change[]; image?: ImageChange }
export type Preview = Plan & {
  meta?: Metadata
  image?: ImageChange
  undoId?: string
  profile: string
  keyToken?: string
}
type History = { pending?: Backup; last?: Backup }

let connection: (() => Promise<IDBDatabase>) | undefined
async function historyDatabase(): Promise<IDBDatabase> {
  connection ??= indexedDbConnection(indexedDB, 'orca-config-transfer', 1, (db) =>
    db.createObjectStore('history')
  )
  return connection()
}

async function profileId(): Promise<string> {
  return (await window.api.orcaProfiles.list()).activeProfileId
}

export async function history(profile = ''): Promise<History> {
  const id = profile || (await profileId())
  const db = await historyDatabase()
  return (await settledRequest(db.transaction('history').objectStore('history').get(id))) ?? {}
}

// The journal is separate from profile recovery, which also replaces repositories and sessions.
async function saveHistory(profile: string, state: History): Promise<void> {
  const db = await historyDatabase()
  const transaction = db.transaction('history', 'readwrite', { durability: 'strict' })
  transaction.objectStore('history').put(state, profile)
  await committedTransaction(transaction)
}

export async function exportConfig(api: TransferApi, sections: Section[]): Promise<boolean> {
  const settings = await api.profile({ action: 'read', sections })
  const wallpaper = sections.includes('wallpaper') ? await wallpaperSnapshot() : undefined
  return api.native({ action: 'save', sections, settings, wallpaper })
}

function split(changes: Change[], shortcuts: boolean): Change[] {
  return changes.filter((change) => (change.section === 'shortcuts') === shortcuts)
}

async function preview(
  api: TransferApi,
  profile: string,
  settings: Values,
  shortcuts: Values,
  meta?: Metadata,
  undo?: Backup
): Promise<Preview> {
  const restore = !!undo
  const preferences = await api.profile({ action: 'preview', values: settings, restore })
  const keys = await api.native({
    action: 'preview',
    values: shortcuts,
    restore,
    platform: meta?.platform ?? window.api.platform.get().platform
  })
  const skipped = [...preferences.skipped, ...keys.skipped]
  const changes = [...preferences.changes, ...keys.changes].filter((change) => {
    if (!undo) {
      return true
    }
    const original = undo.changes.find(
      (entry) => entry.id === change.id && entry.section === change.section
    )
    if (original && same(original.after, change.before)) {
      return true
    }
    skipped.push(change.id)
    return false
  })
  return {
    profile,
    changes,
    skipped,
    meta,
    token: preferences.token,
    keyToken: keys.token,
    undoId: undo?.id,
    unchanged: preferences.unchanged + keys.unchanged
  }
}

export async function previewImport(api: TransferApi): Promise<Preview | null> {
  const profile = await profileId()
  const data = await api.native({ action: 'open' })
  if (!data) {
    return null
  }
  const plan = await preview(api, profile, data.settings, data.shortcuts, data.meta)
  const fonts = plan.changes.filter(({ id }) => /fontFamily$/i.test(id))
  if (fonts.length) {
    const installed = new Set([
      'Geist',
      'JetBrains Mono',
      '',
      ...(await window.api.settings.listFonts())
    ])
    if (window.api.platform.get().platform === 'darwin') {
      installed.add('SF Mono')
    }
    for (const change of fonts) {
      if (typeof change.after === 'string' && !installed.has(change.after)) {
        plan.skipped.push(change.id)
        plan.changes = plan.changes.filter((item) => item !== change)
      }
    }
  }
  if (data.wallpaper) {
    const before = await wallpaperSnapshot()
    await wallpaperBlob(data.wallpaper)
    if (!sameWallpaper(before, data.wallpaper)) {
      plan.image = { before, after: data.wallpaper }
    } else {
      plan.unchanged++
    }
  }
  return plan
}

async function reverse(api: TransferApi, profile: string, backup: Backup): Promise<Preview> {
  const values = (keys: boolean) =>
    Object.fromEntries(split(backup.changes, keys).map(({ id, before }) => [id, before]))
  const plan = await preview(api, profile, values(false), values(true), undefined, backup)
  if (backup.image) {
    const current = await wallpaperSnapshot()
    if (sameWallpaper(current, backup.image.after)) {
      plan.image = { before: current, after: backup.image.before }
    } else if (!sameWallpaper(current, backup.image.before)) {
      plan.skipped.push('wallpaper')
    }
  }
  return plan
}

export async function previewUndo(api: TransferApi): Promise<Preview> {
  const profile = await profileId()
  const state = await history(profile)
  const backup = state.pending ?? state.last
  if (!backup) {
    throw new Error('No backup')
  }
  return reverse(api, profile, backup)
}

export class PreviewChanged extends Error {}

async function write(
  api: TransferApi,
  backup: Backup,
  plan: Preview,
  restore: boolean,
  attempted?: Backup
): Promise<void> {
  const keys = split(backup.changes, true)
  const changes = split(backup.changes, false)
  // Never compensate a later phase if an earlier one prevented it from starting.
  if (keys.length) {
    attempted?.changes.push(...keys)
    const applied = await api.native({
      action: 'apply',
      ids: keys.map(({ id }) => id),
      token: plan.keyToken ?? '',
      restore
    })
    if (!applied) {
      if (attempted) {
        attempted.changes = []
      }
      throw new PreviewChanged()
    }
  }
  if (backup.image) {
    if (attempted) {
      attempted.image = backup.image
    }
    if (!(await replaceWallpaper(backup.image.before, backup.image.after))) {
      if (attempted) {
        delete attempted.image
      }
      throw new PreviewChanged()
    }
  }
  if (changes.length) {
    attempted?.changes.push(...changes)
    const applied = await api.profile({
      action: 'apply',
      ids: changes.map(({ id }) => id),
      token: plan.token ?? '',
      restore
    })
    if (!applied) {
      if (attempted) {
        attempted.changes = keys
      }
      throw new PreviewChanged()
    }
  }
}

// Serialize windows, persist the inverse before any writes, and never undo a later unrelated edit.
export async function commit(api: TransferApi, plan: Preview, selected: Section[]): Promise<void> {
  await navigator.locks.request('orca-config-transfer', async () => {
    const profile = await profileId()
    if (plan.profile !== profile) {
      throw new Error('Profile changed')
    }
    const state = await history(profile)
    const previous = state.pending ?? state.last
    if (plan.undoId ? previous?.id !== plan.undoId : state.pending) {
      throw new Error('Review backup first')
    }
    const backup: Backup = {
      id: createNonSecureContextUuid(),
      changes: plan.changes.filter(({ section }) => selected.includes(section)),
      image: selected.includes('wallpaper') ? plan.image : undefined
    }
    if (!plan.undoId) {
      await saveHistory(profile, { ...state, pending: backup })
    }
    const attempted: Backup = { id: backup.id, changes: [] }
    try {
      await write(api, backup, plan, !!plan.undoId, attempted)
      await saveHistory(
        profile,
        plan.undoId ? (state.pending ? { last: state.last } : {}) : { last: backup }
      )
    } catch (error) {
      try {
        const rollback = await reverse(api, profile, attempted)
        await write(api, { ...rollback, id: backup.id }, rollback, true)
        if (!rollback.skipped.length) {
          await saveHistory(profile, state)
        }
      } catch {
        // Keep the recovery record available across restarts.
      }
      throw error
    } finally {
      await appStoreActions
        .fetchSettings()
        .catch((error) => console.error('[config-transfer] Refresh failed', error))
    }
  })
}

export async function dismissPending(plan: Preview): Promise<void> {
  await navigator.locks.request('orca-config-transfer', async () => {
    const state = await history(plan.profile)
    if (plan.undoId && state.pending?.id === plan.undoId && !plan.changes.length && !plan.image) {
      await saveHistory(plan.profile, { last: state.last })
    }
  })
}
