import type { BranchContext } from './worktree-agent-branch-context'
import { Collapse } from '@/components/ui/collapse'
import { useRowArchive } from '../../threads/unified/use-row-archive'
import { ThreadAgentRow } from './worktree-card-thread-row'
import React, { useCallback, useState } from 'react'
import { agentListStatusNeedsYou } from '../../../../../../shared/agent-status/presentation/agent-list-status'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import DashboardAgentRow from '@/components/dashboard/DashboardAgentRow'
import { useAgentPresentation, useWorktreeAgentRow } from './useWorktreeAgentRows'
import { isAgentRowUnvisited } from './worktree-card-agent-ack-inputs'
import { cn } from '@/lib/class-names'
import { CompactAgentExpansion } from './worktree-card-compact-agents'
import { CompactAgentRow } from './worktree-card-compact-agent-row'
import { useTranslate } from '@/i18n/use-translate'
import { opensClaudeParentConversation } from '@/lib/agent-session/navigation/claude-agent-row-view'
import { IdleChildAgentGroupRow } from './worktree-card-idle-child-agents'
import {
  sameKeys,
  type AgentChildren
} from '@/store/slices/agent-status/projection/agent-row-display-model'
import type { DashboardAgentRow as AgentRow } from '@/lib/agent-status/presentation/dashboard-agent-row'

// Keep targets under the pointer stable while eligibility and activity continue to update.
function useSendTargetOrder(keys: readonly string[], picking: boolean): readonly string[] {
  const [order, setOrder] = useState<readonly string[] | null>(null)
  if (!picking) {
    if (order) {
      setOrder(null)
    }
    return keys
  }
  const remaining = new Set(keys)
  const retained = order?.filter((key) => remaining.delete(key)) ?? []
  const next = [...retained, ...remaining]
  if (!order || !sameKeys(order, next)) {
    setOrder(next)
  }
  return next
}

