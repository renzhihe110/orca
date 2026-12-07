import type { JSX } from 'react'
import { Badge } from '@/components/ui/badge'

export function ActivityAttentionBadge({ children }: { children: string }): JSX.Element {
  return (
    <Badge variant="compactWarning" className="max-w-full">
      <span className="truncate">{children}</span>
    </Badge>
  )
}
