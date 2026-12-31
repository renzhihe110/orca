import { Check } from 'lucide-react'
import type { AgentPickerSetup } from '#shared/agent-launch/picker/agent-launch-picker-search'
import { CommandItem } from '@/components/ui/command'
import { useTranslate } from '@/i18n/use-translate'
import { translatedSessionChoiceLabel } from '../native-chat/session/options/controls/native-chat-session-option-labels-text'
import { AgentVariantIcon } from './icons/AgentVariantIcon'

export type RecentModelRow = AgentPickerSetup & {
  key: string
  current: boolean
  level: AgentPickerSetup['model']['efforts'][number]
}

export function AgentPickerRecentModels({
  rows,
  disabled,
  onPick
}: {
  rows: readonly RecentModelRow[]
  disabled?: boolean
  onPick: (row: RecentModelRow) => void
}) {
  const t = useTranslate()
  return (
    <>
      <div className="flex h-7 items-center px-2.5 text-2xs font-medium text-muted-foreground">
        {t('agentPicker.recentModels', 'Recently used')}
      </div>
      {!rows.length ? (
        <div role="status" className="px-2.5 py-2 text-xs text-muted-foreground">
          {t('agentPicker.noRecentModels', 'Select an agent on the left to choose a model.')}
        </div>
      ) : null}
      {rows.map((row) => (
        <CommandItem
          key={row.key}
          value={row.key}
          selection="palette"
          aria-label={row.label}
          disabled={disabled}
          data-current={row.current}
          aria-current={row.current || undefined}
          onMouseDown={(event) => event.preventDefault()}
          onSelect={() => onPick(row)}
        >
          <AgentVariantIcon agent={row.entry.agent} size={16} className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate" title={row.label}>
            {row.model.label}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {translatedSessionChoiceLabel(row.level, 'effort')}
          </span>
          <span className="flex size-3.5 shrink-0 items-center justify-center">
            {row.current ? <Check className="size-3.5 text-muted-foreground" /> : null}
          </span>
        </CommandItem>
      ))}
    </>
  )
}
