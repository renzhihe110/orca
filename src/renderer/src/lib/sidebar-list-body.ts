import type { GlobalSettings } from '#shared/settings/global-settings-types'
import type { UISlice } from '@/store/slices/ui/ui-slice-contract'
import type { AppRailIntroStage } from '@/store/slices/ui/ui-slice-contract-contextual'
import { isMainWindow } from './workspace/ownership/window-ownership-identity'
import { selectBotsListed } from './sidebar-section-visibility'

// Every field is required so a reader that lists its store keys cannot leave one out.
export type AppRailOnState = {
  settings: Pick<GlobalSettings, 'experimentalAppRail' | 'appRailAutoHide'> | null
  appRailIntroStage: AppRailIntroStage | null
}

/** The rail is on: saved, or shown by the intro's preview without saving the setting. */
export function isAppRailOn(state: AppRailOnState): boolean {
  return state.settings?.experimentalAppRail === true || state.appRailIntroStage === 'preview'
}

export function selectAppRailVisible(state: AppRailOnState): boolean {
  // Set windows (project and bot) keep a scoped sidebar without the app-wide navigation rail.
  return isMainWindow() && isAppRailOn(state)
}

export function selectBotsRailVisible(
  state: AppRailOnState & Parameters<typeof selectBotsListed>[0]
): boolean {
  return selectAppRailVisible(state) && selectBotsListed(state)
}

type SidebarListState = AppRailOnState &
  Parameters<typeof selectBotsListed>[0] &
  Pick<UISlice, 'sidebarBody'>

export function selectSidebarListBody(state: SidebarListState): UISlice['sidebarBody'] {
  const body = state.sidebarBody ?? 'workspaces'
  // A settings or team-policy change can remove the selected Bots entry mid-session.
  return body === 'bots' && !selectBotsRailVisible(state) ? 'workspaces' : body
}

export function selectSidebarShowsBots(state: SidebarListState): boolean {
  const body = selectSidebarListBody(state)
  return (
    body === 'bots' ||
    (body === 'workspaces' && !selectAppRailVisible(state) && selectBotsListed(state))
  )
}
