import { isViewEntry } from '@/store/slices/ui/workspace-navigation-history'
import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { runtimeEnvironmentIdForWorkspaceOwner } from '@/lib/workspace/ownership/resolve-owner'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../../shared/workspace-layout/layout-owner-switch'
import { showClientCreationActionError } from '@/lib/workspace/creation/surface-policy/client-creation-action-error'
import { watchChatOpenIntent } from '@/lib/agent-session/open/chat-open-intent'
import { watchChatOpenPickFence } from '@/lib/agent-session/open/chat-open-still-wanted'
import type { ChatReopenFocus } from '@/lib/agent-session/open/reopen-closed-structured-session'
import type { AppState } from '@/store/types'

const reopeningWorkspaces = new Set<string>()

function reopenServerEnvironment(state: AppState, worktreeId: string): string | undefined {
  const owner = ORCA_LAYOUT_OWNER_IS_MAIN
    ? runtimeEnvironmentIdForWorkspaceOwner(state, { workspaceId: worktreeId })
    : null
  return owner?.kind === 'resolved' ? owner.environmentId?.trim() : undefined
}

export function canReopenClosedWorkspaceTab(state: AppState, worktreeId: string): boolean {
  return Boolean(
    state.recentlyClosedTabKindsByWorktree[worktreeId]?.length ||
    reopenServerEnvironment(state, worktreeId)
  )
}

export async function reopenClosedWorkspaceTab(activeWorktreeId: string | null): Promise<void> {
  const state = useAppStore.getState()
  // Closing the last tab lands on welcome without discarding the workspace navigation entry.
  const previous = state.worktreeNavHistory[state.worktreeNavHistoryIndex]
  const worktreeId =
    activeWorktreeId ?? (typeof previous === 'string' && !isViewEntry(previous) ? previous : null)
  if (!worktreeId || reopeningWorkspaces.has(worktreeId)) {
    return
  }
  reopeningWorkspaces.add(worktreeId)
  // Capture the tab pick before loading the reopen action or waiting for its host.
  const intent = watchChatOpenIntent()
  const pickFence = watchChatOpenPickFence({ worktreeId })
  const focus: ChatReopenFocus = {
    current: (sessionId) => {
      pickFence.setSessionId(sessionId)
      return !intent.moved() && pickFence.stillWanted()
    },
    navigate: intent.navigate
  }
  try {
    // A paired server may own the close history; older hosts still use the window's stack.
    const environmentId = reopenServerEnvironment(state, worktreeId)
    const serverResult = environmentId
      ? await import('@/runtime/web-session-tabs-sync/actions/web-runtime-closed-tab-reopen').then(
          ({ reopenServerClosedTab }) => reopenServerClosedTab(environmentId, worktreeId, focus)
        )
      : 'unsupported'
    const reopened =
      serverResult === 'reopened' ||
      (serverResult === 'unsupported' &&
        (await useAppStore.getState().reopenClosedTab(worktreeId, focus)))
    const latest = useAppStore.getState()
    if (
      reopened &&
      !activeWorktreeId &&
      !latest.activeWorktreeId &&
      latest.activeView === state.activeView &&
      !intent.moved()
    ) {
      activateAndRevealWorkspace(worktreeId, { navigationIntent: 'user-open' })
    }
  } catch (error) {
    showClientCreationActionError(error)
  } finally {
    pickFence.stop()
    intent.stop()
    reopeningWorkspaces.delete(worktreeId)
  }
}
