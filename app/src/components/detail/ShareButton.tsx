import { useRef } from 'react';
import { ChevronDown, Hash, Link2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { copyTaskId, copyTaskLink } from '../../utils/shareTask';
import { MenuItem } from '../toolbar/MenuButton';
import { DetailPopover } from './DetailPopover';

/** Split button: the icon copies the link at once, the arrow lists every way to share. */
export function ShareButton({ taskId }: { taskId: string }) {
  const { t } = useI18n();
  const arrowRef = useRef<HTMLButtonElement>(null);
  return (
    <span className="detail-share">
      <button type="button" className="detail-close" aria-label={t('detail.copyLink')} title={t('detail.copyLink')} onClick={() => void copyTaskLink(taskId, t)}>
        <Link2 size={16} aria-hidden="true" />
      </button>
      <DetailPopover
        kind="menu"
        label={t('detail.shareMore')}
        triggerRef={arrowRef}
        triggerClassName="detail-close detail-share-more"
        trigger={<ChevronDown size={12} aria-hidden="true" />}
      >
        {(close) => (
          <>
            <MenuItem label={t('detail.copyLink')} icon={<Link2 size={14} />} onSelect={() => { close(); void copyTaskLink(taskId, t); }} />
            <MenuItem label={t('detail.copyId')} icon={<Hash size={14} />} onSelect={() => { close(); void copyTaskId(taskId, t); }} />
          </>
        )}
      </DetailPopover>
    </span>
  );
}
