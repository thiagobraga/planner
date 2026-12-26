import { useId, useRef, type ReactNode } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../types/i18n';
import { DetailPopover } from './DetailPopover';

interface EditablePropertyProps {
  label: TranslationKey;
  value: ReactNode;
  placeholder?: TranslationKey;
  /** `menu` for a list of options, `panel` for a picker with its own padding. */
  kind: 'menu' | 'panel';
  /** The picker; `close` puts focus back on the value. */
  children: (close: () => void) => ReactNode;
}

/** A property whose value opens its picker. */
export function EditableProperty({ label, value, placeholder, kind, children }: EditablePropertyProps) {
  const { t } = useI18n();
  const labelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <dt id={labelId}>{t(label)}</dt>
      <dd>
        <DetailPopover
          kind={kind === 'menu' ? 'menu' : 'dialog'}
          label={t(label)}
          labelId={labelId}
          triggerRef={triggerRef}
          triggerClassName="detail-value"
          surfaceClassName={kind === 'menu' ? 'detail-menu detail-options' : 'detail-picker'}
          align="start"
          trigger={value || (placeholder && <span className="detail-muted">{t(placeholder)}</span>)}
        >
          {children}
        </DetailPopover>
      </dd>
    </>
  );
}
