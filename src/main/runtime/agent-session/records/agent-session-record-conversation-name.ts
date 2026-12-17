import { isDeepStrictEqual } from 'node:util'
import {
  isAgentSessionProviderConversationTitle,
  normalizeAgentSessionConversationName,
  type AgentSessionProviderConversationTitle
} from '../../../../shared/agent-session/conversation-naming/agent-session-conversation-name'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { agentSessionProviderHandleChainHead } from '../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'

/** Names are durable metadata, not ownership; normalize without contending on the writer fence. */
export function setAgentSessionRecordConversationName(
  record: AgentSessionRecord,
  name: string | null,
  now: number
): AgentSessionRecord {
  const normalized = name === null ? null : normalizeAgentSessionConversationName(name)
  if ((record.conversationName ?? null) === normalized) {
    return record
  }
  const next = { ...record, updatedAt: now }
  if (normalized === null) {
    delete next.conversationName
    return next
  }
  next.conversationName = normalized
  return next
}

/** How a user's name write lands: `rename` always wins; `legacy-alias` (a window's tab rename
 *  from before names were saved here) only replaces a name Orca chose, so a late or replayed
 *  upload never overwrites a rename the user made since. `release` drops a user name the chat
 *  still bears as `name`, handing it back to automatic naming. */
export type AgentSessionUserNameWrite = 'rename' | 'legacy-alias' | 'release'

export type AgentSessionUserNameExpectation = {
  expectedName?: string | null
  expectedNameSource?: 'user' | null
}

export type SetAgentSessionUserName = (
  sessionId: string,
  name: string,
  write: AgentSessionUserNameWrite,
  onApplied?: (record: AgentSessionRecord) => void,
  expectation?: AgentSessionUserNameExpectation
) => Promise<{ name: string | null; applied: boolean; changed?: boolean } | null>

export type SetAgentSessionStoreUserName = (
  sessionId: string,
  name: string,
  write: AgentSessionUserNameWrite,
  expectation?: AgentSessionUserNameExpectation
) => Promise<{ record: AgentSessionRecord; applied: boolean; changed: boolean }>

export function setAgentSessionRecordUserName(
  record: AgentSessionRecord,
  name: string,
  write: AgentSessionUserNameWrite,
  now: number,
  expectation?: AgentSessionUserNameExpectation
): { record: AgentSessionRecord; applied: boolean; changed: boolean } {
  const normalized = normalizeAgentSessionConversationName(name)
  if (write === 'release') {
    const released = releaseAgentSessionRecordUserName(record, name, now)
    return { record: released, applied: released !== record, changed: released !== record }
  }
  if (
    normalized === null ||
    (write === 'legacy-alias' && record.conversationNameSource === 'user')
  ) {
    return { record, applied: false, changed: false }
  }
  if (record.conversationName === normalized && record.conversationNameSource === 'user') {
    return { record, applied: true, changed: false }
  }
  if (
    record.conversationNameSource === 'user' &&
    ((expectation?.expectedName !== undefined &&
      (record.conversationName ?? null) !== expectation.expectedName) ||
      (expectation?.expectedNameSource !== undefined &&
        record.conversationNameSource !== expectation.expectedNameSource))
  ) {
    return { record, applied: false, changed: false }
  }
  return {
    record: {
      ...record,
      conversationName: normalized,
      conversationNameSource: 'user',
      updatedAt: now
    },
    applied: true,
    changed: true
  }
}

/** Provider-reported metadata, like names: normalize without contending on the writer fence. */
export function setAgentSessionRecordProviderConversationTitle(
  record: AgentSessionRecord,
  value: AgentSessionProviderConversationTitle | null,
  now: number,
  expectedProvider?: string
): AgentSessionRecord {
  const title = value ? normalizeAgentSessionConversationName(value.title) : null
  const nextValue = value && title ? { providerSessionId: value.providerSessionId, title } : null
  const head = agentSessionProviderHandleChainHead(record.providerHandleChain)?.handle
  if (
    nextValue &&
    (!isAgentSessionProviderConversationTitle(nextValue) ||
      head?.nativeId !== nextValue.providerSessionId ||
      (expectedProvider !== undefined && record.provider !== expectedProvider))
  ) {
    return record
  }
  const cur = record.providerConversationTitle
  if (cur?.providerSessionId === nextValue?.providerSessionId && cur?.title === nextValue?.title) {
    return record
  }
  const next = { ...record, updatedAt: now }
  if (nextValue === null) {
    delete next.providerConversationTitle
    return next
  }
  next.providerConversationTitle = nextValue
  return next
}

/** Only while the chat still bears `name`, so a rename the user made since stays. */
function releaseAgentSessionRecordUserName(
  record: AgentSessionRecord,
  name: string,
  now: number
): AgentSessionRecord {
  if (record.conversationNameSource !== 'user' || record.conversationName !== name) {
    return record
  }
  const { conversationName: _name, conversationNameSource: _source, ...rest } = record
  return { ...rest, updatedAt: now }
}