// Render the same recursive branches for the full list and its compact task subset.
export const AgentBranches = React.memo(function AgentBranches({
  keysToRender,
  context,
  timerActive,
  root = false
}: {
  keysToRender: readonly string[]
  context: BranchContext
  timerActive: boolean
  root?: boolean
}) {
  const orderedKeys = useSendTargetOrder(keysToRender, Boolean(context.targets))
  return (
    <>
      {orderedKeys.map((key) => (
        <AgentBranch
          key={key}
          paneKey={key}
          context={context}
          timerActive={timerActive}
          root={root}
        />
      ))}
    </>
  )
})
const AgentBranch = React.memo(function AgentBranch({
  paneKey,
  context,
  timerActive,
  root
}: {
  paneKey: string
  context: BranchContext
  timerActive: boolean
  root: boolean
}) {
  const row = useWorktreeAgentRow(paneKey)
  const children = useAgentPresentation(
    `children\0${paneKey}`,
    useCallback((p) => p.display.children(paneKey), [paneKey])
  )
  const focusedDescendant = useAgentPresentation(
    `children\0${paneKey}`,
    useCallback(
      (p) => {
        const seen = new Set<string>()
        for (
          let key = context.focusedPaneKey;
          key && !seen.has(key);
          key = p.row(key)?.lineage?.parentPaneKey ?? null
        ) {
          if (key === paneKey) {
            return true
          }
          seen.add(key)
        }
        return false
      },
      [context.focusedPaneKey, paneKey]
    )
  )
  const acknowledgedAt = useAppStoreEntry('acknowledgedAgentsByPaneKey', paneKey) ?? 0
  const archive = useRowArchive(paneKey, Boolean(row?.entry.orchestration))
  const t = useTranslate()
  if (!row) {
    return null
  }
  const compact = context.agentActivityDisplayMode === 'compact',
    expanded = Boolean(context.targets) || context.expansion.expandedLineageParents.has(paneKey)
  const hasChildren = children.keys.length > 0,
    idleExpanded = context.expansion.expandedIdleChildGroups.has(paneKey)
  const target = context.targets
    ? (context.targets.get(paneKey) ?? {
        status: 'disabled' as const,
        disabledReason: t(
          'auto.components.sidebar.WorktreeCardAgents.agentUnavailable',
          'Agent is not available'
        )
      })
    : undefined
  const threads = root ? context.threads : undefined
  const childSignal = context.childSignals ? context.childSignals.get(paneKey) : children.signal
  const common = {
    agent: row,
    showModel: context.showAgentModels,
    isUnvisited: isAgentRowUnvisited(row, acknowledgedAt),
    onActivate: context.onActivate,
    childAgentCount: hasChildren ? children.keys.length : undefined,
    childAgentsExpanded: expanded,
    collapsedChildAgentsState: hasChildren && !expanded ? childSignal : undefined,
    onToggleChildAgents:
      hasChildren && !context.targets ? () => context.toggleLineage(paneKey) : undefined,
    isFocusedPane: paneKey === context.focusedPaneKey || (!expanded && focusedDescendant),
    sendTargetStatus: target?.status,
    sendTargetDisabledReason: target?.disabledReason,
    onSendTargetClick: context.targets ? context.onSend : undefined
  }
  const childList = (
    <AgentBranchChildren
      row={row}
      childState={children}
      context={context}
      timerActive={timerActive && expanded}
      idleExpanded={idleExpanded}
    />
  )
  const parentConversationDescription = opensClaudeParentConversation(row)
    ? t('auto.lib.claudeAgentRowView.openParentConversation', 'Open parent conversation')
    : undefined
  const childBranches = compact ? (
    <CompactAgentExpansion expanded={expanded}>
      <div className="worktree-agent-lineage-children flex flex-col gap-0.5">{childList}</div>
    </CompactAgentExpansion>
  ) : (
    <Collapse open={expanded}>
      <div className="worktree-agent-lineage-children">{childList}</div>
    </Collapse>
  )
  return (
    <div className={threads ? 'min-w-0' : compact ? cn('min-w-0', root && 'ms-2') : undefined}>
      {threads ? (
        <ThreadAgentRow
          {...common}
          look={threads}
          // The row stands for its sub-agents too, as the folder's card did.
          isFocusedPane={paneKey === context.focusedPaneKey || focusedDescendant}
          parentConversationDescription={parentConversationDescription}
          onArchive={archive.onArchive}
          archiveRunning={archive.dismissAs === 'running'}
        />
      ) : compact ? (
        <CompactAgentRow
          {...common}
          parentConversationDescription={parentConversationDescription}
          cacheTimerActive={timerActive}
          onArchive={archive.onArchive}
          archiveRunning={archive.dismissAs === 'running'}
        />
      ) : (
        <DashboardAgentRow
          {...common}
          now={context.now}
          onDismiss={archive.onArchive ?? context.onDismiss}
          dismissAs={
            archive.dismissAs === 'dismiss' && paneKey === context.homePaneKey
              ? 'none'
              : archive.dismissAs
          }
          stateDotSize="sm"
          showAttentionHighlight
          hideExpand
          hideLineageConnectors
        />
      )}
      {hasChildren ? (
        threads ? (
          <div className="ps-5 pe-1">
            <div data-compact-agent-list={compact || undefined}>{childBranches}</div>
          </div>
        ) : (
          childBranches
        )
      ) : null}
    </div>
  )
})
const AgentBranchChildren = React.memo(
  function AgentBranchChildren({
    row,
    childState: children,
    context,
    timerActive,
    idleExpanded
  }: {
    row: AgentRow
    childState: AgentChildren
    context: BranchContext
    timerActive: boolean
    idleExpanded: boolean
  }) {
    const compact = context.agentActivityDisplayMode === 'compact'
    let active = context.targets ? children.keys : children.active
    let idle = context.targets ? [] : children.idle
    // Keep idle ancestors visible while descendants are running or need user input.
    const keepVisible = (key: string): boolean => {
      const signal = context.childSignals?.get(key)
      return (
        context.runningParents?.has(key) ||
        (signal !== undefined && agentListStatusNeedsYou(signal))
      )
    }
    if (compact && idle.some(keepVisible)) {
      const remaining = new Set(idle.filter((key) => !keepVisible(key)))
      idle = remaining.size >= 2 ? [...remaining] : []
      active = idle.length ? children.keys.filter((key) => !remaining.has(key)) : children.keys
    }
    return (
      <>
        <AgentBranches keysToRender={active} context={context} timerActive={timerActive} />
        {idle.length > 0 ? (
          <>
            <IdleChildAgentGroupRow
              count={idle.length}
              expanded={idleExpanded}
              onToggle={() => context.toggleIdle(row.paneKey)}
              layout={compact ? 'compact' : 'full'}
              ariaLevel={(row.lineage?.depth ?? 0) + 2}
            />
            {compact ? (
              <CompactAgentExpansion expanded={idleExpanded}>
                <AgentBranches
                  keysToRender={idle}
                  context={context}
                  timerActive={timerActive && idleExpanded}
                />
              </CompactAgentExpansion>
            ) : (
              <Collapse open={idleExpanded}>
                <AgentBranches
                  keysToRender={idle}
                  context={context}
                  timerActive={timerActive && idleExpanded}
                />
              </Collapse>
            )}
          </>
        ) : null}
      </>
    )
  },
  (before, after) =>
    before.row.paneKey === after.row.paneKey &&
    before.row.lineage === after.row.lineage &&
    before.childState === after.childState &&
    before.context === after.context &&
    before.timerActive === after.timerActive &&
    before.idleExpanded === after.idleExpanded
)
