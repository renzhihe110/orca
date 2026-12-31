import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import { UI_LANGUAGE_NATIVE_NAMES } from '../../shared/i18n/ui-language'
import { HEX_COLOR_RE } from '../../shared/color/color-validation'
import { normalizeTerminalCustomThemes } from '../../shared/terminal-themes/terminal-custom-themes'
import { record, type Section, type Values } from '../../shared/config-transfer/types'
import { isTuiAgent } from '../../shared/agent-launch/catalog/tui-agent-config'
import {
  getCommitMessageAgentSpec,
  supportsPromptEnhancement
} from '../../shared/source-control/ai/generation/commit-message-agent-spec'
import { getAgentSessionOptionLaunchCatalog } from '../../shared/agent-session/options/agent-session-option-catalog'

type Check = (value: unknown) => boolean
const bool: Check = (v) => typeof v === 'boolean'
const range =
  (min: number, max: number): Check =>
  (v) =>
    typeof v === 'number' && v >= min && v <= max
const choice =
  (...values: string[]): Check =>
  (v) =>
    typeof v === 'string' && values.includes(v)
const font: Check = (v) => typeof v === 'string' && /^[\p{L}\p{N} ._+,'"-]{0,160}$/u.test(v)
const color: Check = (v) => typeof v === 'string' && HEX_COLOR_RE.test(v)
const text: Check = (v) => typeof v === 'string' && /^[^\p{C}]{1,160}$/u.test(v)
const opacity = range(0, 1)
const ligatures = choice('auto', 'on', 'off')

// A new upstream preference stays private until an explicit validator is added here.
const groups = {
  appearance: {
    theme: choice('system', 'dark', 'light'),
    uiLanguage: choice(...Object.keys(UI_LANGUAGE_NATIVE_NAMES)),
    leftSidebarAppearanceMode: choice('default', 'match-terminal', 'tinted'),
    leftSidebarTintColor: color,
    leftSidebarTintOpacity: range(0, 0.35),
    windowMaterial: choice('off', 'translucent', 'blur'),
    appFontFamily: font
  },
  editor: {
    editorFontFamily: font,
    editorFontSize: range(10, 24),
    editorFontWeight: range(100, 900),
    editorLineHeight: range(1, 3),
    editorLigatures: ligatures,
    editorAutoSave: bool,
    editorAutoSaveDelayMs: range(0, 60000),
    editorMinimapEnabled: bool,
    editorInlineBlame: bool,
    editorWordWrap: bool,
    richMarkdownSpellcheckEnabled: bool,
    markdownDefaultViewMode: choice('rich', 'source'),
    markdownReviewToolsEnabled: bool,
    editorKeybindings: choice('default', 'vim')
  },
  terminal: {
    terminalFontFamily: font,
    terminalFontSize: range(6, 72),
    terminalFontWeight: range(100, 900),
    terminalFontWeightBold: range(100, 900),
    terminalLineHeight: range(1, 3),
    terminalLigatures: ligatures,
    terminalCursorStyle: choice('bar', 'block', 'underline'),
    terminalCursorBlink: bool,
    terminalThemeLight: text,
    terminalThemeDark: text,
    terminalUseSeparateLightTheme: bool,
    terminalInactivePaneOpacity: opacity,
    terminalActivePaneOpacity: opacity,
    terminalBackgroundOpacity: opacity,
    terminalPaneOpacityTransitionMs: range(0, 2000),
    terminalCursorOpacity: opacity,
    terminalPaddingX: range(0, 100),
    terminalPaddingY: range(0, 100),
    terminalDividerColorDark: color,
    terminalDividerColorLight: color,
    terminalScrollSensitivity: range(0.1, 100),
    terminalFastScrollSensitivity: range(0.1, 100),
    terminalMouseHideWhileTyping: bool,
    terminalFocusFollowsMouse: bool,
    terminalCustomThemes: Array.isArray
  },
  chat: {
    nativeChatQueueFollowUps: bool,
    nativeChatComposerSpellcheck: bool,
    nativeChatScrollToLatestOnSend: bool,
    nativeChatTurnDiffSummary: bool,
    nativeChatCiResultLines: bool,
    nativeChatMarkNewMessages: bool,
    nativeChatComposerMarkdown: bool,
    nativeChatPromptSuggestions: bool,
    nativeChatComposerDetails: bool,
    nativeChatContinueInTerminalButton: bool
  },
  layout: {
    rightSidebarOpenByDefault: bool,
    showTitlebarAppName: bool,
    showTasksButton: bool,
    showAutomationsButton: bool,
    showSkillsButton: bool,
    showMobileButton: bool,
    showPinnedWorktreesInGroups: bool,
    ctrlTabOrderMode: choice('mru', 'sequential')
  }
} satisfies Partial<Record<Section, Partial<Record<keyof GlobalSettings, Check>>>>

type Field = { section: Section; path: string[]; check: Check }
const fields = new Map<string, Field>()
function add(section: Section, path: string[], check: Check): void {
  fields.set(path.map(encodeURIComponent).join('/'), { section, path, check })
}
for (const [section, entries] of Object.entries(groups)) {
  // The entries above are checked against Section at declaration.
  for (const [key, check] of Object.entries(entries)) {
    add(section as Section, [key], check)
  }
}
for (const [key, check] of Object.entries({
  enabled: bool,
  agentTaskComplete: bool,
  agentNeedsInput: bool,
  terminalBell: bool,
  suppressWhenFocused: bool,
  notifyHiddenWorkspaces: bool,
  dockUnreadBadge: bool,
  customSoundVolume: range(0, 100),
  customSoundId: choice(
    'system',
    'none',
    'two-tone',
    'bong',
    'thump',
    'blip',
    'sonar',
    'blop',
    'ding',
    'clack',
    'beep'
  )
})) {
  add('notifications', ['notifications', key], check)
}
for (const [key, check] of Object.entries({
  fontFamily: font,
  fontSize: range(12, 28),
  codeFontSize: range(10, 24),
  lineHeight: range(1.2, 2.2),
  contrast: range(50, 150),
  width: choice('comfortable', 'wide', 'full'),
  matchTerminalInterface: bool
})) {
  add('chat', ['nativeChatAppearance', key], check)
}

const enhancement = ['sourceControlAi', 'modelOverridesByOperation', 'promptEnhancement']
add(
  'enhancement',
  ['sourceControlAi', 'actions', 'promptEnhancement', 'agentId'],
  (v) => isTuiAgent(v) && supportsPromptEnhancement(v)
)

// Build paths from known agents only. Never accept arbitrary nested paths from a package.
export function portableFields(settings: GlobalSettings, input: Values = {}): Map<string, Field> {
  const result = new Map(fields)
  const agents = new Set([
    ...Object.keys(settings.agentLaunchChoices ?? {}),
    ...Object.keys(settings.nativeChatSessionOptions ?? {}),
    ...Object.keys(
      settings.sourceControlAi?.modelOverridesByOperation?.promptEnhancement
        ?.selectedModelByAgent ?? {}
    ),
    ...Object.keys(input).map((key) => key.split('/').at(-1) ?? '')
  ])
  for (const agent of agents) {
    if (!isTuiAgent(agent)) {
      continue
    }
    const catalog = getAgentSessionOptionLaunchCatalog(agent)
    const discovered =
      settings.sourceControlAi?.discoveredModelsByAgentByHost?.local?.[agent] ??
      settings.sourceControlAi?.discoveredModelsByAgent?.[agent] ??
      []
    const known = [...discovered, ...(getCommitMessageAgentSpec(agent)?.models ?? [])]
    const model: Check = (v) =>
      typeof v === 'string' &&
      /^[a-zA-Z0-9][a-zA-Z0-9._+:/@-]{0,199}$/.test(v) &&
      !Object.hasOwn(Object.prototype, v) &&
      (!!catalog?.models.some((item) => item.id === v) || known.some((item) => item.id === v))
    const effortFor =
      (id: unknown): Check =>
      (value) => {
        if (id !== undefined && id !== null && !model(id)) {
          return false
        }
        const options =
          catalog?.models.find((item) => item.id === id)?.options ?? catalog?.unknownModelOptions
        const kind = options?.find((item) => item.id === 'effort')?.kind
        if (kind?.type === 'select') {
          return kind.choices.some((item) => item.value === value)
        }
        return known.some(
          (item) => item.id === id && item.thinkingLevels?.some((level) => level.id === value)
        )
      }
    const effort = effortFor(
      Object.hasOwn(input, `model/${agent}`)
        ? input[`model/${agent}`]
        : settings.agentLaunchChoices?.[agent]?.model
    )
    result.set(`model/${agent}`, {
      section: 'models',
      path: ['agentLaunchChoices', agent, 'model'],
      check: model
    })
    result.set(`effort/${agent}`, {
      section: 'models',
      path: ['agentLaunchChoices', agent, 'options', 'effort'],
      check: effort
    })
    if (supportsPromptEnhancement(agent)) {
      result.set(`enhancement/${agent}`, {
        section: 'enhancement',
        path: [...enhancement, 'selectedModelByAgent', agent],
        check: model
      })
      const selected =
        settings.sourceControlAi?.modelOverridesByOperation?.promptEnhancement
          ?.selectedModelByAgent?.[agent]
      for (const id of new Set([selected, input[`enhancement/${agent}`]])) {
        if (typeof id !== 'string' || !model(id)) {
          continue
        }
        result.set(`enhancementEffort/${encodeURIComponent(id)}/${agent}`, {
          section: 'enhancement',
          path: [...enhancement, 'selectedThinkingByModel', id],
          check: effortFor(id)
        })
      }
    }
    const interactive = ['nativeChatSessionOptions', agent, 'interactive']
    result.set(`chatModel/${agent}`, {
      section: 'models',
      path: [...interactive, 'model'],
      check: model
    })
    const saved = settings.nativeChatSessionOptions?.[agent]?.interactive
    for (const id of new Set([saved?.model, input[`chatModel/${agent}`]])) {
      if (typeof id !== 'string' || !model(id)) {
        continue
      }
      result.set(`chatEffort/${encodeURIComponent(id)}/${agent}`, {
        section: 'models',
        path: [...interactive, 'valuesByModel', id, 'effort'],
        check: effortFor(id)
      })
    }
  }
  return result
}

export function getLeaf(settings: GlobalSettings, field: Field): unknown {
  let value: unknown = settings
  for (const key of field.path) {
    if (!record(value) || !Object.hasOwn(value, key)) {
      return null
    }
    value = value[key]
  }
  return value ?? null
}

// Copy only the edited branch so host choices, templates and unrelated preferences survive.
export function setLeaf(
  patch: Values,
  current: GlobalSettings,
  field: Field,
  value: unknown
): void {
  let cursor = patch
  let source: unknown = current
  for (const key of field.path.slice(0, -1)) {
    source = record(source) ? source[key] : undefined
    const branch = cursor[key]
    const next: Values = { ...(record(branch) ? branch : record(source) ? source : {}) }
    cursor[key] = next
    cursor = next
  }
  const key = field.path.at(-1)
  if (!key) {
    throw new Error('Empty preference path')
  }
  if (value === null && field.path.length > 1) {
    delete cursor[key]
  } else {
    cursor[key] = value ?? undefined
  }
}

// Source filenames can include private paths. Only palette data travels between machines.
export function palettes(value: unknown) {
  const themes = normalizeTerminalCustomThemes(value)
  if (!Array.isArray(value) || themes.length !== value.length) {
    throw new Error('Invalid terminal themes')
  }
  return themes.map(({ id, name, source, mode, terminal, importedAt }) => ({
    id,
    name,
    source,
    mode,
    terminal,
    importedAt
  }))
}
