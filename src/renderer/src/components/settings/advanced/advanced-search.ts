import type { SettingsSearchEntry } from '../search/settings-search'
import { getAdvancedNetworkSearchEntries } from './network/advanced-network-search'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { searchKeywords } from '../search/settings-search-keywords'

export const getAdvancedSearchEntry = createLocalizedCatalog(
  () =>
    ({
      transfer: {
        title: translate('configTransfer.title', 'Configuration management'),
        description: translate(
          'configTransfer.description',
          'Export, import or restore desktop preferences with an .orca-config file.'
        ),
        keywords: searchKeywords([
          [
            'configTransfer.title',
            'Configuration management',
            { aliases: ['orca-config', '配置'] }
          ],
          ['configTransfer.export', 'Export settings', { aliases: ['export', '导出'] }],
          ['configTransfer.import', 'Import settings', { aliases: ['import', '导入'] }],
          [
            'configTransfer.undo',
            'Restore previous settings',
            { aliases: ['restore', '恢复', 'backup', '备份'] }
          ]
        ]),
        targetSectionId: 'advanced-config-transfer'
      },
      http1Compatibility: {
        title: translate(
          'auto.components.settings.advanced.search.11eea3da72',
          'HTTP/1.1 Compatibility'
        ),
        description: translate(
          'auto.components.settings.advanced.search.585f56fae0',
          'Use HTTP/1.1 for Electron networking when HTTP/2 fails behind a proxy.'
        ),
        keywords: searchKeywords([
          ['auto.components.settings.advanced.search.e04e9db503', 'advanced'],
          ['auto.components.settings.advanced.search.2b4d26d11e', 'networking'],
          ['auto.components.settings.advanced.search.4d44352eea', 'network'],
          ['auto.components.settings.advanced.search.48a1c8f534', 'http'],
          ['auto.components.settings.advanced.search.4b4ae4345a', 'http2'],
          ['auto.components.settings.advanced.search.a0f71bd909', 'http/2'],
          ['auto.components.settings.advanced.search.f8ff125ebe', 'http1'],
          ['auto.components.settings.advanced.search.621233008b', 'http/1.1'],
          ['auto.components.settings.advanced.search.65bf6af262', 'compatibility'],
          ['auto.components.settings.advanced.search.f98a60af11', 'proxy'],
          ['auto.components.settings.advanced.search.4383251647', 'vpn'],
          ['auto.components.settings.advanced.search.79e0947e95', 'support'],
          ['auto.components.settings.advanced.search.6576fce4d2', 'troubleshooting'],
          ['auto.components.settings.advanced.search.e61ed8ab33', 'updates'],
          ['auto.components.settings.advanced.search.a7002e1ac4', 'updater']
        ])
      },
      uninstall: {
        title: translate('settings.uninstall.title', 'Uninstall Orca'),
        description: translate(
          'settings.uninstall.searchDescription',
          'Remove agent hooks, the orca command, the orca serve server and hooks on SSH hosts.'
        ),
        keywords: searchKeywords([
          ['settings.uninstall.keywords.uninstall', 'uninstall'],
          ['settings.uninstall.keywords.remove', 'remove'],
          ['settings.uninstall.keywords.delete', 'delete'],
          ['settings.uninstall.keywords.cleanup', 'cleanup'],
          ['settings.uninstall.keywords.hooks', 'hooks']
        ])
      },
      deleteAccount: {
        title: translate('settings.deleteAccount.title', 'Delete Orca account'),
        description: translate(
          'settings.deleteAccount.description',
          'Permanently deletes your Orca account and its cloud data.'
        ),
        keywords: searchKeywords([
          ['settings.deleteAccount.keywords.deleteAccount', 'delete account'],
          ['settings.deleteAccount.keywords.removeAccount', 'remove account'],
          ['settings.deleteAccount.keywords.erase', 'erase'],
          ['settings.deleteAccount.keywords.closeAccount', 'close account'],
          ['settings.deleteAccount.keywords.gdpr', 'GDPR']
        ])
      }
    }) satisfies Record<string, SettingsSearchEntry>
)

export function getAdvancedPaneSearchEntries(
  options: { includeDeleteAccount?: boolean } = {}
): SettingsSearchEntry[] {
  return [
    ...getAdvancedNetworkSearchEntries(),
    getAdvancedSearchEntry().http1Compatibility,
    getAdvancedSearchEntry().transfer,
    getAdvancedSearchEntry().uninstall,
    ...(options.includeDeleteAccount ? [getAdvancedSearchEntry().deleteAccount] : [])
  ]
}
