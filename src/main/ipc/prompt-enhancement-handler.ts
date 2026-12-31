import { registerLazyIpcHandleGroup } from './lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'
import type { CommitMessageAgentEnvironmentResolvers } from '../text-generation/execution/commit-message-agent-environment'
import { abortWhenRendererGone } from './renderer-requests/renderer-lifetime-abort'

// Prompt generation uses the desktop profile independently of transcript ownership.
export function registerPromptEnhancementHandler(
  store: Store,
  agentEnv?: CommitMessageAgentEnvironmentResolvers
): void {
  registerLazyIpcHandleGroup(['nativeChat:enhancePrompt'], async (ipc) => {
    const { generatePromptEnhancement } =
      await import('../text-generation/requests/prompt-enhancement-generation-request')
    ipc.handle('nativeChat:enhancePrompt', async (event, text: unknown) => {
      const lifetime = abortWhenRendererGone(event.sender)
      try {
        return await generatePromptEnhancement(text, store.getSettings(), agentEnv, lifetime.signal)
      } finally {
        lifetime.dispose()
      }
    })
  })
}
