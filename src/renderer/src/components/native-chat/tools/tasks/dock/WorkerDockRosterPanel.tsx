import type { ComponentProps, ReactNode, Ref } from 'react'
import { cn } from '@/lib/class-names'
import { WorkerDockHeadActions } from './WorkerDockHeadActions'
import { WORKER_DOCK_SURFACE_CLASS } from './WorkerDockPill'

/** The worker list fits either in the composer dock or above the standalone worker chip. */
export function WorkerDockRosterPanel({
  cardRef,
  viewport,
  controls,
  note,
  expanded,
  inComposer,
  contentHeight,
  children
}: {
  cardRef: Ref<HTMLDivElement>
  viewport: Pick<
    ComponentProps<'div'>,
    'ref' | 'id' | 'aria-label' | 'style' | 'onScroll' | 'onKeyDown'
  >
  controls?: ComponentProps<typeof WorkerDockHeadActions>
  note?: string
  expanded: boolean
  inComposer: boolean
  contentHeight?: number
  children: ReactNode
}) {
  return (
    <div
      ref={cardRef}
      data-worker-dock-panel=""
      data-worker-dock-card={expanded ? '' : undefined}
      data-state={expanded ? 'open' : 'closed'}
      inert={!expanded}
      className={cn(
        WORKER_DOCK_SURFACE_CLASS,
        inComposer
          ? 'mt-1 flex min-w-0 flex-col rounded-lg'
          : 'relative z-20 flex w-full max-w-[36.25rem] origin-bottom flex-col rounded-xl shadow-floating after:absolute after:inset-x-0 after:top-full after:h-2.5',
        'duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.985] data-[state=open]:slide-in-from-bottom-1 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.985] data-[state=closed]:slide-out-to-bottom-1 data-[state=closed]:fill-mode-forwards motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none',
        !expanded && 'pointer-events-none'
      )}
    >
      {controls ? (
        <div className="@container/dock-header flex justify-end border-b border-border px-1.5 py-1">
          <WorkerDockHeadActions {...controls} />
        </div>
      ) : null}
      <div className="flex flex-col p-1.5">
        {note ? (
          <p className="flex h-[30px] shrink-0 items-center px-2 text-xs text-muted-foreground">
            {note}
          </p>
        ) : null}
        <div
          {...viewport}
          role="region"
          className="scrollbar-sleek min-h-0 overflow-y-auto overscroll-contain"
        >
          <div className="relative" style={{ height: contentHeight }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
