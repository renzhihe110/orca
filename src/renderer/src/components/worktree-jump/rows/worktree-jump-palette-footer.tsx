import { handlePaletteButtonKeyDown } from '@/components/cmd-j/palette-button-keydown'
import { hasPaletteFilterChoices } from '@/components/cmd-j/palette-filter-options'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { WorktreeJumpPaletteController } from '../use-worktree-jump-palette-controller'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { cn } from '@/lib/class-names'

export function PaletteFooter({
  controller,
  selectedTask,
  hasRows,
  showEmptyState,
  loading,
  resultSummary
}: {
  controller: WorktreeJumpPaletteController
  selectedTask: boolean
  hasRows: boolean
  showEmptyState: boolean
  loading: boolean
  resultSummary: string
}): React.JSX.Element {
  const t = useTranslate()
  const { scoped, botsEnabled } = controller.botScope
  const modKey = navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl'
  const { query, filterActive, emojiInput, focusPaletteInput } = controller
  const showClearSearch = showEmptyState && query.trim() !== '' && !filterActive
  const clearSearch = (): void => {
    emojiInput.handleValueChange('')
    focusPaletteInput()
  }
  // Match the result rows' end inset with or without a scrollbar.
  return (
    <div
      data-slot="palette-footer"
      className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border/60 py-2 pl-[25px] pr-[calc(25px+var(--palette-scrollbar-gutter,0px))] text-2xs text-muted-foreground"
    >
      {showClearSearch ? (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="-ml-2"
          onKeyDown={handlePaletteButtonKeyDown}
          onClick={clearSearch}
        >
          {t('settings.search.clear', 'Clear search')}
        </Button>
      ) : (
        <span className="min-w-0 tabular-nums">
          {loading
            ? t('worktreeJumpPalette.loadingResults', 'Loading search results')
            : resultSummary}
        </span>
      )}
      <div
        data-slot="palette-footer-hints"
        className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-1.5 gap-y-1"
      >
        {hasRows ? (
          <>
            <PaletteFooterHint
              keys={['↑↓']}
              label={t('auto.components.WorktreeJumpPalette.ac037cfac2', 'Move')}
            />
            <PaletteFooterHint
              keys={[t('auto.components.WorktreeJumpPalette.f65d992a11', 'Enter')]}
              label={t('auto.components.WorktreeJumpPalette.45def60329', 'Open')}
            />
          </>
        ) : null}
        {selectedTask ? (
          <PaletteFooterHint
            data-slot="palette-footer-create-hint"
            className="hidden @[441px]/palette:inline-flex"
            keys={[modKey, 'Enter']}
            label={t('worktreeJumpPalette.taskCreate', 'Create workspace')}
          />
        ) : null}
        {scoped ? (
          <PaletteFooterHint
            keys={['⌫']}
            label={t('bots.palette.showEverything', 'Show everything')}
          />
        ) : (
          <>
            {hasPaletteFilterChoices(controller.filterModel) ? (
              <PaletteFooterHint
                keys={[t('worktreeJumpPalette.filter.tabKey', 'Tab')]}
                label={t('worktreeJumpPalette.filter.label', 'Filter')}
              />
            ) : null}
            {botsEnabled ? (
              <PaletteFooterHint
                className="hidden @[441px]/palette:inline-flex"
                keys={['@']}
                label={t('bots.palette.footerBots', 'Bots')}
              />
            ) : null}
          </>
        )}
        <PaletteFooterHint
          keys={[t('auto.components.WorktreeJumpPalette.66b5a67bee', 'Esc')]}
          label={t('auto.components.WorktreeJumpPalette.75499e01d9', 'Close')}
        />
      </div>
    </div>
  )
}

/** Use the same caps as the app's menus, including for chords with a platform modifier. */
function PaletteFooterHint({
  keys,
  label,
  className,
  'data-slot': slot
}: {
  keys: string[]
  label: string
  className?: string
  'data-slot'?: string
}): React.JSX.Element {
  return (
    <span
      data-slot={slot}
      className={cn('inline-flex items-center gap-1 text-3xs whitespace-nowrap', className)}
    >
      <ShortcutKeyCombo keys={keys} size="compact" />
      <span>{label}</span>
    </span>
  )
}
