import { pendingStructuredAgentSessionTabRetirement } from '@/runtime/native-chat/tab-retirement/structured-agent-session-host-tab-retirement'
import { sendLayoutCommandToOwner } from '@/runtime/workspace-layout/commands/layout-owner-command'
import { useAppStore } from '@/store'
import type { ClosedChatTab } from '@/store/slices/tabs/recently-closed-tabs'
import { restoreRecentlyClosedTabPosition } from '@/store/slices/tabs/recently-closed-tab-position'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../../shared/workspace-layout/layout-owner-switch'
import { activateStructuredAgentSessionTab } from '../structured-agent-session-tab-activation'
import type { ChatOpenIntent } from './chat-open-intent'
import { chatOpenUnavailableText } from './chat-open-failure-toast'
import { openDesktopStructuredSessionInteraction } from './open-existing-structured-session'

export type ChatReopenFocus = Pick<ChatOpenIntent, 'navigate'> & {
  current: (sessionId: string) => boolean
}

export async function reopenRecentlyClosedChat(
  worktreeId: string,
  closed: ClosedChatTab,
  focus?: ChatReopenFocus
): Promise<'reopened' | 'gone' | 'superseded'> {
  const { sessionId, target } = closed
  const current = () => focus?.current(sessionId) !== false
  // An immediate undo must finish the old host close before publishing the saved conversation again.
  await pendingStructuredAgentSessionTabRetirement(target, worktreeId, sessionId)
  if (!current()) {
    return 'superseded'
  }
  const result = await openDesktopStructuredSessionInteraction(
    { kind: 'history', structuredSession: { workspaceId: worktreeId, sessionId } },
    {
      target,
      ...(focus ? { current } : {}),
      activate: async (tab, opened) => {
        if (opened.worktreeId === worktreeId) {
          await restoreClosedChatPlacement(worktreeId, tab.id, closed)
        }
        if (!current()) {
          return false
        }
        const show = () =>
          activateStructuredAgentSessionTab({
            worktreeId: opened.worktreeId,
            tabId: tab.id,
            target
          })
        return focus ? focus.navigate(show) : show()
      },
      present: () => {}
    }
  )
  if (result.kind === 'opened') {
    return 'reopened'
  }
  if (result.kind === 'superseded') {
    return 'superseded'
  }
  if (
    result.kind === 'failed' &&
    (result.failure.reason === 'gone' || result.failure.reason === 'workspace-missing')
  ) {
    return 'gone'
  }
  throw new Error(chatOpenUnavailableText.openFailed())
}

/** Restore placement before selecting the chat so the original split takes focus only once. */
async function restoreClosedChatPlacement(
  worktreeId: string,
  tabId: string,
  closed: ClosedChatTab
): Promise<void> {
  const state = useAppStore.getState()
  const tab = state.unifiedTabsByWorktree[worktreeId]?.find((candidate) => candidate.id === tabId)
  if (!tab || (!closed.position && !closed.isPinned)) {
    return
  }
  const groups = state.groupsByWorktree[worktreeId] ?? []
  const original = groups.find((group) => group.id === closed.position?.groupId)
  const group = original ?? groups.find((candidate) => candidate.id === tab.groupId)
  if (!group) {
    return
  }
  const position = original ? closed.position : undefined
  const index = position?.groupIndex ?? Math.max(0, group.tabOrder.indexOf(tabId))
  const placeHere = (): void => {
    const latest = useAppStore.getState()
    latest.moveUnifiedTabToGroup(tabId, group.id, { index, recordInteraction: false })
    if (closed.isPinned) {
      latest.pinTab(tabId, { recordInteraction: false, layoutOwnerHandled: true })
    }
    restoreRecentlyClosedTabPosition(useAppStore.getState, worktreeId, closed.sessionId, position, {
      layoutOwnerHandled: true
    })
  }
  if (!ORCA_LAYOUT_OWNER_IS_MAIN) {
    placeHere()
    return
  }
  await new Promise<void>((resolve) => {
    const fallback = (): void => {
      placeHere()
      resolve()
    }
    if (
      !sendLayoutCommandToOwner(
        worktreeId,
        {
          type: 'moveTab',
          tabId,
          toGroupId: group.id,
          index,
          ...(closed.isPinned ? { isPinned: true } : {})
        },
        { apply: () => resolve(), asToday: fallback, refused: () => resolve() }
      )
    ) {
      fallback()
    }
  })
}
