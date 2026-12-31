import {
  parseCustomTerminalThemeSelection,
  MAX_TERMINAL_CUSTOM_THEMES
} from '#shared/terminal-themes/terminal-custom-themes'
import { getDefaultSettings } from '#shared/orca-profiles/constants'
import { normalizeSourceControlAiSettings } from '#shared/source-control/ai/settings/source-control-ai-settings'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import {
  record,
  same,
  type ProfileRequest,
  type Plan,
  type Values
} from '#shared/config-transfer/types'
import type { Store } from '../persistence/loading-store/store'
import { getLeaf, palettes, portableFields, setLeaf } from './fields'
import { reviewCache } from './review'

const reviews = reviewCache()

function preview(current: GlobalSettings, values: Values, restore: boolean): Plan {
  if (!record(values) || Object.keys(values).length > 1000) {
    throw new Error('Invalid settings')
  }
  const plan: Plan = { changes: [], skipped: [], unchanged: 0 }
  const fields = portableFields(current, values)
  const defaults = getDefaultSettings('')
  const original = portableFields(current)
  // A custom theme reference must resolve either locally or in this same section.
  const availableThemes = new Set(
    [
      ...(current.terminalCustomThemes ?? []),
      ...(Array.isArray(values.terminalCustomThemes) ? palettes(values.terminalCustomThemes) : [])
    ].map((theme) => theme.id)
  )
  for (const [id, value] of Object.entries(values)) {
    if (
      !restore &&
      typeof value === 'string' &&
      (id === 'terminalThemeDark' || id === 'terminalThemeLight')
    ) {
      const customId = parseCustomTerminalThemeSelection(value)
      if (customId !== null && !availableThemes.has(customId)) {
        plan.skipped.push(id)
        continue
      }
    }
    const field = fields.get(id)
    const reset = restore && value === null && field && getLeaf(defaults, field) === null
    if (!field || (!reset && !field.check(value))) {
      plan.skipped.push(id)
      continue
    }
    const before = getLeaf(current, field)
    // Don't replace a value that this installation could not restore (for example a custom sound).
    if (!restore && before !== null && !(original.get(id) ?? field).check(before)) {
      plan.skipped.push(id)
      continue
    }
    let after = value
    if (id === 'terminalCustomThemes' && value !== null) {
      const imported = palettes(value)
      // Keep local themes with unrelated IDs. Undo uses the original list, including local labels.
      if (!restore) {
        const ids = new Set(imported.map((theme) => theme.id))
        const existing = current.terminalCustomThemes ?? []
        const retained = existing.filter((theme) => !ids.has(theme.id))
        const merged = [
          ...retained,
          ...imported.map((theme) => {
            const local = existing.find((item) => item.id === theme.id)
            return local && same(palettes([local])[0], theme) ? local : theme
          })
        ]
        if (merged.length > MAX_TERMINAL_CUSTOM_THEMES) {
          throw new Error('Too many terminal themes')
        }
        after = merged
      }
    }
    if (same(before, after)) {
      plan.unchanged++
    } else {
      plan.changes.push({ id, section: field.section, before, after })
    }
  }
  return plan
}

// Both desktop architectures validate against the owning Store, including a second check under its write lock.
export async function transferProfile(
  store: Store,
  sender: number,
  request: ProfileRequest,
  effects: {
    onThemeChanged?: (theme: GlobalSettings['theme']) => void
    applySideEffects?: (args: {
      store: Store
      sanitizedArgs: Partial<GlobalSettings>
      before: GlobalSettings
      result: GlobalSettings
    }) => Promise<void> | void
  }
): Promise<Values | Plan | boolean> {
  const current = store.getSettings()
  if (request.action === 'read') {
    const values: Values = {}
    for (const [id, field] of portableFields(current)) {
      if (!request.sections.includes(field.section)) {
        continue
      }
      const value = getLeaf(current, field)
      if (value === null || !field.check(value)) {
        continue
      }
      values[id] = id === 'terminalCustomThemes' ? palettes(value) : value
    }
    return values
  }
  if (request.action === 'preview') {
    return reviews.remember(
      sender,
      preview(current, request.values, request.restore === true),
      request.restore === true
    )
  }
  if (request.action !== 'apply') {
    throw new Error('Invalid transfer')
  }
  const changes = reviews.take(sender, request)
  const values = Object.fromEntries(changes.map(({ id, after }) => [id, after]))
  let accepted = false
  let before = current
  let patch: Partial<GlobalSettings> = {}
  const result = await store.updateSettingsAndFlush(
    {},
    {
      notifyListeners: true,
      // A stale preview never wrote anything, so the caller must not compensate this phase.
      shouldUpdate: (live) => {
        accepted = same(preview(live, values, request.restore === true).changes, changes)
        return accepted
      },
      deriveUpdates: (live) => {
        before = live
        const fields = portableFields(live, values)
        const updates: Values = {}
        for (const change of changes) {
          const field = fields.get(change.id)
          if (!field) {
            throw new Error('Unknown preference')
          }
          if (field.section === 'enhancement' && !updates.sourceControlAi) {
            updates.sourceControlAi = normalizeSourceControlAiSettings(
              live.sourceControlAi,
              live.commitMessageAi
            )
          }
          setLeaf(updates, live, field, change.after)
        }
        patch = updates
        return patch
      }
    }
  )
  if (!accepted) {
    return false
  }
  if (patch.theme) {
    effects.onThemeChanged?.(result.theme)
  }
  await effects.applySideEffects?.({ store, sanitizedArgs: patch, before, result })
  return true
}
