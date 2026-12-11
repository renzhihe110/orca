import { retireStructuredAgentSessionReadOwner } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner-registry'
import {
  hasStructuredAgentSessionLaunchCancellationTombstone,
  shouldRetainStructuredAgentSessionLaunchTab
} from '@/lib/agent-session/launch/structured-agent-session-launch-registry'
import {
  structuredAgentSessionFocusOwner,
  structuredAgentSessionTargetForTab
} from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { beginStructuredAgentSessionTabClose } from '@/runtime/native-chat/tab-retirement/structured-agent-session-tab-retirement'
import { clearWebSessionFocusIntentIfMatches } from '@/runtime/web-session-tabs-sync/navigation/web-session-focus-intent'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../../shared/workspace-layout/layout-owner-switch'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import type { AppState } from '../../types'
import type { ClosedChatTab } from './recently-closed-tabs'
import { createRecentlyClosedTabPositionIndex } from './recently-closed-tab-position'
import type { TabsSlice } from './tabs-slice-contract'

export function closeChatTabOnHost(
  state: AppState,
  tab: Tab,
  opts: Parameters<TabsSlice['closeUnifiedTab']>[1]
): ClosedChatTab | undefined {
  const { worktreeId, entityId: sessionId } = tab
  const provisional =
    shouldRetainStructuredAgentSessionLaunchTab(worktreeId, sessionId) ||
    hasStructuredAgentSessionLaunchCancellationTombstone(worktreeId, sessionId)
  const target = structuredAgentSessionTargetForTab(state, tab)
  if (!tab.executionHostId || !target) {
    retireStructuredAgentSessionReadOwner(sessionId, null, tab.executionHostId ?? '')
  }
  if (!target) {
    // The view can still close even if the host for its conversation is unavailable.
    console.warn('[structured-agent-session] close found no owning host', sessionId)
    return undefined
  }
  if (provisional) {
    clearWebSessionFocusIntentIfMatches(
      structuredAgentSessionFocusOwner(target),
      worktreeId,
      `agent-session:${sessionId}`
    )
  }
  beginStructuredAgentSessionTabClose({
    target,
    worktreeId,
    sessionId,
    tabId: tab.id,
    provisional,
    layoutOwner: state,
    // Main can draw the chat again when its host refuses to close it.
    ...(ORCA_LAYOUT_OWNER_IS_MAIN &&
    target.kind === 'local' &&
    tab.agentSessionAgent &&
    isTuiAgent(tab.agentSessionAgent)
      ? { reopen: reopenHostKeptChat(worktreeId, sessionId, tab.agentSessionAgent) }
      : {})
  })
  // The draft belongs to the conversation. Record its identity only for a user-closed saved chat.
  if (
    provisional ||
    opts?.preserveAgentSession ||
    opts?.preserveWorktreeSelection ||
    opts?.recordInteraction === false ||
    opts?.recordClose === 'cleanup'
  ) {
    return undefined
  }
  return {
    sessionId,
    target,
    position: createRecentlyClosedTabPositionIndex(state, worktreeId).positionFor(
      sessionId,
      tab.id
    ),
    ...(tab.isPinned ? { isPinned: true } : {})
  }
}

function reopenHostKeptChat(worktreeId: string, sessionId: string, agent: TuiAgent): () => void {
  return () =>
    void import('@/lib/agent-session/launch/structured-agent-session-launch-surface').then(
      ({ openStructuredAgentSessionProvisionalTab }) =>
        openStructuredAgentSessionProvisionalTab({
          worktreeId,
          executionHostId: LOCAL_EXECUTION_HOST_ID,
          sessionId,
          agent,
          activate: false
        })
    )
}
