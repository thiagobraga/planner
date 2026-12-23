import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCollections, fetchLabels, LABELS_KEY } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import type { NaturalInputDismissal, NaturalInputDraft, NaturalInputSubmission } from '../types/naturalInput';
import { isSameLabel } from '../utils/labelName';
import { parseNaturalInput } from '../utils/naturalInputParser';

/** Text being typed for a new task, what was recognised in it, and what to submit. */
export function useNaturalInputDraft(): NaturalInputDraft {
  const { locale } = useI18n();
  const [text, setTextState] = useState('');
  const [dismissed, setDismissed] = useState<NaturalInputDismissal[]>([]);
  const { data: allCollections } = useQuery({ queryKey: ['collections'], queryFn: fetchCollections });
  const { data: labels } = useQuery({ queryKey: LABELS_KEY, queryFn: fetchLabels });
  const collections = useMemo(() => (allCollections ?? []).filter(({ isArchived }) => !isArchived), [allCollections]);

  const parse = useMemo(
    () =>
      parseNaturalInput(text, {
        locale,
        today: new Date(),
        collectionNames: collections.map(({ name }) => name),
        dismissed,
      }),
    [text, locale, collections, dismissed],
  );

  const setText = useCallback((next: string) => {
    const lower = next.toLowerCase();
    setTextState(next);
    setDismissed((prev) => prev.filter((dismissal) => lower.includes(dismissal.text.toLowerCase())));
  }, []);

  const dismiss = useCallback(({ kind, text: spanText }: NaturalInputDismissal) => {
    setDismissed((prev) => [...prev, { kind, text: spanText }]);
  }, []);

  const reset = useCallback(() => setText(''), [setText]);

  const submission = useCallback((): NaturalInputSubmission => {
    const { collectionName, tagNames, dueDate, ...fields } = parse.fields;
    const collection = collections.find(({ name }) => name === collectionName);
    const tags = tagNames.map((name) => ({ name, label: labels?.find((label) => isSameLabel(label.name, name)) }));
    const dateIsTyped = parse.spans.some(({ kind }) => kind === 'date' || kind === 'repeat');

    return {
      ...fields,
      ...(dueDate && (dateIsTyped ? { dueDate } : { impliedDueDate: dueDate })),
      ...(collection && { collectionId: collection.id }),
      title: parse.title || text.trim(),
      labelIds: tags.flatMap(({ label }) => (label ? [label.id] : [])),
      newTagNames: tags.flatMap(({ name, label }) => (label ? [] : [name])),
    };
  }, [parse, text, collections, labels]);

  return { text, setText, parse, dismiss, reset, submission };
}
