import { backupFileName, createBackup, serializeBackup } from './backup.ts';
import { downloadText } from './download.ts';

export function downloadBackup() {
  downloadText(backupFileName(), serializeBackup(createBackup()), 'application/json');
}
