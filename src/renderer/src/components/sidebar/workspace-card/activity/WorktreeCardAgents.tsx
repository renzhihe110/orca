import type { BranchContext } from './worktree-agent-branch-context'
import React, { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { appStoreActions } from '@/store/actions'
import { ChevronUp, Ellipsis } from 'lucide-react'
import type { AgentDotState } from '@/components/agent/status/AgentStateDot'
import { shallow } from '@/store/shallow'
import { SUMMARY_STATE_ORDER } from '@/lib/agent-status/presentation/agent-summary-state-order'
import { Button } from '@/components/ui/button'
import type { AgentStatusProjection } from '@/store/slices/agent-status/projection/agent-status-projection'
import { resolveRowProgramStatus } from '@/lib/program-status/agent-row-presentation'
import { agentRowDisplayDotState } from '../../../../../../shared/agent-row-dot-state'
import { taskActivityTime } from '@/lib/workspace/activity/worktree-title-derived-agent-rows'
import { useNow } from '@/lib/window-activity/use-now'
import { useAgentPresentation } from './useWorktreeAgentRows'
import { useHostRootKeys } from './use-worktree-agent-host-roots'
import { useUnarchivedAgentKeys } from '../../threads/unified/unarchived-agent-rows'
import { KeyedSummary } from './worktree-card-agent-keyed-summary'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { useWorktreeAgentDisplay } from './use-worktree-agent-display'
import { cn } from '@/lib/class-names'
import { useFocusedAgentPaneKey } from './focused-agent-row-highlight'
import { CompactAgentExpansion } from './worktree-card-compact-agents'
import type { ThreadRowLook } from './worktree-card-thread-row'
import { revealCompactAgentCard } from '../../worktree-list/navigation/worktree-sidebar-reveal'
import { useWorktreeAgentExpansionState } from './worktree-card-agents-expansion-state'
import { useTranslate } from '@/i18n/use-translate'
import { useWorktreeAgentActivation } from '@/lib/agent-session/open/use-worktree-agent-activation'
import {
  useIsWorktreePickingSendTarget,
  useWorktreeAgentSendTargets
} from './use-worktree-agent-send-targets'
import { closeAgentRow } from './close-agent-row'
import { useBotForChatTab } from '@/lib/bots/workspaces/bot-workspace'
import { workspaceHomeSessionId } from '#shared/bots/work/workspace-agent-resolution'
import { chatPaneKey } from '#shared/agent-session/view/structured-agent-session-projection'
import { AgentBranches } from './worktree-card-agent-branches'

const stopBubble = (event: React.SyntheticEvent) => event.stopPropagation()
type Props = {
  worktreeId: string
  /** The card's host; local and remote copies can share a workspace ID, so activation must name it. */
  executionHostId?: ExecutionHostId
  /** Fold compact agents behind the mark stack in the details row. */
  newCardStyle?: boolean
  className?: string
}

export default React.memo(function WorktreeCardAgents({
  worktreeId,
  executionHostId,
  newCardStyle = false,
  className
}: Props) {
  const { roots, hostFiltered } = useCardAgentRoots(worktreeId, executionHostId)
  return roots.length ? (
    <WorktreeCardAgentsGate
      worktreeId={worktreeId}
      executionHostId={executionHostId}
      newCardStyle={newCardStyle}
      roots={roots}
      hostFiltered={hostFiltered}
      className={className}
    />
  ) : null
})

/** The agents a card lists, without the ones they started. */
export function useCardAgentRoots(worktreeId: string, executionHostId?: ExecutionHostId) {
  const allRoots = useAgentPresentation(
    `roots\0${worktreeId}`,
    useCallback((p) => p.display.roots(worktreeId), [worktreeId])
  )
  const roots = useUnarchivedAgentKeys(
    worktreeId,
    useHostRootKeys(worktreeId, executionHostId, allRoots)
  )
  return { roots, hostFiltered: roots !== allRoots }
}

/** The same agents as cards of their own, for a shared folder that has no card. */
export function ThreadAgentRows({
  look,
  roots
}: {
  look: ThreadRowLook
  roots: readonly string[]
}): React.JSX.Element {
  const { id, hostId } = look.card.worktree
  return (
    <WorktreeCardAgentsBody
      worktreeId={id}
      executionHostId={hostId}
      display={useWorktreeAgentDisplay()}
      expansion={useWorktreeAgentExpansionState(id, hostId)}
      roots={roots}
      hostFiltered={false}
      threads={look}
    />
  )
}

function WorktreeCardAgentsGate({
  worktreeId,
  executionHostId,
  newCardStyle = false,
  roots,
  hostFiltered,
  className
}: Props & { roots: readonly string[]; hostFiltered: boolean }) {
  const display = useWorktreeAgentDisplay()
  const compact = display.agentActivityDisplayMode === 'compact'
  const expansion = useWorktreeAgentExpansionState(worktreeId, executionHostId)
  const pickingSendTarget = useIsWorktreePickingSendTarget(worktreeId, newCardStyle && compact)
  const foldedInNewStyle =
    newCardStyle && compact && !pickingSendTarget && !expansion.compactRootListExpanded
  const rootRef = useRef<HTMLDivElement | null>(null)
  const previousExpanded = useRef(expansion.compactRootListExpanded)
  useLayoutEffect(() => {
    const wasExpanded = previousExpanded.current
    previousExpanded.current = expansion.compactRootListExpanded
    if (!wasExpanded && expansion.compactRootListExpanded && compact) {
      // Defer reveal one frame to avoid synchronous sidebar layout during the opening animation.
      const handle = requestAnimationFrame(() => revealCompactAgentCard(rootRef.current))
      return () => cancelAnimationFrame(handle)
    }
    return undefined
  }, [compact, expansion.compactRootListExpanded])
  if (foldedInNewStyle) {
    return null
  }
  return (
    <WorktreeCardAgentsBody
      worktreeId={worktreeId}
      executionHostId={executionHostId}
      newCardStyle={newCardStyle}
      display={display}
      expansion={expansion}
      rootRef={rootRef}
      roots={roots}
      hostFiltered={hostFiltered}
      className={className}
    />
  )
}

function WorktreeCardAgentsBody({
  worktreeId,
  executionHostId,
  newCardStyle = false,
  display,
  expansion,
  rootRef,
  roots,
  hostFiltered,
  threads,
  className
}: Props & {
  display: ReturnType<typeof useWorktreeAgentDisplay>
  expansion: ReturnType<typeof useWorktreeAgentExpansionState>
  rootRef?: React.RefObject<HTMLDivElement | null>
  roots: readonly string[]
  hostFiltered: boolean
  threads?: ThreadRowLook
}) {
  const t = useTranslate()
  const focusedPaneKey = useFocusedAgentPaneKey(worktreeId)
  const homeSessionId = workspaceHomeSessionId(
    useBotForChatTab(worktreeId, executionHostId),
    worktreeId
  )
  const homePaneKey = homeSessionId ? chatPaneKey(homeSessionId) : null
  const onActivate = useWorktreeAgentActivation(worktreeId, executionHostId)
  const { sendPromptToSidebarAgentTarget: send } = appStoreActions
  const targets = useWorktreeAgentSendTargets(worktreeId)
  const onSend = useCallback(
    (key: string) => {
      void send(key)
    },
    [send]
  )
  const { toggleLineageParent: toggleLineage, toggleIdleChildGroup: toggleIdle } = expansion
  const compact = display.agentActivityDisplayMode === 'compact'
  const now = useNow(30_000, !compact)
  const context = useMemo(
    () => ({
      worktreeId,
      agentActivityDisplayMode: display.agentActivityDisplayMode,
      showAgentModels: display.showAgentModels,
      expansion,
      focusedPaneKey,
      homePaneKey,
      onActivate,
      onDismiss: (paneKey: string) => closeAgentRow(worktreeId, paneKey),
      targets,
      onSend,
      toggleLineage,
      toggleIdle,
      now,
      threads
    }),
    [
      worktreeId,
      display.agentActivityDisplayMode,
      display.showAgentModels,
      expansion,
      focusedPaneKey,
      homePaneKey,
      onActivate,
      targets,
      onSend,
      toggleLineage,
      toggleIdle,
      now,
      threads
    ]
  )
  const summary = !threads && !newCardStyle && compact && roots.length > 1 && !targets
  const branches =
    !threads && compact ? (
      <CompactTaskList
        roots={roots}
        context={context}
        timerActive={!summary || expansion.compactRootListExpanded}
      />
    ) : (
      <AgentBranches keysToRender={roots} context={context} timerActive root />
    )
  return (
    <div
      ref={rootRef}
      className={cn(
        'flex flex-col',
        threads ? 'gap-1.5' : compact ? 'mt-1 gap-0.5' : 'mt-1',
        className
      )}
      onClick={stopBubble}
      onDoubleClick={stopBubble}
      onMouseDown={stopBubble}
      onPointerDown={stopBubble}
      role="tree"
      aria-label={t('auto.components.sidebar.WorktreeCardAgents.1b0a156717', 'Agents')}
      data-worktree-card-conversations=""
      data-compact-agent-list={(compact && !threads) || undefined}
    >
      {summary ? (
        <div
          className={cn(
            'compact-agent-summary-panel',
            expansion.compactRootListExpanded && 'compact-agent-summary-panel-expanded'
          )}
        >
          <KeyedSummary
            worktreeId={worktreeId}
            roots={roots}
            hostFiltered={hostFiltered}
            expanded={expansion.compactRootListExpanded}
            onToggle={expansion.toggleCompactRootList}
          />
          <CompactAgentExpansion expanded={expansion.compactRootListExpanded}>
            {branches}
          </CompactAgentExpansion>
        </div>
      ) : (
        branches
      )}
    </div>
  )
}

const DEFAULT_TASK_COUNT = 6

type TaskBranch = { key: string; running: boolean; time: number; signal?: AgentDotState }

function strongerSignal(a?: AgentDotState, b?: AgentDotState): AgentDotState | undefined {
  if (!b || b === 'idle' || b === 'done' || b === 'unverifiable') {
    return a
  }
  return !a || SUMMARY_STATE_ORDER.indexOf(b) < SUMMARY_STATE_ORDER.indexOf(a) ? b : a
}

function createTaskOrderSelector(worktreeId: string, roots: readonly string[]) {
  let projection: AgentStatusProjection | undefined
  let revision = -1
  let previous: TaskBranch[] = []
  let ordered: Pick<TaskBranch, 'key' | 'running'>[] = []
  let snapshot = {
    tasks: ordered,
    childSignals: new Map<string, AgentDotState>(),
    runningParents: new Set<string>()
  }
  return (p: AgentStatusProjection) => {
    // React can read one published workspace revision multiple times before committing.
    const current = p.revision(worktreeId)
    if (p === projection && current === revision) {
      return snapshot
    }
    const seen = new Set<string>()
    const childSignals = new Map<string, AgentDotState>()
    const runningParents = new Set<string>()

    // Derive each parent's badges in the same pass as ordering, using the visible row's permission override.
    function taskBranch(key: string): TaskBranch {
      seen.add(key)
      const row = p.row(key)
      const state = row
        ? (resolveRowProgramStatus(row).dotStateOverride ?? agentRowDisplayDotState(row))
        : undefined
      let time = row ? taskActivityTime(row) : 0
      let signal: AgentDotState | undefined
      for (const child of p.display.children(key).keys) {
        if (seen.has(child)) {
          continue
        }
        const branch = taskBranch(child)
        signal = strongerSignal(signal, branch.signal)
        if (branch.running) {
          runningParents.add(key)
        }
        time = Math.max(time, branch.time)
      }
      if (signal) {
        childSignals.set(key, signal)
      }
      return {
        key,
        running: state === 'working' || runningParents.has(key),
        time,
        signal: strongerSignal(signal, state)
      }
    }

    const next = roots.map(taskBranch)
    projection = p
    revision = current
    if (
      next.length !== previous.length ||
      next.some((task, i) => task.running !== previous[i].running || task.time !== previous[i].time)
    ) {
      previous = next
      const sorted = [...next].sort(
        (a, b) => Number(b.running) - Number(a.running) || b.time - a.time
      )
      if (
        sorted.length !== ordered.length ||
        sorted.some((task, i) => task.key !== ordered[i].key || task.running !== ordered[i].running)
      ) {
        ordered = sorted
      }
    }
    // Nested status changes can leave both root order and root activity unchanged.
    if (
      !shallow(childSignals, snapshot.childSignals) ||
      !shallow(runningParents, snapshot.runningParents)
    ) {
      snapshot = { tasks: ordered, childSignals, runningParents }
    } else if (ordered !== snapshot.tasks) {
      snapshot = { ...snapshot, tasks: ordered }
    }
    return snapshot
  }
}

function CompactTaskList({
  roots,
  context,
  timerActive
}: {
  roots: readonly string[]
  context: BranchContext
  timerActive: boolean
}) {
  const t = useTranslate()
  const { allTasksExpanded: expanded, toggleAllTasks } = context.expansion
  const selectOrder = useMemo(
    () => createTaskOrderSelector(context.worktreeId, roots),
    [context.worktreeId, roots]
  )
  const { tasks, childSignals, runningParents } = useAgentPresentation(
    `list\0${context.worktreeId}`,
    selectOrder,
    timerActive
  )
  const branchContext = useMemo(
    () => ({ ...context, childSignals, runningParents }),
    [context, childSignals, runningParents]
  )
  const limit = Math.max(DEFAULT_TASK_COUNT, tasks.filter((task) => task.running).length)
  // Keep rows mounted when entering send mode and expose every target.
  const hidden = context.targets ? 0 : tasks.length - limit
  const visible = expanded || hidden <= 0 ? tasks : tasks.slice(0, limit)
  return (
    <>
      <AgentBranches
        keysToRender={visible.map((task) => task.key)}
        context={branchContext}
        timerActive={timerActive}
        root
      />
      {hidden > 0 && (
        <Button
          type="button"
          variant="ghost-inset"
          size="xs"
          className="ms-2 justify-center"
          aria-expanded={expanded}
          onClick={toggleAllTasks}
        >
          {expanded ? (
            <>
              {t('auto.components.sidebar.WorktreeCardAgents.collapse', 'Show less')}
              <ChevronUp aria-hidden="true" />
            </>
          ) : (
            <>
              <Ellipsis aria-hidden="true" />
              {t('auto.components.sidebar.WorktreeCardAgents.moreTasks', '{{count}} more', {
                count: hidden
              })}
            </>
          )}
        </Button>
      )}
    </>
  )
}
