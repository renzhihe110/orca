import { randomUUID } from 'node:crypto'
import type { Plan, Change } from '../../shared/config-transfer/types'

// Each desktop sender can confirm only a subset of its most recent, validated preview.
export function reviewCache() {
  const pending = new Map<number, { token: string; restore: boolean; changes: Change[] }>()
  return {
    remember(sender: number, plan: Plan, restore: boolean): Plan {
      const token = randomUUID()
      pending.delete(sender)
      if (plan.changes.length) {
        pending.set(sender, { token, changes: plan.changes, restore })
      }
      if (pending.size > 16) {
        pending.delete(pending.keys().next().value ?? -1)
      }
      return { ...plan, token }
    },
    take(sender: number, request: { token: string; ids: string[]; restore: boolean }): Change[] {
      const entry = pending.get(sender)
      if (
        !entry ||
        entry.token !== request.token ||
        request.restore !== entry.restore ||
        !Array.isArray(request.ids) ||
        !request.ids.length
      ) {
        throw new Error('Preview expired')
      }
      pending.delete(sender)
      const ids = new Set(request.ids)
      const selected = entry.changes.filter(({ id }) => ids.has(id))
      if (selected.length !== request.ids.length) {
        throw new Error('Unknown selection')
      }
      return selected
    }
  }
}
