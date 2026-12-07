import { Sparkles, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { NativeChatPromptEnhancementAction } from './use-native-chat-prompt-enhancement'

export function NativeChatPromptEnhancementButton({
  action,
  closeOverflow
}: {
  action: NativeChatPromptEnhancementAction
  closeOverflow?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const pending = action.state === 'pending'
  const restore = action.state === 'restore'
  const label = pending
    ? t('components.native-chat.composer.promptEnhancement.pending', 'Enhancing prompt')
    : restore
      ? t('components.native-chat.composer.promptEnhancement.restore', 'Restore original prompt')
      : action.state === 'setup'
        ? t('components.native-chat.composer.promptEnhancement.setup', 'Set up prompt enhancement')
        : t('components.native-chat.composer.promptEnhancement.enhance', 'Enhance prompt')
  const Icon = restore ? Undo2 : Sparkles
  const button = (
    <Button
      type="button"
      variant="ghost"
      size={closeOverflow ? 'sm' : 'icon-xs'}
      aria-label={label}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onClick={() => {
        if (!pending) {
          closeOverflow?.()
          action.onClick()
        }
      }}
    >
      {pending ? (
        <LoadingSpinner className="size-4" />
      ) : (
        <Icon aria-hidden="true" className="size-4" />
      )}
      {closeOverflow ? label : null}
    </Button>
  )
  // Overflow already shows the label. The compact icon exposes the same name on keyboard focus.
  return closeOverflow ? (
    button
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
