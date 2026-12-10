import { useId } from 'react'
import { ChevronDown, ChevronRight, FileDiff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { NATIVE_CHAT_TURN_DIFF_SETTING_SECTION_ID } from '../../../settings/chat/native-chat-turn-diff-setting-target'
import { DiffLineCounts } from '../../../right-sidebar/source-control/listing/diff-line-counts'
import { NativeChatDiffCard } from './NativeChatDiffCard'
import { warmNativeChatDiffCard } from './native-chat-diff-card-body-preload'
import { nativeChatFileType } from '../../../../../../shared/native-chat/attachments/native-chat-text-attachment-references'
import { NativeChatFileCard } from '../../files/NativeChatFileCard'
import { useNativeChatChangedFileOpen } from '../../files/use-native-chat-changed-file-open'
import { useNativeChatFileOpen } from '../../links/actions/native-chat-link-click-context'
import { getRelativePathInsideRoot } from '@/lib/path'
import { NativeChatExpandable } from '../../messages/disclosure/NativeChatExpandable'
import {
  NativeChatCardHideButton,
  NATIVE_CHAT_HIDEABLE_CARD_CLASS
} from '../../messages/disclosure/NativeChatCardHideButton'
import { useNativeChatDisclosure } from '../../messages/disclosure/native-chat-disclosure-store'
import { nativeChatTimelineChevronStateClass } from '../../messages/events/native-chat-timeline-row'
import { nativeChatEditFileBaseName } from '../../../../../../shared/native-chat/tools/native-chat-edit-model'

import {
  NATIVE_CHAT_TURN_DIFF_FILE_LIMIT,
  nativeChatTurnDiffEditFile,
  type NativeChatTurnDiff,
  type NativeChatTurnDiffFile
} from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'

function TurnDiffFilePatches({ file }: { file: NativeChatTurnDiffFile }): React.JSX.Element {
  return (
    <div className="pl-1.5">
      {file.edits.map((edit) => {
        const patch = nativeChatTurnDiffEditFile(edit)
        return patch ? (
          <NativeChatDiffCard
            key={`${edit.target.messageId}:${edit.target.editKey}:${edit.fileIndex}`}
            file={patch}
            initialOpen
            disclosureKey={`turn-diff-card:${edit.target.messageId}:${edit.target.editKey}:${edit.fileIndex}`}
          />
        ) : null
      })}
    </div>
  )
}

function TurnDiffFileRow({
  file,
  hideButton
}: {
  file: NativeChatTurnDiffFile
  hideButton?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const name = nativeChatEditFileBaseName(file.path)
  const disclosureKey = `turn-diff:${file.edits[0]?.target.messageId}:${file.path}`
  const { open, setOpen } = useNativeChatDisclosure(disclosureKey, false)
  // Deleted by this turn: nothing to open, though the chevron still shows what it removed.
  const openAction = useNativeChatChangedFileOpen(file.path, !file.deleted)
  const worktreePath = useNativeChatFileOpen()?.worktreePath ?? null
  // Agents often name files absolutely; the chat's own directory is noise in a narrow row.
  const shownPath = getRelativePathInsideRoot(file.path, worktreePath) ?? file.path
  const showDiffLabel = t('components.native-chat.turnDiff.showDiff', 'Show diff: {{path}}', {
    path: file.path
  })
  return (
    <li>
      <div
        data-native-chat-changed-file={file.path}
        className="group/timeline-row flex min-w-0 items-center gap-1"
      >
        <NativeChatFileCard
          variant="row"
          path={file.path}
          name={name}
          detail={shownPath.slice(0, -name.length)}
          meta={
            file.deleted
              ? t('components.native-chat.turnDiff.deleted', 'Deleted')
              : nativeChatFileType(file.path)
          }
          action={openAction}
        />
        {/* Reserve the same trailing columns even for files without line counts. */}
        <DiffLineCounts added={file.added} removed={file.removed} layout="columns" tone="chat" />
        {hideButton}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              className="shrink-0"
              aria-expanded={open}
              aria-label={showDiffLabel}
              onClick={() => setOpen(!open)}
              // Its patches open with the row, before a card of theirs could load the grammar.
              onPointerEnter={() => warmNativeChatDiffCard(file.path)}
              onFocus={() => warmNativeChatDiffCard(file.path)}
            >
              <ChevronRight
                aria-hidden
                className={cn('size-3.5', nativeChatTimelineChevronStateClass(open))}
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">{showDiffLabel}</TooltipContent>
        </Tooltip>
      </div>
      <NativeChatExpandable open={open}>
        <TurnDiffFilePatches file={file} />
      </NativeChatExpandable>
    </li>
  )
}

export function NativeChatTurnDiffRollup({
  diff
}: {
  diff: NativeChatTurnDiff
}): React.JSX.Element {
  const t = useTranslate()
  const listId = useId()
  const { open: showAll, setOpen: setShowAll } = useNativeChatDisclosure(
    `turn-diff-files:${diff.files[0]?.edits[0]?.target.messageId}`,
    false
  )
  // The collapsed card shows five rows even when only one file remains.
  const remaining = diff.files.length - NATIVE_CHAT_TURN_DIFF_FILE_LIMIT
  const files = showAll ? diff.files : diff.files.slice(0, NATIVE_CHAT_TURN_DIFF_FILE_LIMIT)
  const hideButton = (
    <NativeChatCardHideButton
      updates={{ nativeChatTurnDiffSummary: false }}
      settingSectionId={NATIVE_CHAT_TURN_DIFF_SETTING_SECTION_ID}
      hiddenMessage={t(
        'components.native-chat.turnDiff.hidden',
        "Orca won't show turn diffs anymore"
      )}
    />
  )
  // One whole file is its own summary: the row alone, one line tall, carries the Hide button.
  const single = diff.files.length === 1 && !diff.truncated
  return (
    <div
      data-native-chat-turn-diff-summary=""
      className={`${NATIVE_CHAT_HIDEABLE_CARD_CLASS} rounded-lg border border-chat-code-border bg-chat-code-surface/40 text-xs text-chat-foreground-faint ${single ? 'p-1' : 'p-2'}`}
    >
      {single ? null : (
        <div className="mb-1 flex min-w-0 items-center gap-1.5 border-b border-chat-code-border px-1 pb-1.5">
          <FileDiff aria-hidden className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate font-medium text-chat-foreground">
            {t('components.native-chat.turnDiff.changedFiles', '{{count}} changed files', {
              count: diff.files.length,
              defaultValue_one: '{{count}} changed file'
            })}
          </span>
          <DiffLineCounts added={diff.added} removed={diff.removed} size="sm" tone="chat" />
          {diff.truncated ? (
            <span className="truncate">
              {t('components.native-chat.turnDiff.partial', 'Partial diff')}
            </span>
          ) : null}
          {hideButton}
        </div>
      )}
      <ul id={listId} className="space-y-0.5">
        {files.map((file) => (
          <TurnDiffFileRow
            key={file.path}
            file={file}
            hideButton={single ? hideButton : undefined}
          />
        ))}
      </ul>
      {remaining > 0 ? (
        <div className="mt-1 text-chat-foreground">
          <Button
            type="button"
            variant="disclosure"
            size="xs"
            className="w-full"
            aria-controls={listId}
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            <ChevronDown aria-hidden className={showAll ? 'size-3.5 rotate-180' : 'size-3.5'} />
            {showAll
              ? t('components.native-chat.turnDiff.showLess', 'Show less')
              : t('components.native-chat.turnDiff.showMoreFiles', 'Show {{count}} more', {
                  count: remaining
                })}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
