import { useTranslate } from '@/i18n/use-translate'
import type { AgentDotState } from './AgentStateDot'

type AgentRowAttention = 'waiting' | 'unread'

export function getAgentRowAttention(
  state: AgentDotState,
  isUnvisited: boolean
): AgentRowAttention | null {
  if (state === 'waiting') {
    return 'waiting'
  }
  // Match the unread completions counted by the sidebar's collapsed agent summary.
  return state === 'done' && isUnvisited ? 'unread' : null
}

export function AgentRowAttentionLabel({ attention }: { attention: AgentRowAttention }) {
  const t = useTranslate()
  const label =
    attention === 'waiting'
      ? t('sidebar.agentRow.needsInput', 'Needs input')
      : t('sidebar.agentRow.unread', 'Unread')
  return (
    <span
      aria-hidden="true"
      className="agent-row-attention-label max-w-1/3 shrink-0 truncate text-3xs font-medium"
      title={label}
    >
      {label}
    </span>
  )
}
