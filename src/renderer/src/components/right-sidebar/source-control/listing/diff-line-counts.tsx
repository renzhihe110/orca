import React from 'react'
import { cn } from '@/lib/class-names'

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
  const addedLabel = typeof added === 'number' && added > 0 ? `+${added}` : undefined
  const removedLabel = typeof removed === 'number' && removed > 0 ? `-${removed}` : undefined
  const columns = layout === 'columns'
  // Keep the columns in place for files with no available line counts.
  if (!columns && !addedLabel && !removedLabel) {
    return null
  }
  return (
    <span
      className={cn(
        'shrink-0 tabular-nums',
        size === 'sm' ? 'text-xs' : 'text-[10px]',
        columns && 'grid w-16 grid-cols-2 gap-1 text-end text-3xs'
      )}
    >
      {addedLabel && (
        <span
          className={columns ? 'col-start-1 truncate' : undefined}
          style={{
            color: tone === 'chat' ? 'var(--chat-diff-added)' : 'var(--git-decoration-added)'
          }}
          title={columns ? addedLabel : undefined}
        >
          {addedLabel}
        </span>
      )}
      {!columns && addedLabel && removedLabel && <span> </span>}
      {removedLabel && (
        <span
          className={columns ? 'col-start-2 truncate' : undefined}
          style={{
            color: tone === 'chat' ? 'var(--chat-diff-removed)' : 'var(--git-decoration-deleted)'
          }}
          title={columns ? removedLabel : undefined}
        >
          {removedLabel}
        </span>
      )}
    </span>
  )
}
