import { useCallback, useEffect, useRef } from 'react'
import { useAppStore } from '@/store/index'
import type { UISlice } from '@/store/slices/ui/ui-slice-contract'
import {
  selectBotsRailVisible,
  selectSidebarListBody,
  selectWorkspaceListOpen
} from '@/components/app-rail/app-rail-layout'
import { readSidebarRevealTarget } from '@/components/sidebar/sidebar-reveal-target-state'
import {
  SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT,
  type ScrollToCurrentWorkspaceRevealRequestDetail
} from '@/lib/workspace/navigation/scroll-to-current-workspace-status'

/** Show the list that owns a reveal target and replay the request after its listener mounts. */
export function useWorkspaceRevealBodyRedirect(sidebarBody: UISlice['sidebarBody']): () => void {
  const pending = useRef<{
    body: 'bots' | 'workspaces'
    detail: ScrollToCurrentWorkspaceRevealRequestDetail | null | undefined
  } | null>(null)
  const replay = useCallback((body: 'bots' | 'workspaces') => {
    const request = pending.current
    if (request?.body !== body) {
      return
    }
    pending.current = null
    window.dispatchEvent(
      new CustomEvent(SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT, { detail: request.detail })
    )
  }, [])

  useEffect(() => {
    const onRequest = (
      event: WindowEventMap[typeof SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT]
    ): void => {
      const state = useAppStore.getState()
      const { detail } = event
      if (!selectWorkspaceListOpen(state) || detail?.highlight === false) {
        return
      }
      const body =
        detail?.target?.type !== 'sidebar-row' &&
        selectBotsRailVisible(state) &&
        readSidebarRevealTarget().section === 'bots'
          ? 'bots'
          : 'workspaces'
      if (selectSidebarListBody(state) !== body) {
        pending.current = { body, detail }
        state.setSidebarBody(body)
      }
    }
    window.addEventListener(SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT, onRequest)
    return () => {
      window.removeEventListener(SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT, onRequest)
    }
  }, [])

  useEffect(() => {
    if (pending.current?.body !== sidebarBody) {
      pending.current = null
    }
    if (sidebarBody === 'workspaces') {
      replay('workspaces')
    }
  }, [replay, sidebarBody])

  // Bots loads through Suspense, so the list itself signals when its reveal listener is ready.
  return useCallback(() => replay('bots'), [replay])
}
