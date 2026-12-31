import { isKeybindingActionId } from '#shared/keybindings/definitions'
import { findKeybindingConflicts } from '#shared/keybindings/formatting'
import { resolveKeybindingOverrides } from '#shared/keybindings/profile-defaults'
import { inactiveFloatingWorkspaceActionIds } from '#shared/settings/floating-workspace-cohort'
import {
  record,
  same,
  type NativeRequest,
  type Plan,
  type Values
} from '#shared/config-transfer/types'
import { normalizeWriteBindingValue } from '../keybindings/keybinding-file-parser'
import { serializeActivePlatformSection } from '../keybindings/keybinding-file'
import { readShortcutSource, publishShortcuts } from './shortcut-file'
import type { KeybindingService } from '../keybindings/keybinding-service'
import { broadcastKeybindingsChanged } from '../keybindings/keybindings-broadcast'
import { openPackage, savePackage } from './archive'
import { reviewCache } from './review'

const reviews = reviewCache()

// Only the active platform is edited. A null in a local undo record removes the platform mask.
export async function nativeTransfer(
  service: KeybindingService,
  sender: number,
  request: NativeRequest,
  onChanged?: () => void
) {
  if (request.action === 'open') {
    return openPackage()
  }
  if (request.action === 'save' && !request.sections.includes('shortcuts')) {
    return savePackage(request, {})
  }
  const source = request.action === 'apply' ? await readShortcutSource(service.getPath()) : null
  const snapshot = service.reload()
  const { platform, commonOverrides, platformOverrides, defaultOverrides } = snapshot
  const local = platformOverrides[platform] ?? {}
  const raw = { ...commonOverrides, ...local }
  if (request.action === 'save') {
    if (snapshot.diagnostics.length) {
      throw new Error('Check keybindings.json')
    }
    return savePackage(
      request,
      Object.fromEntries(Object.entries(raw).filter(([id]) => !id.startsWith('plugin:')))
    )
  }
  const reviewed = request.action === 'apply' ? reviews.take(sender, request) : []
  const values: Values =
    request.action === 'preview'
      ? request.values
      : Object.fromEntries(reviewed.map(({ id, after }) => [id, after]))
  if (!record(values) || Object.keys(values).length > 500) {
    throw new Error('Invalid shortcuts')
  }
  const plan: Plan = { changes: [], skipped: [], unchanged: 0 }
  const ignored = inactiveFloatingWorkspaceActionIds(
    snapshot.floatingWorkspaceShortcutsActive === true
  )
  for (const [id, value] of Object.entries(values)) {
    if (
      !isKeybindingActionId(id) ||
      id.startsWith('plugin:') ||
      ignored.includes(id) ||
      snapshot.diagnostics.length ||
      (request.action === 'preview' && request.platform !== platform) ||
      (value === null && request.restore !== true)
    ) {
      plan.skipped.push(id)
      continue
    }
    try {
      const after = normalizeWriteBindingValue(id, value)
      const before = local[id] ?? null
      if (same(before, after) || (!request.restore && same(raw[id], after))) {
        plan.unchanged++
      } else {
        plan.changes.push({ id, section: 'shortcuts', before, after })
      }
    } catch {
      plan.skipped.push(id)
    }
  }

  // Check the whole proposed map so a valid swap doesn't fail on an intermediate duplicate.
  while (plan.changes.length) {
    const candidate = { ...raw }
    for (const { id, after } of plan.changes) {
      if (!isKeybindingActionId(id)) {
        throw new Error('Invalid action')
      }
      if (Array.isArray(after)) {
        candidate[id] = after
      } else if (commonOverrides[id]) {
        candidate[id] = commonOverrides[id]
      } else {
        delete candidate[id]
      }
    }
    const conflicts = findKeybindingConflicts(
      platform,
      resolveKeybindingOverrides(platform, candidate, defaultOverrides ?? {}, ignored),
      { includeMainProcessInterception: true, ignoredActionIds: ignored }
    )
    const blocked = new Set<string>(conflicts.flatMap((conflict) => conflict.actionIds))
    const rejected = plan.changes.filter(({ id }) => blocked.has(id))
    if (!rejected.length) {
      break
    }
    plan.skipped.push(...rejected.map(({ id }) => id))
    plan.changes = plan.changes.filter(({ id }) => !blocked.has(id))
  }
  if (request.action === 'preview') {
    return reviews.remember(sender, plan, request.restore === true)
  }
  if (request.action !== 'apply' || !source || !same(plan.changes, reviewed)) {
    return false
  }
  const contents = serializeActivePlatformSection(
    source.document,
    platform,
    commonOverrides,
    (active) => {
      for (const { id, after } of plan.changes) {
        if (after === null) {
          delete active[id]
        } else {
          active[id] = after
        }
      }
    }
  )
  await publishShortcuts(snapshot.path, source, contents)
  broadcastKeybindingsChanged(service.reload())
  onChanged?.()
  return true
}
