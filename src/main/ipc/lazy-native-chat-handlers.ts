import { ipcMain } from 'electron'
import type * as NativeChatIpc from './native-chat'
import { registerLazyIpcHandleGroup } from './lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'
import type { CommitMessageAgentEnvironmentResolvers } from '../text-generation/execution/commit-message-agent-environment'
import { abortWhenRendererGone } from './renderer-requests/renderer-lifetime-abort'

const NATIVE_CHAT_HANDLE_CHANNELS = [
  'nativeChat:readSession',
  'nativeChat:resolveGrokTranscriptPath',
  'nativeChat:conversationNameFailureOutput'
] as const

export function registerLazyNativeChatHandlers(
  store: Store,
  agentEnv?: CommitMessageAgentEnvironmentResolvers
): void {
  let loadedModule: Promise<typeof NativeChatIpc> | null = null
  const loadModule = (): Promise<typeof NativeChatIpc> => {
    if (!loadedModule) {
      loadedModule = import('./native-chat').catch((error: unknown) => {
        loadedModule = null
        throw error
      })
    }
    return loadedModule
  }

  registerLazyIpcHandleGroup(NATIVE_CHAT_HANDLE_CHANNELS, async (ipc) => {
    const mod = await loadModule()
    mod.registerNativeChatHandleChannels(ipc)
  })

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

  ipcMain.on('nativeChat:subscribe', (event, args: NativeChatIpc.NativeChatSubscribeArgs) => {
    void loadModule()
      .then((mod) => {
        mod.handleNativeChatSubscribeEvent(event, args)
      })
      .catch(() => undefined)
  })

  ipcMain.on('nativeChat:unsubscribe', (event, args: { subscriptionId: string }) => {
    if (!loadedModule) {
      return
    }
    const senderId = event.sender.id
    void loadedModule
      .then((mod) => {
        mod.teardownSubscription(senderId, args.subscriptionId)
      })
      .catch(() => undefined)
  })
}
