import {
  indexedDbConnection,
  committedTransaction,
  settledRequest
} from '@/app-shell/storage/indexeddb-connection'
import type { Change, Wallpaper } from '#shared/config-transfer/types'

type ImageChange = { before: Wallpaper; after: Wallpaper }
export type Backup = { id: string; changes: Change[]; image?: ImageChange }
type History = { pending?: Backup; last?: Backup }

let connection: (() => Promise<IDBDatabase>) | undefined
async function historyDatabase(): Promise<IDBDatabase> {
  connection ??= indexedDbConnection(indexedDB, 'orca-config-transfer', 1, (db) =>
    db.createObjectStore('history')
  )
  return connection()
}

export async function profileId(): Promise<string> {
  return (await window.api.orcaProfiles.list()).activeProfileId
}

export async function history(profile = ''): Promise<History> {
  const id = profile || (await profileId())
  const db = await historyDatabase()
  return (await settledRequest(db.transaction('history').objectStore('history').get(id))) ?? {}
}

// The journal is separate from profile recovery, which also replaces repositories and sessions.
export async function saveHistory(profile: string, state: History): Promise<void> {
  const db = await historyDatabase()
  const transaction = db.transaction('history', 'readwrite', { durability: 'strict' })
  transaction.objectStore('history').put(state, profile)
  await committedTransaction(transaction)
}
