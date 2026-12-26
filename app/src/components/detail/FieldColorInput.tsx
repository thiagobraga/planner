import { useCallback, useId, useRef, useState, type MouseEvent } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { ColorPickerPopover } from '../ui/ColorPickerPopover';

/** The tint of a field's chips, or none. */
export function FieldColorInput({ value, onChange }: { value: string | null; onChange: (color: string | null) => void }) {
  const { t } = useI18n();
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const close = useCallback(() => {
    setPosition(null);
    triggerRef.current?.focus();
  }, []);

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    if (position) {
      close();
      return;
    }
    const { left, bottom } = event.currentTarget.getBoundingClientRect();
    setPosition({ x: left, y: bottom + 4 });
  };

  return (
    <div ref={setHost}>
      <span id={`${id}-label`} className="detail-field-label">{t('customFields.color')}</span>
      <div className="detail-field-color">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          className="detail-text-button detail-field-color-trigger"
          aria-labelledby={`${id}-label ${id}`}
          aria-haspopup="dialog"
          aria-expanded={position !== null}
          onPointerDown={(event) => {
            if (position) event.stopPropagation();
          }}
          onClick={toggle}
        >
          <span className="detail-field-swatch" style={{ background: value ?? undefined }} aria-hidden="true" />
          {value ?? t('customFields.noColor')}
        </button>
        {value && (
          <button
            type="button"
            className="detail-text-button"
            onClick={() => {
              onChange(null);
              close();
            }}
          >
            {t('customFields.removeColor')}
          </button>
        )}
      </div>
      {position && host && (
        <ColorPickerPopover position={position} value={value ?? ''} onCommit={onChange} onClose={close} container={host} />
      )}
    </div>
  );
}
