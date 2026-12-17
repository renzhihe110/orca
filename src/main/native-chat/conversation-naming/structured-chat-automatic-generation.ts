import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import {
  DEFAULT_SOURCE_CONTROL_ACTION_COMMAND_TEMPLATES,
  type SourceControlActionRecipe
} from '../../../shared/source-control/ai/recipes/source-control-ai-actions'
import type { StructuredChatNamingDeps } from './structured-chat-naming-types'
import {
  clampConversationNameFirstPrompt,
  conversationNameSeed
} from '../../../shared/source-control/ai/generation/conversation-name-generation'
import { hasStructuredChatPromptText } from '../../../shared/agent-session/requests/structured-agent-session-first-prompt'
import { readAgentSessionContinuationSourceTitle } from '../../../shared/agent-session/conversation-context/agent-session-continuation'
import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'

// These save every CLI run, so a naming run would sit in the user's own history.
const CHAT_AGENT_NAMING_HISTORY_PROVIDERS: ReadonlySet<string> = new Set([
  'copilot',
  'kimi',
  'cursor',
  'hermes',
  'kiro',
  'goose',
  'aug',
  'kilo',
  'mimo-code',
  'gemini',
  'droid',
  'qwen-code',
  'cline',
  'devin',
  'codebuddy',
  'dsh',
  'qoder-cn'
])

export function usesChatAgentForNaming(
  recipe: Pick<SourceControlActionRecipe, 'agentId' | 'agentArgs'> | undefined
): boolean {
  return !recipe?.agentId && !recipe?.agentArgs?.trim()
}

export function canChatAgentGenerateName(
  provider: string,
  settings: Pick<GlobalSettings, 'antigravityChatNaming'>
): boolean {
  if (CHAT_AGENT_NAMING_HISTORY_PROVIDERS.has(provider)) {
    return false
  }
  return provider !== 'antigravity' || settings.antigravityChatNaming === true
}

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
  record: Pick<AgentSessionRecord, 'provider' | 'location'>
): boolean {
  if (
    record.location.wslDistro !== null ||
    record.location.executionHostId !== LOCAL_EXECUTION_HOST_ID
  ) {
    return false
  }
  const recipe = settings.sourceControlAi?.actions?.conversationName
  if (usesChatAgentForNaming(recipe) && !canChatAgentGenerateName(record.provider, settings)) {
    return false
  }
  if (record.provider === 'antigravity' && settings.antigravityChatNaming === true) {
    return true
  }
  return (
    hasModelChoice(settings) ||
    (!!recipe &&
      (!!recipe.agentId ||
        !!recipe.agentArgs?.trim() ||
        (recipe.commandInputTemplate !== undefined &&
          recipe.commandInputTemplate.trim() !==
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
