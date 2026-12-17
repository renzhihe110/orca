import type { StructuredChatNamingDeps } from './structured-chat-naming-types'
import {
  clampConversationNameFirstPrompt,
  conversationNameSeed
} from '../../../shared/source-control/ai/generation/conversation-name-generation'
import { hasStructuredChatPromptText } from '../../../shared/agent-session/requests/structured-agent-session-first-prompt'
import { readAgentSessionContinuationSourceTitle } from '../../../shared/agent-session/conversation-context/agent-session-continuation'
import { DEFAULT_SOURCE_CONTROL_ACTION_COMMAND_TEMPLATES } from '../../../shared/source-control/ai/recipes/source-control-ai-actions'
import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'

function hasModelChoice(settings: Pick<GlobalSettings, 'sourceControlAi'>): boolean {
  const choice = settings.sourceControlAi?.modelOverridesByOperation?.conversationName
  return Boolean(
    choice &&
    (Object.keys(choice.selectedModelByAgent ?? {}).length ||
      Object.keys(choice.selectedModelByAgentByHost ?? {}).length ||
      Object.keys(choice.selectedThinkingByModel ?? {}).length)
  )
}

export function keepsAutomaticGeneration(
  settings: Pick<GlobalSettings, 'sourceControlAi' | 'antigravityChatNaming'>,
  record: AgentSessionRecord
): boolean {
  if (record.provider === 'antigravity' && settings.antigravityChatNaming === true) {
    return true
  }
  const recipe = settings.sourceControlAi?.actions?.conversationName
  return (
    hasModelChoice(settings) ||
    (!!recipe &&
      (recipe.agentId != null ||
        !!recipe.agentArgs?.trim() ||
        (recipe.commandInputTemplate !== undefined &&
          recipe.commandInputTemplate !==
            DEFAULT_SOURCE_CONTROL_ACTION_COMMAND_TEMPLATES.conversationName)))
  )
}

// Only publish the name that won the local compare-and-set.
export async function commitChatName(
  deps: StructuredChatNamingDeps,
  store: NonNullable<ReturnType<StructuredChatNamingDeps['getStore']>>,
  record: AgentSessionRecord,
  name: string | null,
  source: 'ai' | 'seed'
) {
  const named = await store.compareAndSetConversationName(
    record.sessionId,
    name,
    source === 'seed' ? null : (record.conversationName ?? null),
    record.providerContextBoundary?.operationId ?? null,
    source
  )
  if (named?.provider === 'codex' && named.codexTitleSync) {
    void deps.onCodexTitle?.(named).catch((error) =>
      deps.logger.warn('Codex title publication failed', {
        scope: 'provider-session-rename',
        sessionId: named.sessionId,
        error
      })
    )
  }
  return named
}

export function seedWithoutGeneration(
  deps: StructuredChatNamingDeps,
  record: AgentSessionRecord,
  hostStartedAt: number,
  warn: (sessionId: string, error: unknown) => void
): boolean {
  // The usual prepare step is skipped entirely when automatic naming is disabled.
  if (
    record.provider === 'codex' &&
    record.codexTitleSync?.phase === 'pending' &&
    !record.codexTitleSync.target &&
    deps.getSettings().nativeChatAutoName === false
  ) {
    void deps
      .readFirstPrompt(record.sessionId, hostStartedAt)
      .then(async (text) => {
        const prompt = clampConversationNameFirstPrompt(text)
        if (hasStructuredChatPromptText(prompt)) {
          const seed =
            readAgentSessionContinuationSourceTitle(prompt) ?? conversationNameSeed(prompt)
          if (seed) {
            await deps.onCodexTitle?.(record, seed)
          }
        }
      })
      .catch((error) => warn(record.sessionId, error))
    return true
  }
  return false
}
