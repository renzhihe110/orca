import type { KeyboardEvent } from 'react'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { keybindingMatchesAction } from '../../../../../../shared/keybindings/matching'
import type {
  KeybindingInput,
  KeybindingOverrides
} from '../../../../../../shared/keybindings/types'

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac')
}

export function matchesNativeChatToggleShortcut(
  e: KeybindingInput,
  platform: NodeJS.Platform,
  keybindings?: KeybindingOverrides
): boolean {
  return keybindingMatchesAction('terminal.toggleNativeChat', e, platform, keybindings)
}

// Physical digits survive Option's symbol mapping. Alt+digit alone switches tabs off macOS.
export function handleEffortShortcut(
  event: KeyboardEvent<HTMLDivElement>,
  isComposing: () => boolean
): boolean {
  if (
    !event.altKey ||
    event.shiftKey === isMacPlatform() ||
    event.metaKey ||
    event.ctrlKey ||
    event.defaultPrevented ||
    isComposing() ||
    isImeOwnedKeyboardEvent(event) ||
    !/^Digit[1-9]$/.test(event.code)
  ) {
    return false
  }
  const segment = event.currentTarget
    .closest('[data-composer-field]')
    ?.querySelector<HTMLButtonElement>(`[data-effort-digit="${event.code.slice(-1)}"]`)
  if (!segment) {
    return false
  }
  event.preventDefault()
  event.stopPropagation()
  if (!event.repeat) {
    segment.click()
  }
  return true
}