export async function setAgentSessionRecordUserNameThrough(
  mutate: (
    apply: (record: AgentSessionRecord) => AgentSessionRecord
  ) => Promise<AgentSessionRecord>,
  name: string,
  write: AgentSessionUserNameWrite,
  expectation?: AgentSessionUserNameExpectation
): Promise<{ record: AgentSessionRecord; applied: boolean; changed: boolean }> {
  let applied = false
  let changed = false
  const record = await mutate((current) => {
    const result = setAgentSessionRecordUserName(current, name, write, Date.now(), expectation)
    applied = result.applied
    changed = result.changed
    return result.record
  })
  return { record, applied, changed }
}

/** Automatic naming's write: applies only while the name is still `expected` and the user has not
 *  named the conversation, so a stale generation never replaces a rename — even one back to the
 *  same text. */
export async function compareAndSetAgentSessionRecordName(
  mutate: (
    apply: (record: AgentSessionRecord) => AgentSessionRecord
  ) => Promise<AgentSessionRecord>,
  name: string | null,
  expected: string | null | undefined,
  contextId: string | null = null
): Promise<AgentSessionRecord | null> {
  let matched = false
  const record = await mutate((current) => {
    matched =
      current.conversationNameSource !== 'user' &&
      (expected === undefined || (current.conversationName ?? null) === expected) &&
      (current.providerContextBoundary?.operationId ?? null) === contextId
    return matched ? setAgentSessionRecordConversationName(current, name, Date.now()) : current
  })
  return matched ? record : null
}

export type CompareAndSetConversationName = (
  sessionId: string,
  name: string | null,
  expected?: string | null,
  contextId?: string | null,
  codexSource?: 'seed' | 'ai'
) => Promise<AgentSessionRecord | null>

// Format only the native target, leaving the Orca label untouched.
export function codexTitleName(value: unknown): string | null {
  const title = normalizeAgentSessionConversationName(value)?.replace(/^(?:【Orca】\s*)+/, '')
  return title ? `【Orca】${title}` : null
}

// Keep the first final candidate durable even if the native thread opens after a later rename.
export function withCodexTitleTarget(
  record: AgentSessionRecord,
  source: 'seed' | 'ai' | 'user',
  value = record.conversationName
): AgentSessionRecord {
  const sync = record.codexTitleSync
  if (
    record.provider !== 'codex' ||
    !sync ||
    (sync.phase !== 'pending' && sync.phase !== 'temporary') ||
    sync.target?.source === 'user' ||
    (sync.target?.source === 'ai' && source !== 'user') ||
    (source === 'seed' && (sync.target || sync.phase === 'temporary'))
  ) {
    return record
  }
  const name = codexTitleName(value)
  return name ? { ...record, codexTitleSync: { ...sync, target: { source, name } } } : record
}

export type ConversationTitleCommand =
  | {
      kind: 'codex-seed'
      name: string
    }
  | {
      kind: 'codex-sync'
      expected: NonNullable<AgentSessionRecord['codexTitleSync']>
      next: NonNullable<AgentSessionRecord['codexTitleSync']>
    }
  | {
      kind: 'name-if-current'
      codexSource?: 'seed' | 'ai'
      name: string | null
      expected?: string | null
      contextId: string | null
      now: number
    }

export function nameIfCurrentCommand(
  name: string | null,
  expected?: string | null,
  contextId: string | null = null,
  codexSource?: 'seed' | 'ai'
) {
  return {
    kind: 'name-if-current' as const,
    name,
    expected,
    contextId,
    codexSource,
    now: Date.now()
  }
}

// The session transaction commits the local title and the provider intent together.
export function applyConversationTitle(
  record: AgentSessionRecord,
  command: ConversationTitleCommand
): AgentSessionRecord | null {
  let next: AgentSessionRecord
  switch (command.kind) {
    case 'codex-seed':
      next = withCodexTitleTarget(record, 'seed', command.name)
      break
    case 'codex-sync':
      // A late RPC must never revert an external takeover or a newer title selection.
      next =
        record.provider === 'codex' &&
        record.providerHandleChain.at(-1)?.handle.nativeId === command.expected.threadId &&
        record.codexTitleSync?.threadId === command.expected.threadId &&
        (command.next.phase === 'external' ||
          isDeepStrictEqual(record.codexTitleSync, command.expected))
          ? { ...record, codexTitleSync: command.next }
          : record
      break
    case 'name-if-current':
      if (
        record.conversationNameSource === 'user' ||
        (command.expected !== undefined &&
          (record.conversationName ?? null) !== command.expected) ||
        (record.providerContextBoundary?.operationId ?? null) !== command.contextId
      ) {
        return null
      }
      next = setAgentSessionRecordConversationName(record, command.name, command.now)
      if (command.codexSource && command.name) {
        next = withCodexTitleTarget(next, command.codexSource)
      }
      break
  }
  return next
}
