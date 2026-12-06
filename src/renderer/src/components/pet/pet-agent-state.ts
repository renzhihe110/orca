import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import { isAgentStatusFresh } from '../../../../shared/agent-status/contracts/agent-status-freshness'
import {
  agentAttentionTurnAt,
  isAgentTurnUnacknowledged
} from '@/attention/agent-attention-acknowledgement'

export type PetAnimationName =
  | 'idle'
  | 'running'
  | 'waiting'
  | 'review'
  | 'jumping'
  | 'running-right'
  | 'running-left'

export type PetDragAnimation = 'running-right' | 'running-left' | null
type PetActivityAnimation = 'idle' | 'running' | 'waiting' | 'review'

// Advance horizontal hysteresis only after accepted travel so slow diagonal drags accumulate.
export function nextPetDragAnimation(
  current: PetDragAnimation,
  deltaX: number
): { animation: PetDragAnimation; accepted: boolean } {
  if (deltaX >= 4) {
    return { animation: 'running-right', accepted: true }
  }
  if (deltaX <= -4) {
    return { animation: 'running-left', accepted: true }
  }
  return { animation: current, accepted: false }
}

export type PetAnimationInput = {
  entries: AgentStatusEntry[]
  acknowledgedAgentsByPaneKey: Record<string, number>
  dragging: boolean
  dragAnimation: PetDragAnimation
  hovering: boolean
  now: number
  staleAfterMs: number
}

function agentStateAnimation(
  entries: AgentStatusEntry[],
  acknowledgedAgentsByPaneKey: Record<string, number>,
  now: number,
  staleAfterMs: number
): PetActivityAnimation {
  let hasWorking = false
  let hasDone = false

  for (const entry of entries) {
    if (!isAgentStatusFresh(entry, now, staleAfterMs)) {
      continue
    }
    if (entry.state === 'blocked' || entry.state === 'waiting') {
      return 'waiting'
    }
    if (entry.state === 'working' && entry.workingMode !== 'monitoring') {
      hasWorking = true
    } else if (
      entry.state === 'done' &&
      // Same unread rule as the dashboard and Dock, so a viewed completion stops the review row.
      isAgentTurnUnacknowledged(
        acknowledgedAgentsByPaneKey[entry.paneKey] ?? 0,
        agentAttentionTurnAt(entry)
      )
    ) {
      hasDone = true
    }
  }

  if (hasWorking) {
    return 'running'
  }
  if (hasDone) {
    return 'review'
  }
  return 'idle'
}

/** Keep the real activity available while gestures temporarily choose a different sprite row. */
export function selectPetPresentation({
  entries,
  acknowledgedAgentsByPaneKey,
  dragging,
  dragAnimation,
  hovering,
  now,
  staleAfterMs
}: PetAnimationInput): { activity: PetActivityAnimation | 'failed'; animation: PetAnimationName } {
  const base = agentStateAnimation(entries, acknowledgedAgentsByPaneKey, now, staleAfterMs)
  const failed = entries.some(
    (entry) =>
      entry.mainAgent?.outcome === 'failure' &&
      isAgentStatusFresh(entry, now, staleAfterMs) &&
      isAgentTurnUnacknowledged(
        acknowledgedAgentsByPaneKey[entry.paneKey] ?? 0,
        agentAttentionTurnAt(entry)
      )
  )
  // Horizontal drags run toward the pointer; stationary grabs retain live agent state, and plain hover jumps.
  const animation = dragging ? (dragAnimation ?? base) : hovering ? 'jumping' : base
  return { activity: failed ? 'failed' : base, animation }
}

export function selectPetAnimationName(input: PetAnimationInput): PetAnimationName {
  return selectPetPresentation(input).animation
}
