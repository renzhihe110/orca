import type { StateCreator } from 'zustand'
import type { AppState } from '../../types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ChatReopenFocus } from '@/lib/agent-session/open/reopen-closed-structured-session'
import type { RecentlyClosedTabPosition } from './recently-closed-tab-position'

export type RecentlyClosedTabKind = 'terminal' | 'browser' | 'editor'

export type ClosedChatTab = {
  sessionId: string
  target: RuntimeClientTarget
  position?: RecentlyClosedTabPosition
  isPinned?: true
}
type RecentlyClosedTab = RecentlyClosedTabKind | ClosedChatTab

// Legacy snapshot kinds can outlive their per-type stacks; chat entries carry their own identity.
const MAX_RECENT_CLOSED_TABS = 30

export function pushRecentlyClosedTabKind(
  map: Record<string, RecentlyClosedTab[]> | undefined,
  worktreeId: string,
  entry: RecentlyClosedTab,
  count = 1
): Record<string, RecentlyClosedTab[]> {
  // No-op pushes preserve identity for unrelated subscribers, like closeTab unread maps.
  if (count <= 0) {
    return map ?? {}
  }
  // Thousands of close-all entries beyond history cap cannot affect reopen order.
  const retainedCount = Math.min(count, MAX_RECENT_CLOSED_TABS)
  return {
    ...map,
    [worktreeId]: [
      ...Array.from({ length: retainedCount }, () => entry),
      ...(map?.[worktreeId] ?? [])
    ].slice(0, MAX_RECENT_CLOSED_TABS)
  }
}

export type RecentlyClosedTabsSlice = {
  /** Newest-first close order across all restorable tabs in the workspace. */
  recentlyClosedTabKindsByWorktree: Record<string, RecentlyClosedTab[]>
  reopenClosedTab: (worktreeId: string, focus?: ChatReopenFocus) => boolean | Promise<boolean>
}

export const createRecentlyClosedTabsSlice: StateCreator<
  AppState,
  [],
  [],
  RecentlyClosedTabsSlice
> = (set, get) => ({
  recentlyClosedTabKindsByWorktree: {},

  reopenClosedTab: (worktreeId, focus) => {
    // Kind entries can outlive tighter/deduped snapshots; skip drained kinds, bounded by one shift per entry.
    for (;;) {
      const stack = get().recentlyClosedTabKindsByWorktree[worktreeId] ?? []
      const entry = stack[0]
      if (!entry) {
        return false
      }
      if (typeof entry !== 'string') {
        return import('@/lib/agent-session/open/reopen-closed-structured-session').then(
          async ({ reopenRecentlyClosedChat }) => {
            const outcome = await reopenRecentlyClosedChat(worktreeId, entry, focus)
            if (outcome === 'superseded') {
              return false
            }
            // Leave the record available on errors and remove only this entry if other tabs closed while waiting.
            set((s) => {
              const current = s.recentlyClosedTabKindsByWorktree[worktreeId]
              return current?.includes(entry)
                ? {
                    recentlyClosedTabKindsByWorktree: {
                      ...s.recentlyClosedTabKindsByWorktree,
                      [worktreeId]: current.filter((item) => item !== entry)
                    }
                  }
                : s
            })
            return outcome === 'reopened' || get().reopenClosedTab(worktreeId, focus)
          }
        )
      }
      set((s) => ({
        recentlyClosedTabKindsByWorktree: {
          ...s.recentlyClosedTabKindsByWorktree,
          [worktreeId]: stack.slice(1)
        }
      }))
      const reopened =
        entry === 'terminal'
          ? get().reopenClosedTerminalTab(worktreeId)
          : entry === 'browser'
            ? get().reopenClosedBrowserTab(worktreeId) !== null
            : get().reopenClosedEditorTab(worktreeId)
      if (reopened) {
        return true
      }
    }
  }
})
