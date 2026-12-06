import type { JSX } from 'react'
import { Badge } from '@/components/ui/badge'

export function ActivityAttentionBadge({ children }: { children: string }): JSX.Element {
  return (
    <Badge variant="warning" className="h-4 max-w-full px-1.5 py-0 text-3xs font-semibold">
      <span className="truncate">{children}</span>
    </Badge>
  )
}
