import type { JSX } from 'react'
import { basename, dirname } from '@/lib/path'
import type { GitFileStatus } from '../../../../../../shared/git/status/git-status-types'
import { STATUS_LABELS } from '../../../../../../shared/git/status/git-status-labels'
import { STATUS_COLORS } from '../../../../lib/source-control/paths/git-path-decoration'
import { DiffLineCounts } from './diff-line-counts'

export function SourceControlFileName({
  path,
  showPathHint
}: {
  path: string
  showPathHint: boolean
}): JSX.Element {
  const directory = dirname(path)
  return (
    <span className="flex min-w-0 flex-1 items-baseline overflow-hidden text-xs">
      {/* Give the filename its intrinsic width before allocating room for the path. */}
      <span className="max-w-full shrink-0 truncate font-medium text-foreground" title={path}>
        {basename(path)}
      </span>
      {showPathHint && directory !== '.' && directory ? (
        <span className="ms-1.5 min-w-0 truncate text-2xs text-muted-foreground" title={directory}>
          {directory}
        </span>
      ) : null}
    </span>
  )
}

export function SourceControlFileChanges({
  added,
  removed,
  status
}: {
  added?: number
  removed?: number
  status: GitFileStatus
}): JSX.Element {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <DiffLineCounts added={added} removed={removed} layout="columns" />
      <span
        className="w-4 shrink-0 text-center text-3xs font-bold"
        style={{ color: STATUS_COLORS[status] }}
      >
        {STATUS_LABELS[status]}
      </span>
    </span>
  )
}
