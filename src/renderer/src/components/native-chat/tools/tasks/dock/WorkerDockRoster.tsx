import { useTranslate } from '@/i18n/use-translate'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import {
  NativeChatQueuedMessageList,
  type NativeChatQueuedMessageListProps
} from '../../../queue/NativeChatQueuedMessageList'
import { workerDockClearable } from '../../../../../../../shared/orchestration/dock/worker-dock'
import type { WorkerDockRowView } from './WorkerDockRow'
import type { WorkerDockExpandedDetail } from './worker-dock-open'
import { WorkerDockGroupedRows } from './WorkerDockGroupedRows'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { workerDockActivityLabel, workerDockChip, workerDockSummary } from './worker-dock-summary'
import {
  workerDockAgentGroupLabel,
  workerDockEmptyCopy,
  workerDockRegionLabel
} from './worker-dock-labels'
import {
  useWorkerDockGroupedOrder,
  workerDockClearNamesWorkers,
  workerDockStopAllScope,
  useWorkerDockTop,
  type WorkerDockIdentity
} from './worker-dock-groups'
import { useWorkerDockFooterFocus } from './use-worker-dock-footer-focus'
import {
  workerDockListKeyTarget,
  workerDockScrollAnchorAt,
  workerDockScrollFade,
  type WorkerDockScrollAnchor
} from './worker-dock-scroll-anchor'
import { WorkerDockRosterPanel } from './WorkerDockRosterPanel'
import { useWorkerDockCardFocus } from './use-worker-dock-card-focus'
import { useWorkerDockViewportReads } from './use-worker-dock-viewport-reads'
import { WORKER_DOCK_ROW, useWorkerDockCardBudget } from './use-worker-dock-card-budget'
import { useWorkerDockListWindow } from './use-worker-dock-list-window'
import { useWorkerDockDetailReads } from './use-worker-dock-detail-reads'
import {
  WORKER_DOCK_FLOAT_CLASS,
  WORKER_DOCK_STACK_CLASS,
  WorkerDockPill,
  useWorkerDockJumpLift,
  useWorkerDockOutsidePress
} from './WorkerDockPill'
import { useWorkerDockHoverIntent, useWorkerDockPresence } from './use-worker-dock-popover'
import { useWorkerChipPlacement } from './worker-chip-slot'
import type { WorkerDockElsewhereEntry } from '../../../../../../../shared/orchestration/dock/worker-dock'
import { useWorkerDockElsewhere, workerDockElsewhereChip } from './WorkerDockElsewhereRows'

