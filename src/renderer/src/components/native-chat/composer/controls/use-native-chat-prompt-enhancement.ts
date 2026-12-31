import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useAppStoreKey, subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { selectFrontTab } from '@/store/slices/tabs/active-tab-selection'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { supportsPromptEnhancement } from '../../../../../../shared/source-control/ai/generation/commit-message-agent-spec'
import {
  PROMPT_ENHANCEMENT_MAX_LENGTH,
  PROMPT_ENHANCEMENT_SETTINGS_SECTION
} from '../../../../../../shared/native-chat/input/composer/native-chat-prompt-enhancement'
import {
  readNativeChatComposerDraft,
  subscribeToNativeChatComposerDraft
} from '@/store/native-chat/drafts/native-chat-composer-draft-store'
import type { NativeChatComposerInput } from '../editor/native-chat-composer-input'
import type { NativeChatPromptRewriteUndo } from '../editor/native-chat-prompt-rewrite'
import {
  nativeChatNoticeFromError,
  type NativeChatComposerNotice
} from './native-chat-composer-notice'

export type NativeChatPromptEnhancementAction = {
  state: 'setup' | 'ready' | 'pending' | 'restore'
  onClick: () => void
}

function openEnhancementSettings(): void {
  const { openSettingsTarget, openSettingsPage } = useAppStore.getState()
  openSettingsTarget({
    pane: 'chat',
    repoId: null,
    hostScope: { kind: 'local' },
    sectionId: PROMPT_ENHANCEMENT_SETTINGS_SECTION
  })
  openSettingsPage()
}

// Always release draft subscriptions, even if applying or reporting a result throws.
async function runPromptEnhancementWithCleanup(run: () => Promise<void>, stop: () => void) {
  try {
    await run()
  } finally {
    stop()
  }
}

export function useNativeChatPromptEnhancement({
  enabled,
  sendPending,
  scopeKey,
  draft,
  inputRef
}: {
  enabled: boolean
  sendPending?: boolean
  scopeKey: string
  draft: string
  inputRef: RefObject<NativeChatComposerInput | null>
}): {
  action: NativeChatPromptEnhancementAction | undefined
  notice: NativeChatComposerNotice | null
} {
  const t = useTranslate()
  const enhance = window.api?.nativeChat?.enhancePrompt
  const selectedAgent = useAppStoreKey(
    'settings',
    (settings) => settings?.sourceControlAi?.actions?.promptEnhancement?.agentId
  )
  const configured = Boolean(selectedAgent && supportsPromptEnhancement(selectedAgent))
  const [pending, setPending] = useState(false)
  const [undo, setUndo] = useState<{ scopeKey: string; edit: NativeChatPromptRewriteUndo } | null>(
    null
  )
  const [error, setError] = useState<{
    scopeKey: string
    draft: string
    notice: NativeChatComposerNotice
  } | null>(null)
  const endPending = useRef<(() => void) | null>(null)
  useLayoutEffect(() => () => endPending.current?.(), [enabled, scopeKey, sendPending])

  const restorable = undo?.scopeKey === scopeKey && undo.edit.isCurrent()
  const onClick = useLatestHandler(async () => {
    if (!enabled || !enhance || sendPending || endPending.current) {
      return
    }
    if (restorable) {
      undo.edit.undo()
      setUndo(null)
      return
    }
    if (!configured) {
      openEnhancementSettings()
      return
    }
    const input = inputRef.current
    const original = input?.capturePromptRewrite?.()
    if (!original?.isCurrent() || !original.text.trim()) {
      return
    }
    const report = (text: string, errorText?: string) =>
      setError({
        scopeKey,
        draft,
        notice: {
          key: 'prompt-enhancement',
          kind: 'error',
          text,
          errorText,
          onDismiss: () => setError(null)
        }
      })
    setError(null)
    if (original.text.length > PROMPT_ENHANCEMENT_MAX_LENGTH) {
      report(
        t(
          'components.native-chat.composer.promptEnhancement.tooLong',
          'Shorten the draft to enhance it.'
        )
      )
      return
    }

    // A deferred reply belongs to this draft and selection, even when the pane stays mounted.
    const initialDraft = readNativeChatComposerDraft(scopeKey)
    const stop = () => {
      if (endPending.current !== stop) {
        return
      }
      endPending.current = null
      unwatchDraft()
      unwatchSelection()
      setPending(false)
    }
    const unwatchDraft = subscribeToNativeChatComposerDraft(scopeKey, () => {
      if (readNativeChatComposerDraft(scopeKey) !== initialDraft) {
        stop()
      }
    })
    const previous = useAppStore.getState()
    const unwatchSelection = subscribeAppStoreKeys(
      [
        'activeView',
        'activeWorkspaceKey',
        'activeWorktreeId',
        'activeGroupIdByWorktree',
        'groupsByWorktree',
        'unifiedTabsByWorktree'
      ],
      () => {
        const next = useAppStore.getState()
        if (
          next.activeView !== previous.activeView ||
          next.activeWorkspaceKey !== previous.activeWorkspaceKey ||
          next.activeWorktreeId !== previous.activeWorktreeId ||
          selectFrontTab(next)?.id !== selectFrontTab(previous)?.id
        ) {
          stop()
        }
      }
    )
    endPending.current = stop
    setPending(true)

    const ownsDraft = () =>
      endPending.current === stop && inputRef.current === input && original.isCurrent()
    const failed = t(
      'components.native-chat.composer.promptEnhancement.failed',
      'Could not enhance the prompt.'
    )
    await runPromptEnhancementWithCleanup(async () => {
      try {
        const result = await enhance(original.text)
        if (!ownsDraft()) {
          return
        }
        stop()
        if (result.status === 'not-configured') {
          openEnhancementSettings()
        } else if (result.status === 'enhanced' && result.text === original.text) {
          toast.info(
            t(
              'components.native-chat.composer.promptEnhancement.unchanged',
              'Add what you want done or delivered, then try again.'
            )
          )
        } else if (result.status === 'enhanced') {
          const edit = original.apply(result.text)
          if (edit) {
            setUndo({ scopeKey, edit })
          } else {
            report(
              t(
                'components.native-chat.composer.promptEnhancement.invalid',
                'Could not apply the rewritten prompt.'
              )
            )
          }
        } else if (result.status !== 'canceled') {
          report(failed, result.status === 'failed' ? result.error : undefined)
        }
      } catch (cause) {
        if (ownsDraft()) {
          const notice = nativeChatNoticeFromError(cause, failed)
          report(notice.text, notice.errorText)
        }
      }
    }, stop)
  })

  const state = pending ? 'pending' : restorable ? 'restore' : configured ? 'ready' : 'setup'
  const show = enabled && Boolean(enhance) && Boolean(draft.trim()) && !sendPending
  const action = useMemo<NativeChatPromptEnhancementAction | undefined>(
    () => (show ? { state, onClick } : undefined),
    [show, state, onClick]
  )
  return {
    action,
    notice: error?.scopeKey === scopeKey && error.draft === draft ? error.notice : null
  }
}
