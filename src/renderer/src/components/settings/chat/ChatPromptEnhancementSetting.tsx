import { useMemo } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { SourceControlAiSettingsPatch } from '../../../../../shared/source-control/ai/settings/source-control-ai-settings-types'
import { normalizeSourceControlAiSettings } from '../../../../../shared/source-control/ai/settings/source-control-ai-settings'
import { setSourceControlActionDefault } from '../../../../../shared/source-control/ai/recipes/source-control-ai-actions'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import { supportsPromptEnhancement } from '../../../../../shared/source-control/ai/generation/commit-message-agent-spec'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { matchesSettingsSearch } from '../search/settings-search'
import { SourceControlTextActionAgentPicker } from '../source-control/text-actions/SourceControlTextActionAgentPicker'
import { replayGlobalTextModelEdits } from '../source-control/text-actions/source-control-text-action-model-replay'
import { getPromptEnhancementSearchEntry } from './prompt-enhancement-settings-search'

export function ChatPromptEnhancementSetting({
  settings,
  writeSourceControlAiSettings,
  forceVisible
}: {
  settings: GlobalSettings
  writeSourceControlAiSettings: (patch: SourceControlAiSettingsPatch) => Promise<void>
  forceVisible: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const query = useAppStoreKey('settingsSearchQuery')
  const source = useMemo(
    () => normalizeSourceControlAiSettings(settings.sourceControlAi, settings.commitMessageAi),
    [settings.sourceControlAi, settings.commitMessageAi]
  )
  const entry = getPromptEnhancementSearchEntry(t)
  const agent = source.actions?.promptEnhancement?.agentId ?? null
  if (!forceVisible && !matchesSettingsSearch(query, [entry])) {
    return null
  }
  const saveFailed = () =>
    toast.error(
      t('settings.chat.promptEnhancement.saveFailed', 'Could not save the enhancement model.')
    )
  return (
    <SettingsGroup id={entry.targetSectionId} title={entry.title}>
      <SearchableSetting {...entry} forceVisible={forceVisible} className="max-w-none">
        <SettingsRow
          label={t('settings.chat.promptEnhancement.model', 'Enhancement model')}
          description={entry.description}
          control={
            <SourceControlTextActionAgentPicker
              actionId="promptEnhancement"
              agent={agent && supportsPromptEnhancement(agent) ? agent : null}
              source={source}
              defaultAgentLabel={t('settings.chat.promptEnhancement.chooseModel', 'Choose model')}
              draft={{
                commandInputTemplate: '{basePrompt}',
                agentArgs: '',
                modelChoice: source.modelOverridesByOperation?.promptEnhancement
              }}
              onAgentChange={(value) => {
                const agentId = isTuiAgent(value) && supportsPromptEnhancement(value) ? value : null
                // The shared queue merges changes with any model selection from the same picker.
                void writeSourceControlAiSettings((current) => ({
                  actions: setSourceControlActionDefault(current.actions, 'promptEnhancement', {
                    agentId
                  })
                })).catch(saveFailed)
              }}
              onChange={(_choice, _agentArgs, edits) => {
                if (edits?.length) {
                  void writeSourceControlAiSettings((current) => ({
                    modelOverridesByOperation: {
                      ...current.modelOverridesByOperation,
                      promptEnhancement: replayGlobalTextModelEdits(
                        current,
                        'promptEnhancement',
                        edits
                      )
                    }
                  })).catch(saveFailed)
                }
              }}
              writeSourceControlAiSettings={writeSourceControlAiSettings}
            />
          }
        />
      </SearchableSetting>
    </SettingsGroup>
  )
}
