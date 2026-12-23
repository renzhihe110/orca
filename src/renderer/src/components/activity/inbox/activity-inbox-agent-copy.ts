import type { Translate } from '@/i18n/use-translate'
import type { ActivityInboxEntry } from './activity-inbox-entries'
import { markdownPlainText } from '../../../../../shared/markdown/markdown-plain-text'
import {
  activityThreadRowCopy,
  threadAgentStateLabel
} from '../threads/activity-thread-presentation'
export function inboxAgentCopy(
  entry: Extract<ActivityInboxEntry, { kind: 'agent' }>,
  t: Translate
) {
  const { thread, bot } = entry
  const { taskTitle, statusLine, statusKind, needsAttention, workspaceLabel } =
    activityThreadRowCopy(thread, t)
  const where = bot ? taskTitle : workspaceLabel
  const stateLabel = threadAgentStateLabel(thread, t)
  const toDo = entry.todo && !entry.gone
  // A pane that needs a restart still uses the generic to-do label.
  const stateBadge =
    toDo && needsAttention && thread.migrationUnsupportedPtyId === undefined
      ? stateLabel
      : undefined
  return {
    taskTitle,
    line:
      stateBadge && statusKind === 'state'
        ? null
        : statusKind === 'message'
          ? markdownPlainText(statusLine)
          : statusLine,
    context: [stateBadge ? null : stateLabel, where].filter(Boolean).join(' · '),
    badge: stateBadge ?? (toDo ? t('activityInbox.toDo', 'To do') : undefined)
  }
}
