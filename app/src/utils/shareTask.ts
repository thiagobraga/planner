import { showNotice } from '../stores/noticeStore';
import type { TranslationKey } from '../types/i18n';
import { taskPagePath } from './taskLinks';

type Translate = (key: TranslationKey) => string;

async function copy(text: string, done: string, failed: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showNotice(done);
  } catch {
    showNotice(failed);
  }
}

export function copyTaskLink(taskId: string, t: Translate): Promise<void> {
  return copy(`${window.location.origin}${taskPagePath(taskId)}`, t('detail.linkCopied'), t('detail.copyFailed'));
}

export function copyTaskId(taskId: string, t: Translate): Promise<void> {
  return copy(taskId, t('detail.idCopied'), t('detail.copyFailed'));
}
