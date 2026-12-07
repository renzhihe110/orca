import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { PROMPT_ENHANCEMENT_SETTINGS_SECTION } from '../../../../../shared/native-chat/input/composer/native-chat-prompt-enhancement'
import type { SettingsSearchEntry } from '../search/settings-search'

// Search and the composer's setup button land on the same settings card.
export function getPromptEnhancementSearchEntry(t: Translate = translate): SettingsSearchEntry {
  return {
    targetSectionId: PROMPT_ENHANCEMENT_SETTINGS_SECTION,
    title: t('settings.chat.promptEnhancement.title', 'Prompt enhancement'),
    description: t(
      'settings.chat.promptEnhancement.description',
      'Rewrite the current draft using a model you choose.'
    ),
    keywords: [t('settings.chat.promptEnhancement.model', 'Enhancement model')]
  }
}
