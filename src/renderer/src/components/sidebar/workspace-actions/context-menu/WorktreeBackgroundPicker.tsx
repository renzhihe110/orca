import type { Worktree } from '#shared/worktree/types'
import { TabColorPickerRow } from '@/components/tab-bar/terminal-tabs/TabColorPickerRow'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Slider } from '@/components/ui/slider'
import { useTranslate } from '@/i18n/use-translate'
import { useWorktreeBackground } from '../../workspace-card/surface/worktree-background'

export function WorktreeBackgroundPicker({ worktree }: { worktree: Worktree }): React.JSX.Element {
  const t = useTranslate()
  const { color, opacity, save } = useWorktreeBackground(worktree)
  const label = t('auto.components.sidebar.WorktreeContextMenu.backgroundOpacity', 'Opacity')
  return (
    <>
      <TabColorPickerRow
        dropdownLabel={t(
          'auto.components.sidebar.WorktreeContextMenu.backgroundColor',
          'Workspace Background'
        )}
        selectedColor={color}
        onSelectColor={save}
      />
      <DropdownMenuItem
        disabled={!color}
        onSelect={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          // The menu owns up/down navigation. Left/right adjust the focused row without closing it.
          if (event.target !== event.currentTarget) {
            return
          }
          const next: Record<string, number> = {
            ArrowLeft: opacity - 1,
            ArrowRight: opacity + 1,
            Home: 0,
            End: 100
          }
          if (Object.hasOwn(next, event.key)) {
            event.preventDefault()
            event.stopPropagation()
            save(color, Math.max(0, Math.min(100, next[event.key])))
          }
        }}
      >
        <span className="shrink-0 text-2xs text-muted-foreground">{label}</span>
        <Slider
          className="h-5 min-w-16 flex-1"
          disabled={!color}
          value={[opacity]}
          thumbLabels={[label]}
          thumbValueLabels={[`${opacity}%`]}
          onValueChange={([value]) => save(color, value)}
          onKeyDown={(event) => {
            if (
              event.key.startsWith('Arrow') ||
              ['Home', 'End', 'PageUp', 'PageDown'].includes(event.key)
            ) {
              event.stopPropagation()
            }
          }}
        />
        <span className="w-9 text-right text-2xs text-muted-foreground tabular-nums">
          {opacity}%
        </span>
      </DropdownMenuItem>
    </>
  )
}
