import { ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { CollectionCaretProps } from '../../types/collections';

export function CollectionCaret({ name, isExpanded, controls, onToggle }: CollectionCaretProps) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="collections-index-row__toggle flex h-6 w-6 items-center justify-center p-0 text-ink-light hover:text-ink bg-transparent border-0 cursor-pointer"
      aria-label={t(isExpanded ? 'page.collapseCollection' : 'page.expandCollection', { name })}
      aria-expanded={isExpanded}
      aria-controls={controls}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      <ChevronRight
        aria-hidden="true"
        size={16}
        strokeWidth={1.5}
        className={`motion-safe:transition-transform motion-safe:duration-(--motion-fast) ${isExpanded ? 'rotate-90' : ''}`}
      />
    </button>
  );
}
