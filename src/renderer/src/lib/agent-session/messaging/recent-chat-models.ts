import type { AgentJournalSubmission } from '#shared/agent-session/journal/agent-session-journal-types'
import type { RuntimeClientTarget } from '#shared/remote-runtime/host-catalog/runtime-client-target'
import { getRuntimeTargetHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { createListenerSet } from '#shared/collections/listener-set'

type Picked = { agent: string; model?: string; effort?: string }
type Pending = Picked & { sessionId: string; id: string }
type Recent = Required<Picked> & { at: number }
type History = { pending: Pending[]; recent: Recent[] }

const histories = new Map<string, History>()
const changes = createListenerSet()
// A second window can accept a queued message or write a newer pick for this host.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', ({ key }) => {
    if (key && histories.delete(key)) {
      changes.notify()
    }
  })
}
export const subscribeRecentChatModels = changes.subscribe

function storageKey(target: RuntimeClientTarget): string {
  return `orca:recentChatModels:v1:${getRuntimeTargetHostId(target)}`
}

// Keep only identifiers and option values. A queued card may be handed off after a reload.
function history(target: RuntimeClientTarget): History {
  const key = storageKey(target)
  const cached = histories.get(key)
  if (cached) {
    return cached
  }
  const result: History = { pending: [], recent: [] }
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (Array.isArray(stored?.pending)) {
      result.pending = stored.pending
        .filter(
          (p: Pending) =>
            typeof p?.agent === 'string' &&
            typeof p.sessionId === 'string' &&
            typeof p.id === 'string' &&
            (p.model === undefined || typeof p.model === 'string') &&
            (p.effort === undefined || typeof p.effort === 'string')
        )
        .slice(-128)
    }
    if (Array.isArray(stored?.recent)) {
      result.recent = stored.recent
        .filter(
          (p: Recent) =>
            typeof p?.agent === 'string' &&
            typeof p.model === 'string' &&
            typeof p.effort === 'string' &&
            Number.isFinite(p.at)
        )
        .slice(0, 25)
    }
  } catch {
    // Storage may be unavailable in a private window.
  }
  histories.set(key, result)
  return result
}

function save(target: RuntimeClientTarget, value: History): void {
  try {
    localStorage.setItem(storageKey(target), JSON.stringify(value))
  } catch {
    // A failed preference write must never interrupt a send.
  }
}

export function recentChatModels(target: RuntimeClientTarget): readonly Recent[] {
  return history(target).recent
}

export function trackChatModelSend(
  target: RuntimeClientTarget,
  sessionId: string,
  id: string,
  agent: string,
  options?: Readonly<Record<string, string>>
): void {
  const value = history(target)
  if (value.pending.some((p) => p.sessionId === sessionId && p.id === id)) {
    return
  }
  value.pending.push({ sessionId, id, agent, model: options?.model, effort: options?.effort })
  if (value.pending.length > 128) {
    value.pending.shift()
  }
  save(target, value)
}

// A definitively returned or cancelled send cannot produce a later acceptance.
export function forgetChatModelSend(
  target: RuntimeClientTarget,
  sessionId: string,
  id: string
): void {
  const value = history(target)
  const index = value.pending.findIndex((p) => p.sessionId === sessionId && p.id === id)
  if (index !== -1) {
    value.pending.splice(index, 1)
    save(target, value)
  }
}

// RPC and journal can race. Only provider acceptance promotes the original send or queue ID.
export function observeChatModelSends(
  target: RuntimeClientTarget,
  sessionId: string,
  submissions: readonly AgentJournalSubmission[]
): void {
  const value = history(target)
  if (!value.pending.some((p) => p.sessionId === sessionId)) {
    return
  }
  const before = value.recent
  const pending = new Map(
    value.pending.filter((p) => p.sessionId === sessionId).map((p) => [p.id, p])
  )
  const count = pending.size
  for (const send of submissions) {
    if (
      send.dispatchState !== 'accepted' &&
      (send.dispatchState !== 'rejected' || send.keptAsQueuedMessageId || send.queuedMessageId)
    ) {
      continue
    }
    const id = send.queuedMessageId ?? send.clientMessageId
    const picked = pending.get(id)
    if (!picked) {
      continue
    }
    pending.delete(id)
    if (send.dispatchState !== 'accepted') {
      continue
    }
    const agent = send.targetSelection?.agent ?? picked.agent
    const options = send.targetSelection?.options ?? send.options
    const model = options?.model ?? picked.model
    const effort = options?.effort ?? (model === picked.model ? picked.effort : undefined)
    if (!model || !effort || send.source?.kind === 'agent') {
      continue
    }
    const at = send.resolvedAt ?? send.handedOverAt ?? send.submittedAt
    const same = (row: Recent) =>
      row.agent === agent && row.model === model && row.effort === effort
    if (value.recent.some((row) => same(row) && row.at > at)) {
      continue
    }
    // Keep a small reserve so unavailable models do not displace the fifth usable choice.
    value.recent = [{ agent, model, effort, at }, ...value.recent.filter((row) => !same(row))]
      .sort((a, b) => b.at - a.at)
      .slice(0, 25)
  }
  if (pending.size !== count) {
    value.pending = value.pending.filter((p) => p.sessionId !== sessionId || pending.has(p.id))
    save(target, value)
  }
  if (before !== value.recent) {
    changes.notify()
  }
}
