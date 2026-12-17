import type { CodexStructuredSessionAdapterDeps } from './codex-structured-session-state'
import { isDeepStrictEqual } from 'node:util'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { agentSessionAccountHomesEqual } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import type { AgentSessionRecordStore } from '../../../runtime/agent-session/records/agent-session-record-store'
import type { CodexAppServerRpc } from '../../app-server/codex-app-server-session'
import { readRecord } from '../../app-server/codex-item-field-readers'

export type CodexTitleStore = Pick<AgentSessionRecordStore, 'getRecord' | 'updateRecord'>
type Sync = NonNullable<AgentSessionRecord['codexTitleSync']>

function activeSync(record: AgentSessionRecord | null, threadId: string): Sync | undefined {
  const sync = record?.codexTitleSync
  return record?.provider === 'codex' &&
    record.providerHandleChain.at(-1)?.handle.nativeId === threadId &&
    sync?.threadId === threadId &&
    (sync.phase === 'pending' || sync.phase === 'temporary')
    ? sync
    : undefined
}

// Native notifications have no author. Ignore our own echoes and protect all other changes.
export function observeCodexTitle(
  deps: CodexStructuredSessionAdapterDeps,
  sessionId: string,
  method: string,
  params: unknown
): void {
  if (method === 'thread/name/updated' && deps.titleStore) {
    void protectExternalTitle(deps.titleStore, sessionId, params).catch((error) =>
      deps.logger?.warn('Codex title observation failed', {
        scope: 'provider-session-rename',
        sessionId,
        error
      })
    )
  }
}

async function protectExternalTitle(
  store: CodexTitleStore,
  sessionId: string,
  params: unknown
): Promise<void> {
  const { threadId, threadName } = readRecord(params)
  if (typeof threadId !== 'string') {
    return
  }
  const sync = activeSync(store.getRecord(sessionId), threadId)
  const name = threadName ?? null
  if (sync && name !== (sync.lastWritten ?? null) && name !== sync.writing) {
    await store.updateRecord(sessionId, {
      kind: 'codex-sync',
      expected: sync,
      next: { phase: 'external' }
    })
  }
}

/** Called inside the provider's per-thread rename queue. Never treat a preview as a saved name. */
export async function syncCodexTitle(
  store: CodexTitleStore,
  record: AgentSessionRecord,
  threadId: string,
  request: CodexAppServerRpc['request'],
  timeoutMs: number
): Promise<void> {
  const { sessionId } = record
  const current = () => {
    const latest = store.getRecord(sessionId)
    return latest && agentSessionAccountHomesEqual(record.accountHome, latest.accountHome)
      ? activeSync(latest, threadId)
      : undefined
  }
  const save = (expected: Sync, next: Sync) =>
    store.updateRecord(sessionId, { kind: 'codex-sync', expected, next })
  const sync = current()
  if (!sync?.target || typeof sync.target.name !== 'string') {
    return
  }
  const { name } = sync.target
  if (!name.startsWith('【Orca】') || !name.slice('【Orca】'.length).trim()) {
    return
  }
  const read = async () => {
    const response = await request('thread/read', { threadId, includeTurns: false }, { timeoutMs })
    const thread = readRecord(readRecord(response).thread)
    if (thread.id !== threadId || (thread.name !== null && typeof thread.name !== 'string')) {
      throw new Error('Codex thread/read did not return a verifiable title')
    }
    return thread.name
  }

  // Recover ambiguous RPC outcomes after timeout or restart without replaying a successful set.
  const native = await read()
  if (native !== (sync.lastWritten ?? null) && native !== sync.writing) {
    await save(sync, { phase: 'external' })
    return
  }
  const final = sync.target.source !== 'seed'
  if (native === name) {
    await save(
      sync,
      final ? { phase: 'completed' } : { phase: 'temporary', threadId, lastWritten: name }
    )
    return
  }

  // Commit intent before the RPC. A manual rename may supersede an in-flight seed or AI title.
  const intent: Sync = { ...sync, writing: name }
  if (native !== null) {
    intent.lastWritten = native
  }
  await save(sync, intent)
  if (!isDeepStrictEqual(current(), intent)) {
    return
  }
  const checked = await read()
  if (checked !== native) {
    await save(intent, { phase: 'external' })
    return
  }
  if (!isDeepStrictEqual(current(), intent)) {
    return
  }
  await request('thread/name/set', { threadId, name }, { timeoutMs })
  const latest = current()
  if (latest?.writing !== name) {
    return
  }
  const superseded = !isDeepStrictEqual(latest.target, sync.target)
  await save(
    latest,
    final && !superseded
      ? { phase: 'completed' }
      : {
          phase: 'temporary',
          threadId,
          lastWritten: name,
          ...(superseded ? { target: latest.target } : {})
        }
  )
}