/** Discloses the chat's workers, alongside its queue when it is mounted in the composer dock. */
export function WorkerDockRoster(props: {
  identities: readonly WorkerDockIdentity[]
  countIdentities?: readonly { id: string; state: WorkerDockRowView['state']; kind?: string }[]
  rows: ReadonlyMap<string, WorkerDockRowView>
  visible: boolean
  /** Some running work is not listed: with no rows the pill still shows, so Stop all stays reachable. */
  incomplete?: boolean
  /** The worker read failed, so the rows (if any) cannot be trusted to be the whole roster. */
  unavailable?: boolean
  stopAll?: { pending: boolean; onStop: () => void }
  expanded: boolean
  onExpandedChange: (value: boolean) => void
  pending: ReadonlySet<string>
  expandedDetail?: WorkerDockExpandedDetail | null
  onOpen: (row: WorkerDockRowView, opener: HTMLElement) => void
  onAction: (row: WorkerDockRowView, action: 'stop' | 'clear') => void
  onClearAll: () => void
  loadWindow?: (anchor: string) => Promise<void>
  /** Work running in chats this chat handed work to: read-only rows after its own workers. */
  elsewhere?: readonly WorkerDockElsewhereEntry[]
  onOpenElsewhere?: (entry: WorkerDockElsewhereEntry, opener: HTMLElement) => void
  composerQueue?: NativeChatQueuedMessageListProps
}) {
  const t = useTranslate()
  const onOpen = useLatestHandler(props.onOpen)
  const onAction = useLatestHandler(props.onAction)
  const onOpenElsewhere = useLatestHandler((entry: WorkerDockElsewhereEntry, opener: HTMLElement) =>
    props.onOpenElsewhere?.(entry, opener)
  )
  const id = useId()
  const activityId = useId()
  const root = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLButtonElement>(null)
  const chipBox = useRef<HTMLDivElement>(null)
  const stack = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const anchor = useRef<WorkerDockScrollAnchor | null>(null)
  const {
    sorted,
    items,
    holding,
    setHeld,
    isCommand,
    counts: itemCounts
  } = useWorkerDockGroupedOrder(props.identities, props.rows)
  const [focused, setFocused] = useState<string | null>(null)
  const clearing = props.identities.some(
    (row) => workerDockClearable(row) && props.pending.has(row.id)
  )
  const clearable = props.identities.filter(workerDockClearable).length
  const summary = workerDockSummary(props.countIdentities ?? props.identities, props.rows, t)
  const { mixed, count } = summary
  // With no rows, the pill says only what is known: the provider reports work it does not list,
  // or the worker read failed (which claims nothing about whether anything runs).
  const unlisted = items.length === 0 && Boolean(props.incomplete)
  const unread = items.length === 0 && !unlisted && Boolean(props.unavailable)
  const ownShown = items.length > 0 || unlisted || unread
  const elsewhere = useWorkerDockElsewhere(props.elsewhere)
  // Every shown Other chats row counts, openable or not; only openable ones take focus.
  const showsWorkers = ownShown || elsewhere.lines > 0
  const { composerQueue } = props
  const queuedCount = composerQueue?.controller.cards.length ?? 0
  const shown = showsWorkers || queuedCount > 0
  const present = useWorkerDockPresence(props.expanded)
  const mounted = showsWorkers && (composerQueue ? props.expanded : present)
  const { listItems, rowWindow } = useWorkerDockListWindow({
    items,
    elsewhere: elsewhere.order,
    focused,
    viewport,
    visible: props.visible,
    mounted
  })
  const listRows = listItems.length
  const { drawsEveryRow: small, virtualizer: virtual, drawn: visibleItems } = rowWindow
  const [fade, setFade] = useState<string | undefined>(undefined)
  const refade = useLatestHandler(() =>
    setFade(viewport.current ? workerDockScrollFade(viewport.current) : undefined)
  )
  const placement = useWorkerChipPlacement()
  const budget = useWorkerDockCardBudget({
    root,
    chip: chipBox,
    card,
    list: viewport,
    // Until it has faded out: Jump to latest stays lifted (or set aside) while the panel covers it.
    open: !composerQueue && showsWorkers && mounted,
    rows: listRows,
    placement
  })
  // Re-read after the list's size changes (rows also change height in place); scrolling re-reads
  // it from onScroll.
  const { expanded, rows, expandedDetail } = props
  useLayoutEffect(
    () => refade(),
    [refade, expanded, listRows, budget, rows, rowWindow.totalSize, expandedDetail]
  )
  // The leaving rows keep their order until they are gone.
  if (holding && !mounted) {
    setHeld(null)
  }
  const close = useLatestHandler((refocus: boolean) => {
    props.onExpandedChange(false)
    if (refocus) {
      pill.current?.focus()
    }
  })
  useWorkerDockOutsidePress(root, !composerQueue && props.expanded, () => close(false))
  useWorkerDockJumpLift({
    root,
    chip: chipBox,
    stack,
    shown: !composerQueue && shown,
    open: mounted,
    placement
  })
  const loadWindow = useWorkerDockDetailReads(props.identities, props.loadWindow)
  const { top, topRow } = useWorkerDockTop(props.identities, props.rows, loadWindow)
  const { loadVisibleWindow, navIds } = useWorkerDockViewportReads({
    viewport,
    anchor,
    expanded: props.expanded,
    items,
    listItems,
    trailing: elsewhere.ids,
    rows: props.rows,
    drawn: visibleItems,
    small,
    virtual,
    loadWindow
  })
  const hold = () => setHeld((previous) => previous ?? sorted)
  const release = () => {
    if (!root.current?.contains(document.activeElement) && !root.current?.matches(':hover')) {
      setHeld(null)
    }
  }
  const drawnActions = `${shown && props.expanded}:${Boolean(props.stopAll)}:${clearable >= 2}`
  useWorkerDockFooterFocus(root, pill, shown, drawnActions)
  const { focusRow, rememberFocus, forgetFocus } = useWorkerDockCardFocus({
    items,
    listItems,
    trailing: elsewhere.ids,
    rows: props.rows,
    loadRow: loadWindow,
    small,
    virtual,
    viewport,
    pill,
    hold
  })
  const hover = useWorkerDockHoverIntent({
    root,
    shown: !composerQueue && shown,
    placement,
    expanded: !composerQueue && props.expanded,
    onOpen: () => {
      // A delayed open that outlived the dock's content has nothing to open.
      if (!shown) {
        return
      }
      // The pointer is on the dock as the list opens, so its order holds from the start.
      setHeld(sorted)
      props.onExpandedChange(true)
    },
    onClose: () => close(false),
    onEnter: () => props.expanded && hold(),
    onLeave: release
  })
  const own = workerDockChip(t, {
    summary,
    rows: itemCounts,
    empty: top ? null : workerDockEmptyCopy(t, unlisted).title
  })
  const chip = workerDockElsewhereChip(t, own, ownShown, elsewhere.running)
  const named = chip.named
  const regionLabel = workerDockRegionLabel(t, named.workers, named.subagents, named.commands)
  const bulk = clearable >= 2 || Boolean(props.stopAll)
  if (!shown && !composerQueue) {
    return null
  }
  const activityLabel = composerQueue
    ? workerDockActivityLabel(t, summary, showsWorkers ? chip.label : '', queuedCount)
    : null
  return (
    <div
      ref={root}
      data-composer-tray-row={composerQueue && shown ? '' : undefined}
      data-native-chat-background-tasks={shown ? 'true' : undefined}
      data-worker-dock-float={composerQueue ? undefined : ''}
      className={composerQueue ? 'min-w-0' : WORKER_DOCK_FLOAT_CLASS}
      onPointerEnter={composerQueue ? undefined : hover.enter}
      onPointerLeave={composerQueue ? undefined : hover.leave}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && props.expanded) {
          event.preventDefault()
          event.stopPropagation()
          close(true)
        }
      }}
      onFocusCapture={(event) => {
        // Only the open panel holds its order; the chip alone has none to keep still.
        if (props.expanded) {
          hold()
        }
        const row =
          event.target instanceof Element
            ? event.target.closest<HTMLElement>('[data-worker-dock-row]')
            : null
        if (row) {
          const rowId = row.dataset.workerDockRow ?? null
          setFocused(rowId)
          if (rowId) {
            rememberFocus(rowId, row.closest('[data-native-chat-root]'))
          }
          row.scrollIntoView({ block: 'nearest' })
        }
      }}
      onBlurCapture={() =>
        queueMicrotask(() => {
          if (!root.current?.contains(document.activeElement)) {
            forgetFocus()
          }
          setFocused(
            document.activeElement?.closest<HTMLElement>('[data-worker-dock-row]')?.dataset
              .workerDockRow ?? null
          )
          release()
        })
      }
    >
      {/* The panel stacks 8px above the chip, which never moves; both are one hover zone. The chip
          comes first in the DOM, so Tab from it reaches the panel it discloses. */}
      <div
        ref={stack}
        className={composerQueue ? 'flex min-w-0 flex-col' : WORKER_DOCK_STACK_CLASS}
      >
        {shown ? (
          <WorkerDockPill
            pill={pill}
            chipBox={chipBox}
            top={top}
            topRow={topRow}
            fallbackGlyph={showsWorkers ? (unlisted || !ownShown) && 'running' : 'queued'}
            label={activityLabel ?? chip.label}
            spokenLabel={chip.spoken}
            ariaLabel={activityLabel ?? (ownShown ? undefined : chip.spoken)}
            commandsOnly={named.commands > 0 && named.workers === 0 && named.subagents === 0}
            count={count}
            total={named.total}
            expanded={props.expanded}
            listId={composerQueue ? activityId : id}
            inComposer={Boolean(composerQueue)}
            onToggle={(by) => {
              if (!composerQueue && !hover.press(by)) {
                return
              }
              // Opening under a pointer already on the dock holds the order at once; closing keeps
              // it until the rows are gone.
              if (!props.expanded) {
                setHeld(root.current?.matches(':hover') ? sorted : null)
              }
              props.onExpandedChange(!props.expanded)
            }}
            onEnterList={() => navIds.length > 0 && focusRow(0)}
          />
        ) : null}
        <div
          id={composerQueue ? activityId : undefined}
          className={composerQueue ? 'min-w-0' : 'contents'}
        >
          {mounted ? (
            <WorkerDockRosterPanel
              cardRef={card}
              expanded={props.expanded}
              inComposer={Boolean(composerQueue)}
              note={unlisted || unread ? workerDockEmptyCopy(t, unlisted).note : undefined}
              contentHeight={small ? undefined : rowWindow.totalSize}
              controls={
                bulk
                  ? {
                      stopAll: props.stopAll,
                      stopAllScope: workerDockStopAllScope(items, props.rows),
                      clearable,
                      namesWorkers: workerDockClearNamesWorkers(items, isCommand),
                      clearing,
                      onClearAll: () => {
                        props.onClearAll()
                        pill.current?.focus()
                      }
                    }
                  : undefined
              }
              viewport={{
                ref: viewport,
                id,
                'aria-label': regionLabel,
                style: { maxHeight: composerQueue ? WORKER_DOCK_ROW * 3 : budget, maskImage: fade },
                onScroll: (event) => {
                  anchor.current =
                    workerDockScrollAnchorAt(
                      event.currentTarget,
                      small ? null : virtual,
                      listItems
                    ) ?? anchor.current
                  hold()
                  loadVisibleWindow()
                  refade()
                },
                onKeyDown: (event) => {
                  const next = workerDockListKeyTarget(event, navIds)
                  if (next === null) {
                    return
                  }
                  event.preventDefault()
                  if (next === 'chip') {
                    pill.current?.focus()
                  } else {
                    focusRow(next)
                  }
                }
              }}
            >
              <WorkerDockGroupedRows
                items={items}
                drawn={visibleItems}
                agentRows={itemCounts.workers + itemCounts.subagents}
                agentGroupLabel={workerDockAgentGroupLabel(
                  t,
                  itemCounts.workers,
                  itemCounts.subagents
                )}
                grouped={itemCounts.workers + itemCounts.subagents > 0 && itemCounts.commands > 0}
                small={small}
                measureRow={rowWindow.measureRow}
                rows={props.rows}
                mixed={mixed}
                visible={props.visible}
                pending={props.pending}
                expandedDetail={props.expandedDetail}
                onOpen={onOpen}
                onAction={onAction}
                elsewhere={elsewhere.order}
                divided={itemCounts.commands > 0}
                onOpenElsewhere={onOpenElsewhere}
              />
            </WorkerDockRosterPanel>
          ) : null}
          {composerQueue ? (
            <NativeChatQueuedMessageList
              {...composerQueue}
              composerActivity={{ expanded: shown && props.expanded, toggle: pill }}
            />
          ) : null}
        </div>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {shown &&
          (activityLabel ??
            ([count, count ? chip.elsewhereSpoken : ''].filter(Boolean).join(', ') || chip.spoken))}
      </span>
    </div>
  )
}
