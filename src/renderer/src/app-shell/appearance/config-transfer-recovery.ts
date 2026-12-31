import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { history } from '../storage/config-transfer-history'

// Do not create a backup database for users who have never opened configuration management.
export async function notifyInterruptedImport(): Promise<void> {
  if (!(await indexedDB.databases()).some(({ name }) => name === 'orca-config-transfer')) {
    return
  }
  if ((await history()).pending) {
    toast.warning(
      translate(
        'configTransfer.interrupted',
        'An import was interrupted. Review the backup in Settings → Advanced.'
      ),
      {
        id: 'config-transfer-interrupted',
        duration: Infinity
      }
    )
  }
}
