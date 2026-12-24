import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchCollections, fetchLabels, LABELS_KEY } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import type {
  NaturalInputDismissal,
  NaturalInputDraft,
  NaturalInputDraftOptions,
  NaturalInputSubmission,
  NewNames,
} from '../types/naturalInput';
import { isSameLabel } from '../utils/labelName';
import { dismissalsFor, parseNaturalInput } from '../utils/naturalInputParser';

const isIn = (text: string) => {
  const lower = text.toLowerCase();
  return (dismissal: NaturalInputDismissal) => lower.includes(dismissal.text.toLowerCase());
};

/** Text being typed for a task, what was recognised in it, and what to submit. */
export function useNaturalInputDraft({ initialText = '', isActive = true }: NaturalInputDraftOptions = {}): NaturalInputDraft {
  const { locale } = useI18n();
  const [startText, setStartText] = useState(initialText);
  const [text, setTextState] = useState(initialText);
  const [dismissed, setDismissed] = useState<NaturalInputDismissal[]>([]);
  /** Texts of `startText` that were deleted at some point, so typing them again counts. */
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(new Set());
  const { data: allCollections } = useQuery({ queryKey: ['collections'], queryFn: fetchCollections, enabled: isActive });
  const { data: labels } = useQuery({ queryKey: LABELS_KEY, queryFn: fetchLabels, enabled: isActive });
  const collections = useMemo(() => (allCollections ?? []).filter(({ isArchived }) => !isArchived), [allCollections]);

  const names = useMemo(
    () => ({
      collectionNames: collections.map(({ name }) => name),
      archivedCollectionNames: (allCollections ?? []).filter(({ isArchived }) => isArchived).map(({ name }) => name),
    }),
    [allCollections, collections],
  );

  // Derived, not stored with `dismissed`: collections can load after typing started.
  const startDismissals = useMemo(
    () => dismissalsFor(startText, { locale, today: new Date(), ...names, dismissed: [] }),
    [startText, locale, names],
  );

  const parse = useMemo(
    () =>
      parseNaturalInput(text, {
        locale,
        today: new Date(),
        ...names,
        dismissed: [...startDismissals.filter((dismissal) => !deleted.has(dismissal.text)), ...dismissed],
      }),
    [text, locale, names, startDismissals, deleted, dismissed],
  );

  const setText = useCallback(
    (next: string) => {
      const staysIn = isIn(next);
      const gone = startDismissals.filter((dismissal) => !staysIn(dismissal));
      setTextState(next);
      setDismissed((prev) => prev.filter(staysIn));
      setDeleted((prev) => new Set([...prev, ...gone.map((dismissal) => dismissal.text)]));
    },
    [startDismissals],
  );

  const dismiss = useCallback(({ kind, text: spanText }: NaturalInputDismissal) => {
    setDismissed((prev) => [...prev, { kind, text: spanText }]);
  }, []);

  const reset = useCallback(() => {
    setStartText(initialText);
    setTextState(initialText);
    setDismissed([]);
    setDeleted(new Set());
  }, [initialText]);

  const typed = useMemo((): NaturalInputSubmission => {
    const { collectionName, tagNames, dueDate, ...fields } = parse.fields;
    const collection = collections.find(({ name }) => name === collectionName);
    const tags = tagNames.map((name) => ({ name, label: labels?.find((label) => isSameLabel(label.name, name)) }));
    const dateIsTyped = parse.spans.some(({ kind }) => kind === 'date' || kind === 'repeat');

    return {
      ...fields,
      ...(dueDate && (dateIsTyped ? { dueDate } : { impliedDueDate: dueDate })),
      ...(collection ? { collectionId: collection.id } : collectionName && { newCollectionName: collectionName }),
      title: (parse.spans.length > 0 && parse.title) || text.trim(),
      labelIds: tags.flatMap(({ label }) => (label ? [label.id] : [])),
      newTagNames: tags.flatMap(({ name, label }) => (label ? [] : [name])),
    };
  }, [parse, text, collections, labels]);

  const newNames: NewNames = {
    ...(allCollections && typed.newCollectionName && { newCollectionName: typed.newCollectionName }),
    newTagNames: labels ? typed.newTagNames : [],
  };

  const submission = useCallback(() => typed, [typed]);

  return { text, setText, parse, newNames, dismiss, reset, submission };
}
