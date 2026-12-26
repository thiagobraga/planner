import { useRef, useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react';
import { fetchLabels, LABELS_KEY } from '../api/client';
import { createLabel } from '../api/typedLabels';
import { useI18n } from '../i18n/I18nContext';
import { showNotice } from '../stores/noticeStore';
import type { LabelSummary } from '../types/api';
import { moveFocusByArrow } from '../utils/focusTrap';
import { isSameLabel, labelKey, newLabelName } from '../utils/labelName';
import { Input } from './ui/Input';
import './TagPicker.css';

interface TagPickerProps {
  /** The tags the task has. */
  selected: LabelSummary[];
  onToggle: (label: LabelSummary, on: boolean) => void;
}

/** Search the user's tags, turn each on or off at once, or create one that does not exist yet. It stays open for the next one. */
export function TagPicker({ selected, onToggle }: TagPickerProps) {
  const { t } = useI18n();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const { data: labels, isPending } = useQuery({ queryKey: LABELS_KEY, queryFn: fetchLabels });

  const typed = search.trim().replace(/^#/, '');
  const matches = (labels ?? []).filter(({ name }) => labelKey(name).includes(labelKey(typed)));
  const exact = matches.find(({ name }) => isSameLabel(name, typed));
  const newName = labels && !exact ? newLabelName(typed) : null;

  const toggle = (label: LabelSummary) => onToggle(label, !selected.some(({ id }) => id === label.id));
  const create = async (name: string) => {
    if (creating) return;
    setCreating(true);
    try {
      onToggle(await createLabel(name), true);
      setSearch('');
    } catch {
      showNotice(t('taskEdit.tagCreateFailed', { name }));
    } finally {
      setCreating(false);
      // The Create row goes away with the text it came from.
      searchRef.current?.focus();
    }
  };

  const onSearchKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !typed) return;
    event.preventDefault();
    const label = exact ?? matches.at(0);
    if (label) toggle(label);
    else if (newName) void create(newName);
  };

  return (
    <div className="tag-picker" role="group" aria-label={t('detail.labels')} onKeyDown={moveFocusByArrow}>
      <Input
        ref={searchRef}
        autoFocus
        value={search}
        placeholder={t('taskEdit.searchTags')}
        aria-label={t('taskEdit.searchTags')}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={onSearchKeyDown}
      />
      {isPending && <p role="status" className="tag-picker-message">{t('common.loading')}</p>}
      {!isPending && !labels && <p role="alert" className="tag-picker-message tag-picker-message--error">{t('taskEdit.tagsLoadFailed')}</p>}
      {labels && matches.length === 0 && !newName && (
        <p role="status" className="tag-picker-message">{t(typed ? 'taskEdit.tagNameRule' : 'taskEdit.noTags')}</p>
      )}
      <div className="tag-picker-list">
        {matches.map((label) => {
          const checked = selected.some(({ id }) => id === label.id);
          return (
            <button key={label.id} type="button" role="checkbox" aria-checked={checked} className="page-menu-item" onClick={() => toggle(label)}>
              <span aria-hidden="true" className="filter-[saturate(0.55)]" style={{ color: label.color }}>#</span>
              <span className="page-menu-item-label">{label.name}</span>
              <span className="page-menu-item-check" aria-hidden="true">{checked && <Check size={13} strokeWidth={2} />}</span>
            </button>
          );
        })}
        {newName && (
          <button type="button" className="page-menu-item" aria-disabled={creating} onClick={() => void create(newName)}>
            <Plus size={14} aria-hidden="true" />
            <span className="page-menu-item-label">{t('taskEdit.createTag', { name: newName })}</span>
          </button>
        )}
      </div>
    </div>
  );
}
