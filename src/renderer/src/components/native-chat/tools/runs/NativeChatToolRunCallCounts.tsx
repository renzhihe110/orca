import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { NATIVE_CHAT_TOOL_ACTIVITY_COPY } from '../../../../../../shared/native-chat/tools/native-chat-tool-activity'

/** Count failures separately from calls interrupted by Stop. */
export function NativeChatToolRunCallCounts({
  failed,
  interrupted
}: {
  failed: number
  interrupted: number
}): React.JSX.Element | null {
  const t = useTranslate()
  const marks = [
    failed > 0
      ? {
          text: t(
            'components.native-chat.tool.failedCount',
            NATIVE_CHAT_TOOL_ACTIVITY_COPY.failedCount,
            { value0: failed }
          ),
          label: t(
            'components.native-chat.tool.failedCallsLabel',
            NATIVE_CHAT_TOOL_ACTIVITY_COPY.failedCallsLabel,
            { value0: failed }
          )
        }
      : null,
    interrupted > 0
      ? {
          text: t(
            'components.native-chat.tool.interruptedCount',
            NATIVE_CHAT_TOOL_ACTIVITY_COPY.interruptedCount,
            { value0: interrupted }
          ),
          label: t(
            'components.native-chat.tool.interruptedCallsLabel',
            NATIVE_CHAT_TOOL_ACTIVITY_COPY.interruptedCallsLabel,
            { value0: interrupted }
          )
        }
      : null
  ].filter((mark) => mark !== null)
  if (marks.length === 0) {
    return null
  }
  return (
    /* Keep outcomes outside the truncated summary in narrow panes. */
    <span
      aria-label={marks.map((mark) => mark.label).join(', ')}
      className={cn(
        'shrink-0 rounded-full px-1.5 py-0.5 text-3xs leading-none font-medium tabular-nums',
        failed > 0 ? 'bg-chat-warning/12 text-chat-warning' : 'text-chat-foreground-faint'
      )}
    >
      {marks.map((mark) => mark.text).join(', ')}
    </span>
  )
}
