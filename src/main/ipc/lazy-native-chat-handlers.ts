import { registerLazyIpcHandleGroup } from './lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'
import type { CommitMessageAgentEnvironmentResolvers } from '../text-generation/execution/commit-message-agent-environment'
import { abortWhenRendererGone } from './renderer-requests/renderer-lifetime-abort'
import type * as NativeChatIpc from './native-chat'
import { BACKEND_NATIVE_CHAT_IPC_INVOKE_CHANNELS } from '../../shared/backend/backend-native-chat-ipc-channels'
import type { AgentHookIpcRegistrar } from './agent-hooks/agent-hooks'
import { registerLazyIpcGroup } from './lazy-ipc-group'

export function registerLazyNativeChatHandlers(
  registrar: AgentHookIpcRegistrar
): () => Promise<void> | void {
  let disposed = false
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

  registerLazyIpcGroup(registrar, BACKEND_NATIVE_CHAT_IPC_INVOKE_CHANNELS, async (ipc) => {
    const mod = await loadModule()
    if (disposed) {
      throw new Error('Native chat IPC handlers disposed while loading')
    }
    mod.registerNativeChatHandleChannels(ipc)
  })

  const onSubscribe = (
    event: Parameters<typeof NativeChatIpc.handleNativeChatSubscribeEvent>[0],
    args: NativeChatIpc.NativeChatSubscribeArgs
  ): void => {
    if (disposed) {
      return
    }
    void loadModule()
      .then((mod) => {
        if (!disposed) {
          mod.handleNativeChatSubscribeEvent(event, args)
        }
      })
      .catch(() => undefined)
  }

  const onUnsubscribe = (
    event: Parameters<typeof NativeChatIpc.handleNativeChatSubscribeEvent>[0],
    args: { subscriptionId?: string }
  ): void => {
    if (!loadedModule || typeof args?.subscriptionId !== 'string') {
      return
    }
    const senderId = event.sender.id
    const subscriptionId = args.subscriptionId
    void loadedModule
      .then((mod) => {
        mod.teardownSubscription(senderId, subscriptionId)
      })
      .catch(() => undefined)
  }

  registrar.on('nativeChat:subscribe', onSubscribe)
  registrar.on('nativeChat:unsubscribe', onUnsubscribe)

  return () => {
    if (disposed) {
      return
    }
    disposed = true
    for (const channel of BACKEND_NATIVE_CHAT_IPC_INVOKE_CHANNELS) {
      registrar.removeHandler?.(channel)
    }
    registrar.removeListener?.('nativeChat:subscribe', onSubscribe)
    registrar.removeListener?.('nativeChat:unsubscribe', onUnsubscribe)
    if (!loadedModule) {
      return
    }
    return loadedModule.then((mod) => mod.teardownAllSubscriptions()).catch(() => undefined)
  }
}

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
