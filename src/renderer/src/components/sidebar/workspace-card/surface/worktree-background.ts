import { useCallback, useSyncExternalStore } from 'react'
import type { Worktree } from '#shared/worktree/types'
import { parseWorkspaceKey } from '#shared/workspace/identity/workspace-scope'
import { MENU_COLORS } from '@/components/ui/menu-colors'
import { useAppStoreKey } from '@/store/use-app-store-keys'

const DEFAULT_OPACITY = 15
const CHANGE_EVENT = 'orca:worktree-background'

// A checkout can move or be replaced at the same path. Folder IDs are already durable.
function backgroundKey(profile: string | null | undefined, worktree: Worktree): string {
  const scope = parseWorkspaceKey(worktree.id)
  const instance = worktree.identity?.instanceId ?? worktree.instanceId
  const identity = JSON.stringify([
    profile,
    worktree.runtimeOwnerEnvironmentId,
    worktree.hostId ?? worktree.identity?.executionHostId,
    scope?.type === 'folder'
      ? ['folder', scope.folderWorkspaceId]
      : instance
        ? ['instance', instance]
        : ['worktree', worktree.id]
  ])
  return `orca.worktreeBackground.v1.${identity}`
}

function readBackground(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function useWorktreeBackground(worktree: Worktree) {
  const key = backgroundKey(useAppStoreKey('activeOrcaProfileId'), worktree)
  const subscribe = useCallback(
    (notify: () => void) => {
      // Storage events only reach other windows. The menu and its card also share one window.
      function changed(event: StorageEvent): void {
        if (event.key === key || event.key === null) {
          notify()
        }
      }
      window.addEventListener('storage', changed)
      window.addEventListener(CHANGE_EVENT + key, notify)
      return () => {
        window.removeEventListener('storage', changed)
        window.removeEventListener(CHANGE_EVENT + key, notify)
      }
    },
    [key]
  )
  const raw = useSyncExternalStore(
    subscribe,
    () => readBackground(key),
    () => null
  )
  const [swatch, percent] = raw?.split(':') ?? []
  const color = MENU_COLORS.find((entry) => entry.value === swatch)?.value ?? null
  const amount = Number(percent)
  const opacity =
    color && Number.isInteger(amount) && amount >= 0 && amount <= 100 ? amount : DEFAULT_OPACITY

  function save(nextColor: string | null, nextOpacity = opacity): void {
    try {
      if (nextColor) {
        window.localStorage.setItem(key, `${nextColor}:${nextOpacity}`)
      } else {
        window.localStorage.removeItem(key)
      }
      window.dispatchEvent(new Event(CHANGE_EVENT + key))
    } catch (error) {
      console.warn('Could not save workspace background', error)
    }
  }
  return { color, opacity, save }
}
