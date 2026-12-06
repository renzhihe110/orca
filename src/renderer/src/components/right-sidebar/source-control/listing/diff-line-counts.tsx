import React from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate, type Translate } from '@/i18n/use-translate'

// Spoken form of "+12 -3", which screen readers otherwise read as "plus 12 minus 3".
// Use raw digits; some screen-reader locales split grouped numbers into separate values.
export function formatDiffLineCountsLabel(added: number, removed: number, t: Translate): string {
  const hasAdded = added > 0
  const hasRemoved = removed > 0
  if (!hasAdded && !hasRemoved) {
    return ''
  }
  const additions = hasAdded
    ? t(
        'auto.components.right.sidebar.source.control.branch.line.total.chip.additions',
        '{{count}} additions',
        { count: added, defaultValue_one: '{{count}} addition' }
      )
    : ''
  const deletions = hasRemoved
    ? t(
        'auto.components.right.sidebar.source.control.branch.line.total.chip.deletions',
        '{{count}} deletions',
        { count: removed, defaultValue_one: '{{count}} deletion' }
      )
    : ''
  if (hasAdded && hasRemoved) {
    return t(
      'auto.components.right.sidebar.source.control.branch.line.total.chip.countsJoin',
      '{{value0}}, {{value1}}',
      { value0: additions, value1: deletions }
    )
  }
  return additions || deletions
}

export function DiffLineCounts({
  added,
  removed,
  size = 'xs',
  layout = 'inline',
  tone = 'git'
}: {
  added?: number
  removed?: number
  size?: 'xs' | 'sm'
  layout?: 'inline' | 'columns'
  tone?: 'git' | 'chat'
}): React.JSX.Element | null {
  const t = useTranslate()
  const addedCount = typeof added === 'number' && added > 0 ? added : 0
  const removedCount = typeof removed === 'number' && removed > 0 ? removed : 0
  const columns = layout === 'columns'
  const hasCounts = addedCount > 0 || removedCount > 0
  // Keep the columns in place for files with no available line counts.
  if (!columns && !hasCounts) {
    return null
  }
  return (
    <span
      className={cn(
        'shrink-0 tabular-nums',
        size === 'sm' ? 'text-xs' : 'text-[10px]',
        columns && 'w-16'
      )}
    >
      <span
        aria-hidden="true"
        className={columns ? 'grid grid-cols-2 gap-1 text-end text-3xs' : undefined}
      >
        {addedCount > 0 ? (
          <span
            className={columns ? 'col-start-1 truncate' : undefined}
            style={{
              color: tone === 'chat' ? 'var(--chat-diff-added)' : 'var(--git-decoration-added)'
            }}
            title={columns ? `+${addedCount}` : undefined}
          >
            +{addedCount}
          </span>
        ) : null}
        {!columns && addedCount > 0 && removedCount > 0 ? <span> </span> : null}
        {removedCount > 0 ? (
          <span
            className={columns ? 'col-start-2 truncate' : undefined}
            style={{
              color: tone === 'chat' ? 'var(--chat-diff-removed)' : 'var(--git-decoration-deleted)'
            }}
            title={columns ? `-${removedCount}` : undefined}
          >
            -{removedCount}
          </span>
        ) : null}
      </span>
      {hasCounts ? (
        <span className="sr-only">{formatDiffLineCountsLabel(addedCount, removedCount, t)}</span>
      ) : null}
    </span>
  )
}
