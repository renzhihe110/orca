import { useEffect, useMemo } from 'react'
import { useShallow } from '@/store/shallow'
import { buildAppFontFamily } from '@/app-shell/appearance/app-font-family'
import { applyCodeFontSmoothing } from '@/lib/editor/appearance/code-font-smoothing'
import { applyMarkdownCodeFontFamily } from '@/lib/editor/appearance/markdown-code-font'
import { useSplitDividerSetting } from '@/hooks/theme/use-split-divider-setting'
import { rebuildAllTerminalWebglRenderers } from '@/lib/pane-manager/pane-manager-registry'
import { applyThemeBackground, setThemeBackgroundOpacity } from './theme-background'
import { syncRootCssNumber } from './root-css-number'
import { syncThemeBackgroundVideo } from './theme-background-video'
import { usePrefersReducedMotion } from '../../hooks/theme/usePrefersReducedMotion'
import { useWindowActive } from '../../lib/window-activity/use-window-active'
import { tolerantPluginThemeBackgroundRegistration } from '../../../../shared/plugins/artifacts/plugin-theme-background'
import {
  findCodeEditorTheme,
  paintCodeEditorColors,
  resolveCodeEditorTheme
} from '../../lib/editor/appearance/code-editor-theme'
import { browserColorProbe } from './plugin-theme-tokens'
import {
  TINTED_HOST_PILL_OUTLINE_MIX_TOKEN,
  tintedSidebarHostPillOutlineMix
} from './left-sidebar-appearance'
import { useCodeEditorThemeStore } from '../../store/appearance/code-editor-theme'
import { useAppThemePaint } from './use-app-theme-paint'
import {
  usePluginAppThemeSync,
  usePluginTerminalPaletteRefresh
} from '../../store/plugins/appearance/plugin-themes'
import { usePluginIconThemeActivation } from '../../store/plugins/appearance/plugin-icon-themes'
import { usePluginFontRegistration } from '../../store/plugins/appearance/plugin-fonts'
import { scheduleRuntimeGraphSync } from '../../runtime/sync-runtime-graph/graph-sync-scheduler'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { useReduceVisualEffects } from '@/hooks/theme/use-reduce-visual-effects'
import { useMediaQuery } from '@/hooks/use-media-query'
import {
  loadAppWallpaper,
  subscribeToWallpaperTransfers,
  useAppWallpaper
} from '../../store/appearance/app-wallpaper'

function loadTransferRecovery() {
  return import('./config-transfer-recovery')
}

