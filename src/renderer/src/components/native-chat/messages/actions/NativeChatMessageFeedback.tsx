import { useState } from 'react'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

type Rating = 'helpful' | 'unhelpful'

// Ratings stay with the desktop profile, including when a virtualized row remounts.
function readRating(key: string): Rating | null {
  try {
    const value = window.localStorage.getItem(key)
    return value === 'helpful' || value === 'unhelpful' ? value : null
  } catch {
    return null
  }
}

export function NativeChatMessageFeedback({ messageId }: { messageId: string }): React.JSX.Element {
  const t = useTranslate()
  const key = `orca.nativeChat.feedback.${messageId}`
  const [rating, setRating] = useState<Rating | null>(() => readRating(key))

  // The active button toggles off; selecting its sibling replaces the previous rating.
  function toggleRating(next: Rating): void {
    const value = rating === next ? null : next
    try {
      if (value === null) {
        window.localStorage.removeItem(key)
      } else {
        window.localStorage.setItem(key, value)
      }
      setRating(value)
      if (value !== null) {
        toast.success(t('components.native-chat.feedback.saved', 'Feedback saved on this device'))
      }
    } catch {
      toast.error(t('components.native-chat.feedback.failed', 'Could not save feedback'))
    }
  }

  const actions = [
    {
      value: 'helpful',
      label: t('components.native-chat.feedback.helpful', 'Helpful'),
      icon: ThumbsUp
    },
    {
      value: 'unhelpful',
      label: t('components.native-chat.feedback.unhelpful', 'Not helpful'),
      icon: ThumbsDown
    }
  ] as const

  return (
    <div
      role="group"
      aria-label={t('components.native-chat.feedback.label', 'Rate this response')}
      data-s4-control="feedback"
      className="ml-1 inline-flex items-center gap-0.5 border-s border-border ps-1"
    >
      {actions.map(({ value, label, icon: Icon }) => (
        <Tooltip key={value}>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={label}
              aria-pressed={rating === value}
              onClick={() => toggleRating(value)}
            >
              <Icon
                className={rating === value ? 'size-3.5 fill-current' : 'size-3.5'}
                aria-hidden
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {label}
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}
