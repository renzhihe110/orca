import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { getWheelScrollDeltaY } from '@/lib/wheel-scroll-delta'
import type { SessionOptionSelectChoice } from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import {
  nativeChatSessionChoiceLabel,
  nativeChatSessionChoiceShortLabel
} from '../../../../../../../shared/native-chat/input/session-options/native-chat-session-option-labels'
import { isMacPlatform } from '../../../pane/routing/native-chat-shortcut'
import { sayNativeChatSessionOptionTranslated as say } from './native-chat-session-option-labels-text'
import { NativeChatSessionOptionWriteGroup } from './NativeChatSessionOptionWriteGroup'

// Each active segment shows its slice of the same scale, independent of the current selection.
const EFFORT_GRADIENT =
  'bg-[linear-gradient(to_right,var(--color-green-500),var(--color-yellow-400),var(--color-orange-500),var(--color-red-500))]'

/** Keep each supported level reachable even when the toolbar compacts the model name. */
export function NativeChatEffortSegments({
  levels,
  value,
  disabled,
  busy,
  onSelect
}: {
  levels: readonly SessionOptionSelectChoice[]
  value: string | undefined
  disabled: boolean
  busy: boolean
  onSelect: (value: string) => void
}): React.JSX.Element {
  const mac = isMacPlatform()
  // Recompute the heading when the language pack arrives after the composer mounts.
  const t = useTranslate()
  const label = t('components.native-chat.composer.effort', 'Effort')
  const track = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ pointerId: number; value: string } | null>(null)
  const selected = levels.findIndex((level) => level.value === value)
  const preview = levels.findIndex((level) => level.value === drag?.value)
  const filled = preview !== -1 && !disabled && !busy ? preview : selected
  const names = levels.map((level) => nativeChatSessionChoiceShortLabel(level, say, 'effort'))
  const commit = (next: string | undefined): void => {
    if (next && next !== value && !busy && !disabled) {
      onSelect(next)
    }
  }

  // Keep the drag local until release, including when the pointer leaves the track.
  const levelAt = (x: number): string | undefined => {
    const rect = track.current?.getBoundingClientRect()
    if (!rect?.width) {
      return undefined
    }
    const index = Math.floor(((x - rect.left) / rect.width) * levels.length)
    return levels[Math.max(0, Math.min(levels.length - 1, index))]?.value
  }

  // One step per wheel gesture. Ignore trackpad momentum and leave zoom gestures alone.
  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (disabled || busy || drag || selected === -1 || levels.length < 2) {
      return
    }
    commit(levels[selected + (event.deltaY < 0 ? 1 : -1)]?.value)
  })
  useEffect(() => {
    const element = track.current
    if (!element || disabled || levels.length < 2) {
      return
    }
    let last = -Infinity
    let distance = 0
    let stepped = false
    const wheel = (event: WheelEvent): void => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX)
      ) {
        return
      }
      event.preventDefault()
      if (event.timeStamp - last > 150) {
        stepped = false
        distance = 0
      }
      last = event.timeStamp
      distance += getWheelScrollDeltaY(event, element.clientHeight)
      if (!stepped && Math.abs(distance) >= 16) {
        stepped = true
        onWheel(event)
      }
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [disabled, levels.length])

  return (
    <NativeChatSessionOptionWriteGroup
      busy={busy}
      className="relative flex min-w-0 items-center gap-1.5 border-l border-border pl-1.5 group-data-[terminal=true]/toolbar:order-first group-data-[terminal=true]/toolbar:basis-full group-data-[terminal=true]/toolbar:justify-end group-data-[terminal=true]/toolbar:border-l-0 group-data-[terminal=true]/toolbar:pl-0"
    >
      <ToggleGroup
        ref={track}
        type="single"
        variant="meter"
        size="xs"
        className="w-30 min-w-0 touch-pan-y select-none group-data-[compact=true]/toolbar:w-25"
        aria-label={label}
        disabled={disabled}
        value={value ?? ''}
        onValueChange={commit}
        onPointerDown={(event) => {
          if (disabled || busy || drag || !event.isPrimary || event.button !== 0) {
            return
          }
          const next = levelAt(event.clientX)
          if (next) {
            event.preventDefault()
            event.currentTarget.setPointerCapture(event.pointerId)
            setDrag({ pointerId: event.pointerId, value: next })
          }
        }}
        onPointerMove={(event) => {
          if (drag?.pointerId === event.pointerId) {
            const next = levelAt(event.clientX)
            if (next && next !== drag.value) {
              setDrag({ ...drag, value: next })
            }
          }
        }}
        onPointerUp={(event) => {
          if (drag?.pointerId === event.pointerId) {
            setDrag(null)
            commit(levels[preview]?.value)
          }
        }}
        onPointerCancel={(event) => {
          if (drag?.pointerId === event.pointerId) {
            setDrag(null)
          }
        }}
        onLostPointerCapture={(event) => {
          if (drag?.pointerId === event.pointerId) {
            setDrag(null)
          }
        }}
      >
        {levels.map((level, index) => {
          const name = nativeChatSessionChoiceLabel(level, say, 'effort')
          const digit = !disabled && index < 9 ? String(index + 1) : undefined
          return (
            <Tooltip key={level.value}>
              <TooltipTrigger asChild>
                <ToggleGroupItem
                  value={level.value}
                  aria-label={name}
                  data-effort-digit={digit}
                  aria-keyshortcuts={digit ? `${mac ? 'Alt' : 'Alt+Shift'}+${digit}` : undefined}
                  className="group/segment min-w-0 flex-1 cursor-pointer"
                >
                  <span
                    aria-hidden
                    className={cn(
                      'pointer-events-none mx-px h-1.5 w-full rounded-full bg-foreground/20 group-hover/segment:ring-1 group-hover/segment:ring-foreground/40 forced-colors:group-aria-checked/segment:bg-[Highlight]',
                      index <= filled && EFFORT_GRADIENT
                    )}
                    style={{
                      backgroundSize: `${levels.length * 100}% 100%`,
                      backgroundPositionX: `${(index / Math.max(1, levels.length - 1)) * 100}%`
                    }}
                  />
                </ToggleGroupItem>
              </TooltipTrigger>
              <TooltipContent>
                <span className="flex items-center gap-2">
                  {name}
                  {digit ? (
                    <ShortcutKeyCombo
                      keys={mac ? ['⌥', digit] : ['Alt', 'Shift', digit]}
                      size="compact"
                    />
                  ) : null}
                </span>
              </TooltipContent>
            </Tooltip>
          )
        })}
      </ToggleGroup>
      {/* Keep committed changes audible even when the toolbar hides the visual label. */}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {selected === -1 ? label : nativeChatSessionChoiceLabel(levels[selected], say, 'effort')}
      </span>
      {/* Reserve the widest name so switching levels never shifts the drag target. */}
      <span
        className={cn(
          'grid max-w-24 text-xs font-medium text-chat-foreground',
          // The expanded trigger already names the level. Float previews to avoid moving the track.
          selected !== -1 &&
            (drag
              ? 'group-data-[compact=false]/toolbar:absolute group-data-[compact=false]/toolbar:bottom-full group-data-[compact=false]/toolbar:right-0 group-data-[compact=false]/toolbar:bg-popover'
              : 'group-data-[compact=false]/toolbar:hidden')
        )}
        aria-hidden
      >
        {levels.map((level, index) => (
          <span
            key={level.value}
            aria-hidden
            className="invisible col-start-1 row-start-1 truncate"
          >
            {names[index]}
          </span>
        ))}
        <span className="col-start-1 row-start-1 truncate">{names[filled] ?? label}</span>
      </span>
    </NativeChatSessionOptionWriteGroup>
  )
}
