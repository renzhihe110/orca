import type { AppState } from '@/store/types'
import { selectActivityInboxEnabled } from '@/lib/activity-center-enabled'
import {
  selectBotsRailVisible,
  selectSidebarListBody,
  selectWorkspaceListOpen
} from './app-rail-layout'

// The rail re-reads this on every store write; a primitive bit set avoids allocating in the selector.
const WORKSPACES_ACTIVE = 1
const ACTIVITY_ACTIVE = 2
const LIST_SHOWS_ACTIVITY = 4
const ACTIVITY_INBOX = 8
const BOTS_ACTIVE = 16
const LIST_SHOWS_BOTS = 32
const BOTS_RAIL_VISIBLE = 64

export function selectRailListState(
  state: Pick<AppState, 'activeView'> & Parameters<typeof selectSidebarListBody>[0]
): number {
  const inbox = selectActivityInboxEnabled(state)
  const terminal = state.activeView === 'terminal'
  const bits = (inbox ? ACTIVITY_INBOX : 0) | (selectBotsRailVisible(state) ? BOTS_RAIL_VISIBLE : 0)
  switch (selectSidebarListBody(state)) {
    case 'agents':
      return bits | LIST_SHOWS_ACTIVITY | (terminal && inbox ? ACTIVITY_ACTIVE : 0)
    case 'bots':
      return bits | LIST_SHOWS_BOTS | (terminal ? BOTS_ACTIVE : 0)
    case 'workspaces':
      return bits | (terminal ? WORKSPACES_ACTIVE : 0)
  }
}

export type RailListState = {
  workspacesActive: boolean
  activityActive: boolean
  botsActive: boolean
  listShowsWorkspaces: boolean
  listShowsBots: boolean
  /** The rail shows Activity (app rail and Activity Center on). */
  activityInbox: boolean
  botsRailVisible: boolean
}

export function decodeRailListState(bits: number): RailListState {
  return {
    workspacesActive: (bits & WORKSPACES_ACTIVE) !== 0,
    activityActive: (bits & ACTIVITY_ACTIVE) !== 0,
    botsActive: (bits & BOTS_ACTIVE) !== 0,
    listShowsWorkspaces: (bits & (LIST_SHOWS_ACTIVITY | LIST_SHOWS_BOTS)) === 0,
    listShowsBots: (bits & LIST_SHOWS_BOTS) !== 0,
    activityInbox: (bits & ACTIVITY_INBOX) !== 0,
    botsRailVisible: (bits & BOTS_RAIL_VISIBLE) !== 0
  }
}

/**
 * Store-side twin of the rail's Reveal current visibility for lists that can reveal a workspace.
 */
export function selectRevealCurrentShown(
  state: Parameters<typeof selectRailListState>[0] & Parameters<typeof selectWorkspaceListOpen>[0]
): boolean {
  return (
    (selectRailListState(state) & (WORKSPACES_ACTIVE | BOTS_ACTIVE)) !== 0 &&
    selectWorkspaceListOpen(state)
  )
}
