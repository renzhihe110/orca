import type { NativeChatLaunchToolbar } from '../native-chat-composer-types'
import { NativeChatComposerDraftNotSavedIcon } from '../../drafts/NativeChatComposerDraftNotSavedIcon'
import { NativeChatRoomContext } from '../../native-chat-room-context'
import { memo, useContext } from 'react'
import { ArrowUp, CircleStop, CornerDownRight, ListEnd, Save, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { getNativeChatSendShortcutLabel } from '@/lib/keyboard/native-chat-send-shortcut-label'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { nativeChatSendShortcut } from '../../../../../../shared/native-chat/input/composer/native-chat-send-shortcut'
import type { NativeChatFollowUpBehavior } from '../../../../../../shared/native-chat/input/composer/native-chat-follow-up-behavior'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../../../shared/native-chat/input/native-chat-session-options'
import { NativeChatComposerPlanChip, useNativeChatPlanMode } from './NativeChatComposerPlanChip'
import {
  NativeChatComposerToolbar,
  type NativeChatComposerControl
} from './NativeChatComposerToolbar'
import {
  NativeChatSessionOptionPickers,
  type NativeChatSessionOptionPickersProps
} from '@/components/native-chat/session/options/controls/NativeChatSessionOptionPickers'
import type { NativeChatHarnessSwitchControl } from '../../session/options/structured/use-native-chat-harness-switch'
import { NativeChatComposerPermissionPicker } from '../../session/options/controls/NativeChatPermissionModePicker'
import { NativeChatComposerGoalChip } from './NativeChatComposerGoalChip'
import { NativeChatComposerSendStopButton } from './NativeChatComposerSendStopButton'
import { NativeChatAttachButton } from './NativeChatAttachButton'
import { NativeChatDictationButton } from './NativeChatDictationButton'
import { NativeChatPromptEnhancementButton } from './NativeChatPromptEnhancementButton'
import type { NativeChatPromptEnhancementAction } from './use-native-chat-prompt-enhancement'
import { NativeChatContextUsageRing } from '../../usage/NativeChatContextUsageRing'
import type { NativeChatContextUsageSummary } from '../../../../../../shared/native-chat/native-chat-context-usage-summary'
import type { NativeChatOptionPickerRequest } from '../../session/options/controls/native-chat-option-picker-request'
import type { NativeChatSteerChordPreview } from '../../../../../../shared/native-chat/input/composer/use-native-chat-steer-chord-preview'

export type NativeChatComposerActionsProps = {
  editSession?: { cancel: () => void; saveBlockedReason?: string }
  attachDisabled: boolean
  dictationDisabled: boolean
  sendDisabled: boolean
  /** The id of the line saying why Save is disabled, which the message box also points to. */
  saveReasonId?: string
  /** Shown on the disabled send button: what the user can do to send. */
  sendBlockedReason?: string | null
  /** Send was taken and is still going out: the button shows it working. */
  sendPending?: boolean
  /** Storage refused this draft; it is held in memory only. */
  draftNotSaved?: boolean
  isWorking: boolean
  /** The draft holds text or images: while the agent works, Send takes Stop's place. */
  hasDraft?: boolean
  /** While the agent works: what Cmd/Ctrl+Enter would do instead of a plain send, when it differs. */
  alternateSend?: NativeChatFollowUpBehavior
  /** This client's Stop request is in flight: the Stop control is disabled and says so. */
  isStopping?: boolean
  /** Escape was pressed once: Stop shows its key, over a typed draft's Send too. */
  escapeStopArmed?: boolean
  isDictating: boolean
  isDictationHoldMode: boolean
  onAttach: () => void
  onDictationToggle: () => void
  onDictationHoldStart: () => void
  onDictationHoldEnd: () => void
  onSend: () => void
  promptEnhancement?: NativeChatPromptEnhancementAction
  /** Cmd/Ctrl is held: Send names, and a click runs, what Cmd/Ctrl+Enter would do. */
  steerPreview?: NativeChatSteerChordPreview | null
  /** Sending into the running turn cancels it first: mid-turn steer previews read Interrupt & send. */
  steerInterrupts?: boolean
  onSteerPreview?: () => void
  onStop?: () => void
  stepEffortRef?: NativeChatSessionOptionPickersProps['stepEffortRef']
  sessionOptionsSurface: SessionOptionsSurface | null
  sessionOptionsSnapshot: SessionOptionDescriptor[]
  sessionOptionsPickerRequest?: NativeChatOptionPickerRequest | null
  harnessSwitch?: NativeChatHarnessSwitchControl | null
  focusComposer?: () => void
  /** Present while the composer is in goal mode; the chip calls it to leave. */
  onExitGoalMode?: () => void
  /** Absent until the session has reported or the transcript can estimate. */
  contextUsage?: NativeChatContextUsageSummary | null
  /** The chat's agent, whose permission modes the picker describes. */
  agent?: string
  /** A launch prompt: dictation is its only control, or the page's own row; launching is the panel's. */
  launchPrompt?: boolean | NativeChatLaunchToolbar
}

// Memoized: typing re-renders the composer per keystroke, and these controls rarely change with it.
export const NativeChatComposerActions = memo(function NativeChatComposerActions({
  editSession,
  attachDisabled,
  dictationDisabled,
  sendDisabled,
  saveReasonId,
  sendBlockedReason,
  sendPending = false,
  draftNotSaved,
  isWorking,
  hasDraft = false,
  alternateSend,
  isStopping = false,
  escapeStopArmed = false,
  isDictating,
  isDictationHoldMode,
  onAttach,
  onDictationToggle,
  onDictationHoldStart,
  onDictationHoldEnd,
  onSend,
  promptEnhancement,
  steerPreview = null,
  steerInterrupts = false,
  onSteerPreview,
  onStop,
  stepEffortRef,
  sessionOptionsSurface,
  sessionOptionsSnapshot,
  sessionOptionsPickerRequest,
  harnessSwitch,
  onExitGoalMode,
  contextUsage,
  focusComposer,
  agent,
  launchPrompt = false
}: NativeChatComposerActionsProps): React.JSX.Element {
  const t = useTranslate()
  useUiLanguageRevision()
  const sendShortcut = useAppStoreKey('settings', nativeChatSendShortcut)
  const saveReason =
    editSession && sendDisabled && saveReasonId ? editSession.saveBlockedReason : undefined
  const room = useContext(NativeChatRoomContext)
  const roomReplies = room?.replies
  const mode = useNativeChatPlanMode({
    surface: sessionOptionsSurface,
    snapshot: sessionOptionsSnapshot,
    focusComposer
  })
  // Like Enter, a typed draft sends while the agent works; Esc still stops.
  const preview =
    !escapeStopArmed && !editSession && (steerPreview === 'steer-queued' || !sendDisabled)
      ? steerPreview
      : null
  const stops = !preview && isWorking && (!hasDraft || escapeStopArmed)
  const pending = !preview && (stops ? isStopping : sendPending)
  const handleCriticalAction = (event: React.MouseEvent<HTMLButtonElement>): void => {
    // A second click must not trigger a different action after the first click updates the turn.
    if (event.detail > 1) {
      return
    }
    if (preview) {
      onSteerPreview?.()
    } else if (stops) {
      onStop?.()
    } else {
      onSend()
    }
  }
  const sendReason = stops || preview ? null : (sendBlockedReason ?? null)
  const alternateShortcut = getNativeChatSendShortcutLabel(sendShortcut, 'alternate')
  const alternateHint =
    !preview && !stops && alternateSend
      ? alternateSend === 'steer'
        ? steerInterrupts
          ? t(
              'components.native-chat.composer.alternateInterruptHint',
              '{{shortcut}} to interrupt & send',
              { shortcut: alternateShortcut }
            )
          : t('components.native-chat.composer.alternateSteerHint', '{{shortcut}} to steer', {
              shortcut: alternateShortcut
            })
        : t('components.native-chat.composer.alternateQueueHint', '{{shortcut}} to queue', {
            shortcut: alternateShortcut
          })
      : null
  // Enter sending is what people expect; only the other choices need saying.
  const plainHint =
    sendShortcut !== 'enter' && !preview && !stops && !editSession
      ? t('components.native-chat.composer.sendShortcutHint', '{{shortcut}} to send', {
          shortcut: getNativeChatSendShortcutLabel(sendShortcut)
        })
      : null
  const sendHint = [plainHint, alternateHint].filter(Boolean).join(' · ') || null
  const interruptsPreview =
    steerInterrupts && isWorking && (preview === 'steer' || preview === 'steer-queued')
  const queues =
    preview === 'queue' || (!preview && !stops && isWorking && alternateSend === 'steer')
  const actionLabel = stops
    ? isStopping
      ? t('components.native-chat.status.stopping', 'Stopping…')
      : t('components.native-chat.stop', 'Stop the agent')
    : pending
      ? t('components.native-chat.question.sending', 'Sending…')
      : queues
        ? t('components.native-chat.composer.previewQueue', 'Queue')
        : interruptsPreview
          ? t('components.native-chat.queuedMessages.interrupt', 'Interrupt & send')
          : preview === 'steer'
            ? t('components.native-chat.composer.previewSteer', 'Steer')
            : preview === 'steer-queued'
              ? t('components.native-chat.composer.previewSteerQueued', 'Steer queued')
              : t('components.native-chat.composer.send', 'Send')
  const ActionIcon = stops
    ? Square
    : queues
      ? ListEnd
      : interruptsPreview
        ? CircleStop
        : preview
          ? CornerDownRight
          : ArrowUp
  const actionDescription = sendReason ?? actionLabel
  // A Radix tooltip consumes Escape before the editor can interrupt an active turn.
  const runningHint = isWorking
    ? [actionDescription, sendHint].filter(Boolean).join('\n')
    : undefined
  const primary = editSession ? (
    <Button
      type="button"
      variant="composer-primary"
      size="sm"
      aria-label={t('components.native-chat.queuedMessages.save', 'Save')}
      aria-describedby={saveReason ? saveReasonId : undefined}
      className="group-data-[terminal=true]/toolbar:size-8 pointer-coarse:group-data-[terminal=true]/toolbar:size-10"
      disabled={sendDisabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={handleCriticalAction}
    >
      <span data-composer-primary-label>
        {t('components.native-chat.queuedMessages.save', 'Save')}
      </span>
      <span data-composer-primary-icon aria-hidden="true" className="hidden">
        <Save className="size-4" />
      </span>
    </Button>
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Keep the same button mounted while the action changes, including when it is disabled. */}
        <span className="inline-flex" title={runningHint}>
          <NativeChatComposerSendStopButton
            {...{
              stops,
              isStopping,
              escapeStopArmed,
              sendPending: pending,
              sendDisabled: !preview && sendDisabled,
              sendReason: actionDescription,
              preview
            }}
            sendIcon={<ActionIcon className="size-4" />}
            focusComposer={focusComposer}
            onClick={handleCriticalAction}
          />
        </span>
      </TooltipTrigger>
      {isWorking ? null : (
        <TooltipContent side="top" sideOffset={4} className="max-w-72">
          {actionDescription}
          {sendHint ? <div className="text-xs">{sendHint}</div> : null}
        </TooltipContent>
      )}
    </Tooltip>
  )

  const attach = <NativeChatAttachButton disabled={attachDisabled} onAttach={onAttach} />
  const dictation = (
    <NativeChatDictationButton
      disabled={dictationDisabled}
      isDictating={isDictating}
      isHoldMode={isDictationHoldMode}
      onToggle={onDictationToggle}
      onHoldStart={onDictationHoldStart}
      onHoldEnd={onDictationHoldEnd}
    />
  )
  const enhancement = promptEnhancement && (
    <NativeChatPromptEnhancementButton action={promptEnhancement} />
  )
  if (typeof launchPrompt === 'object') {
    return (
      <NativeChatComposerToolbar
        left={[
          {
            id: 'attach',
            content: launchPrompt.attach?.({ disabled: attachDisabled, onAttach }) ?? attach
          }
        ]}
        focusComposer={focusComposer}
        right={[
          { id: 'agent', content: launchPrompt.agent },
          { id: 'dictation', priority: 2, content: dictation }
        ]}
        primary={launchPrompt.primary}
      />
    )
  }
  if (launchPrompt) {
    return (
      <div className="flex items-center gap-0.5 text-muted-foreground">
        {attach}
        {enhancement}
        {dictation}
      </div>
    )
  }

  // A pick puts the caret back in the box, so Enter sends instead of opening the list again.
  const permissions = (afterPick?: () => void) => (
    <NativeChatComposerPermissionPicker
      surface={sessionOptionsSurface}
      snapshot={sessionOptionsSnapshot}
      {...(agent ? { agent } : {})}
      switchAgent={harnessSwitch?.pendingSwitch?.agent}
      focusComposer={afterPick}
    />
  )
  const left: NativeChatComposerControl[] = [
    { id: 'attach', priority: 6, content: attach },
    ...(roomReplies
      ? [
          {
            id: 'room-replies',
            priority: 6,
            content: roomReplies(focusComposer),
            overflow: roomReplies
          }
        ]
      : []),
    {
      id: 'permissions',
      priority: 5,
      content: permissions(focusComposer),
      overflow: permissions
    },
    ...(mode
      ? [
          {
            id: 'plan',
            priority: 4,
            content: <NativeChatComposerPlanChip control={mode} />,
            overflow: (close: () => void) => (
              <NativeChatComposerPlanChip control={mode} onExit={close} />
            )
          }
        ]
      : []),
    ...(onExitGoalMode
      ? [
          {
            id: 'goal',
            priority: 4,
            // Same as Plan: leaving via the focused chip must put the caret back in the box.
            content: (
              <NativeChatComposerGoalChip
                onExit={() => {
                  onExitGoalMode()
                  focusComposer?.()
                }}
              />
            ),
            overflow: (close: () => void) => (
              <NativeChatComposerGoalChip
                onExit={() => {
                  onExitGoalMode()
                  focusComposer?.()
                  close()
                }}
              />
            )
          }
        ]
      : [])
  ]
  const right: NativeChatComposerControl[] = [
    ...(promptEnhancement
      ? [
          {
            id: 'prompt-enhancement',
            priority: 3,
            content: enhancement,
            overflow: (close: () => void) => (
              <NativeChatPromptEnhancementButton action={promptEnhancement} closeOverflow={close} />
            )
          }
        ]
      : []),
    {
      id: 'model',
      content: (
        <NativeChatSessionOptionPickers
          stepEffortRef={stepEffortRef}
          surface={sessionOptionsSurface}
          snapshot={sessionOptionsSnapshot}
          isWorking={isWorking}
          pickerRequest={sessionOptionsPickerRequest}
          harnessSwitch={harnessSwitch}
          {...(agent ? { agent } : {})}
          focusComposer={focusComposer}
        />
      )
    },
    { id: 'dictation', priority: 2, content: dictation },
    ...(contextUsage || room?.holdsContextUsage
      ? [
          {
            id: 'context',
            // A room's ring holds its place: folding it away would move it, or leave an empty menu.
            priority: room?.holdsContextUsage ? undefined : 3,
            content: contextUsage ? (
              <NativeChatContextUsageRing usage={contextUsage} />
            ) : (
              <span aria-hidden className="size-7 pointer-coarse:size-11" />
            )
          }
        ]
      : []),
    ...(draftNotSaved
      ? // Keep the unsaved-draft warning visible even when space runs out.
        [{ id: 'draft', content: <NativeChatComposerDraftNotSavedIcon shown /> }]
      : []),
    ...(editSession
      ? [
          {
            id: 'cancel',
            priority: 3,
            content: (
              <Button type="button" variant="chat-ghost" size="sm" onClick={editSession.cancel}>
                {t('common.cancel', 'Cancel')}
              </Button>
            )
          }
        ]
      : [])
  ]
  const toolbar = (
    <NativeChatComposerToolbar
      left={left}
      focusComposer={focusComposer}
      right={right}
      primary={primary}
    />
  )
  if (!saveReason) {
    return toolbar
  }
  // Its own line above the toolbar, ending at Save, so narrow columns never push Cancel aside.
  return (
    <>
      <p id={saveReasonId} className="w-full text-right text-xs text-muted-foreground">
        {saveReason}
      </p>
      {toolbar}
    </>
  )
})