export function useDocumentAppearance(): void {
  const {
    theme,
    dark,
    requestedDark,
    appTheme,
    pluginTheme,
    pluginThemes,
    pluginThemesLoaded,
    ready,
    appPainted
  } = useAppThemePaint()
  const editorTheme = findCodeEditorTheme(
    useAppStoreKey('settings', (settings) =>
      dark ? settings?.editorThemeDark : settings?.editorThemeLight
    ),
    pluginThemes
  )
  usePluginTerminalPaletteRefresh()
  usePluginAppThemeSync()
  useSplitDividerSetting()
  const appFontFamily = useAppStoreKey('settings', (settings) => settings?.appFontFamily)
  const codeFontSmoothing = useAppStoreKey('settings', (settings) => settings?.codeFontSmoothing)
  const editorFontFamily = useAppStoreKey('settings', (settings) => settings?.editorFontFamily)
  usePluginIconThemeActivation(useAppStoreKey('settings', (settings) => settings?.pluginIconTheme))
  usePluginFontRegistration()
  const reduceEffects = useReduceVisualEffects(
    useAppStoreKey('settings', (settings) => settings?.reduceVisualEffects)
  )
  const surfaceOpacity = useAppStoreKey(
    'settings',
    (settings) => settings?.terminalBackgroundOpacity ?? 1
  )
  const forcedColors = useMediaQuery('(forced-colors: active)')
  const wallpaper = useAppWallpaper((s) => (reduceEffects || forcedColors ? null : s.image))
  useEffect(() => {
    void loadAppWallpaper()
    if (!window.api?.settings?.transfer) {
      return
    }
    const unsubscribe = subscribeToWallpaperTransfers()
    // A renderer can disappear between the file, wallpaper and profile commits.
    void loadTransferRecovery()
      .then(({ notifyInterruptedImport }) => notifyInterruptedImport())
      .catch(() => {})
    return unsubscribe
  }, [])
  useEffect(() => {
    syncRootCssNumber('--orca-window-surface-opacity', surfaceOpacity, 1)
  }, [surfaceOpacity])
  // Why re-parse: the theme list keeps the registration as received, and a newer host may send
  // a background this build cannot paint; it must drop to no image, never reach CSS.
  const registeredBackground = pluginTheme?.background
  const themeBackground = useMemo(
    () =>
      registeredBackground === undefined
        ? undefined
        : tolerantPluginThemeBackgroundRegistration.parse(registeredBackground),
    [registeredBackground]
  )

  useEffect(() => {
    if (theme === 'system') {
      // System theme changes don't mutate the store, so mobile terminal colors need an explicit graph republish.
      scheduleRuntimeGraphSync()
    }
    // Why requestedDark: an OS flip can change the terminal palette without changing `dark`.
  }, [theme, dark, requestedDark])

  const sidebarTint = useAppStoreFields(
    ['settings'],
    useShallow((s) =>
      s.settings?.leftSidebarAppearanceMode === 'tinted'
        ? {
            leftSidebarAppearanceMode: s.settings.leftSidebarAppearanceMode,
            leftSidebarTintColor: s.settings.leftSidebarTintColor,
            leftSidebarTintOpacity: s.settings.leftSidebarTintOpacity
          }
        : null
    )
  )
  // Why after useAppThemePaint: the tinted sidebar is the app's text and background as just painted
  // (ready too, since loading the list can replace the startup cache's colors).
  useEffect(() => {
    if (!theme) {
      return
    }
    const root = document.documentElement
    const computed = getComputedStyle(root)
    const outlineMix = tintedSidebarHostPillOutlineMix(
      sidebarTint,
      {
        foreground: computed.getPropertyValue('--foreground').trim(),
        background: computed.getPropertyValue('--background').trim(),
        base: dark ? 'dark' : 'light'
      },
      browserColorProbe
    )
    if (outlineMix === null) {
      root.style.removeProperty(TINTED_HOST_PILL_OUTLINE_MIX_TOKEN)
    } else {
      root.style.setProperty(TINTED_HOST_PILL_OUTLINE_MIX_TOKEN, `${outlineMix}%`)
    }
  }, [appTheme, ready, theme, dark, sidebarTint])

  // Why gated: the image only shows through translucent terminals and chats, so otherwise it would
  // cost decode and switch terminals to transparent rendering for nothing.
  const paintsBackground = !wallpaper && surfaceOpacity < 1 && !reduceEffects
  useEffect(() => {
    const root = document.documentElement
    const hadWallpaper = root.hasAttribute('data-app-wallpaper')
    root.toggleAttribute('data-app-wallpaper', wallpaper !== null)
    if (wallpaper) {
      // The static wallpaper takes precedence over the active theme's image or video.
      const { shadeOpacity, previewShadeOpacity } = useAppWallpaper.getState()
      applyThemeBackground(
        { url: wallpaper.url, opacity: 1 - (previewShadeOpacity ?? shadeOpacity) / 100 },
        0.25,
        root
      )
      // Slider drags only update the paint token, without rendering the workspace again.
      return useAppWallpaper.subscribe((state, previous) => {
        const shade = state.previewShadeOpacity ?? state.shadeOpacity
        if (
          state.image === wallpaper &&
          shade !== (previous.previewShadeOpacity ?? previous.shadeOpacity)
        ) {
          setThemeBackgroundOpacity(root, 1 - shade / 100)
        }
      })
    }
    if (pluginThemesLoaded || hadWallpaper) {
      applyThemeBackground(
        pluginThemesLoaded && paintsBackground ? themeBackground : null,
        surfaceOpacity,
        root
      )
    }
    return undefined
  }, [pluginThemesLoaded, paintsBackground, surfaceOpacity, themeBackground, wallpaper])

  const reduceMotion = usePrefersReducedMotion()
  const video =
    paintsBackground && !reduceMotion && themeBackground?.videoUrl ? themeBackground : null
  // Why only while active: each frame costs a decode and a window composite, even unfocused.
  const windowActive = useWindowActive(video !== null)
  useEffect(() => {
    if (pluginThemesLoaded) {
      syncThemeBackgroundVideo(video, windowActive)
    }
  }, [pluginThemesLoaded, video, windowActive])

  // Why after useAppThemePaint: a followed editor reads the colors it just painted. Built-in
  // choices resolve before the plugin list loads; a plugin choice follows the app until then.
  useEffect(() => {
    if (!theme) {
      return
    }
    const computed = getComputedStyle(document.documentElement)
    const codeEditorTheme = resolveCodeEditorTheme({
      dark,
      appTheme,
      selected: editorTheme,
      appPainted: appPainted.current,
      readDocument: (token) => computed.getPropertyValue(token),
      probe: browserColorProbe
    })
    paintCodeEditorColors(codeEditorTheme.override)
    useCodeEditorThemeStore.setState(codeEditorTheme)
  }, [appTheme, appPainted, editorTheme, pluginThemesLoaded, theme, dark])

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--app-font-family',
      buildAppFontFamily(appFontFamily)
    )
  }, [appFontFamily])

  useEffect(() => {
    applyMarkdownCodeFontFamily(editorFontFamily)
  }, [editorFontFamily])

  useEffect(() => {
    // WebGL glyph atlases keep the smoothing they were created with; rebuild only on a real change.
    if (applyCodeFontSmoothing(codeFontSmoothing)) {
      rebuildAllTerminalWebglRenderers('code-font-smoothing')
    }
  }, [codeFontSmoothing])
}
