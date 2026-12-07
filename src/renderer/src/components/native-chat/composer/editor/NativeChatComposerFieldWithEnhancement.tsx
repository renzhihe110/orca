import type { NativeChatComposerFieldProps } from '../../native-chat-composer-field-props'
import { useNativeChatPromptEnhancement } from '../controls/use-native-chat-prompt-enhancement'
import { NativeChatComposerField } from './NativeChatComposerField'

/** Connects the main chat's draft to the toolbar action and its inline notice. */
export function NativeChatComposerFieldWithEnhancement(
  props: NativeChatComposerFieldProps
): React.JSX.Element {
  const enhancement = useNativeChatPromptEnhancement({
    enabled: !props.editSession && !props.disabled,
    sendPending: props.sendPending,
    scopeKey: props.draftScopeKey,
    draft: props.draft,
    inputRef: props.textareaRef
  })
  return (
    <NativeChatComposerField
      {...props}
      promptEnhancement={enhancement.action}
      notices={enhancement.notice ? [...props.notices, enhancement.notice] : props.notices}
    />
  )
}
