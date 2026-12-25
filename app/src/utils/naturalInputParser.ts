import type {
  NaturalInputContext,
  NaturalInputDismissal,
  NaturalInputFields,
  NaturalInputKind,
  NaturalInputParse,
  NaturalInputSpan,
} from '../types/naturalInput';
import { isSameLabel } from './labelName';
import {
  matchCollection,
  matchDate,
  matchDeadline,
  matchDuration,
  matchNewCollection,
  matchPriority,
  matchRepeat,
  matchTag,
  matchTime,
} from './naturalInputMatchers';
import type { Candidate, Matcher } from '../types/naturalInput';

interface KindEntry {
  kind: NaturalInputKind;
  match: Matcher;
  /** Every occurrence counts. Otherwise a kind has one span: of its earliest entry, the first one typed. */
  repeatable?: boolean;
}

type Claim = Candidate & NaturalInputSpan & Pick<KindEntry, 'repeatable'> & { rank: number };

/** Order is precedence: where two entries claim the same text, the earlier one keeps it. */
const KINDS: KindEntry[] = [
  { kind: 'deadline', match: matchDeadline },
  { kind: 'repeat', match: matchRepeat },
  { kind: 'collection', match: matchCollection },
  { kind: 'collection', match: matchNewCollection },
  { kind: 'date', match: matchDate },
  { kind: 'time', match: matchTime },
  { kind: 'duration', match: matchDuration },
  { kind: 'tag', match: matchTag, repeatable: true },
  { kind: 'priority', match: matchPriority, repeatable: true },
];

const dismissalKey = ({ kind, text }: NaturalInputDismissal) => `${kind}:${text.toLowerCase()}`;

function claimText(input: string, ctx: NaturalInputContext): Claim[] {
  const claims: Claim[] = [];
  for (const [rank, { kind, match, repeatable }] of KINDS.entries()) {
    const longestFirst = match(input, ctx).sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
    for (const candidate of longestFirst) {
      if (claims.some(({ start, end }) => candidate.start < end && start < candidate.end)) continue;
      claims.push({ ...candidate, kind, repeatable, rank, text: input.slice(candidate.start, candidate.end) });
    }
  }
  return claims;
}

/** Every run of whole words in `text`, itself included. */
function wordRuns(text: string): string[] {
  const words = [...text.matchAll(/\S+/g)];
  return words.flatMap(({ index }, i) => words.slice(i).map((last) => text.slice(index, last.index + last[0].length)));
}

/**
 * Dismissals that keep all of `input` plain text while it is edited. They cover
 * the readings left when a phrase is cut short: "every friday" holds "friday".
 */
export function dismissalsFor(input: string, ctx: NaturalInputContext): NaturalInputDismissal[] {
  return claimText(input, ctx)
    .flatMap(({ text }) => wordRuns(text))
    .flatMap((run) => claimText(run, ctx))
    .map(({ kind, text }) => ({ kind, text }));
}

function mergeFields(fields: NaturalInputFields, patch: Partial<NaturalInputFields> = {}): NaturalInputFields {
  const newTags = (patch.tagNames ?? []).filter((name) => !fields.tagNames.some((known) => isSameLabel(known, name)));
  return { ...fields, ...patch, tagNames: [...fields.tagNames, ...newTags] };
}

function titleWithout(input: string, spans: NaturalInputSpan[]): string {
  const starts = [0, ...spans.map(({ end }) => end)];
  const ends = [...spans.map(({ start }) => start), input.length];
  return starts.map((start, i) => input.slice(start, ends[i])).join('').replace(/\s+/g, ' ').trim();
}

export function parseNaturalInput(input: string, ctx: NaturalInputContext): NaturalInputParse {
  const dismissed = new Set(ctx.dismissed.map(dismissalKey));
  // Dismissed claims are dropped only after overlaps are settled, so undoing
  // "every friday" does not turn its "friday" into a date.
  const inPrecedenceOrder = claimText(input, ctx)
    .filter((claim) => !dismissed.has(dismissalKey(claim)))
    .sort((a, b) => a.rank - b.rank || a.start - b.start)
    .filter((claim, i, all) => claim.repeatable || all.findIndex(({ kind }) => kind === claim.kind) === i);
  const inTextOrder = [...inPrecedenceOrder].sort((a, b) => a.start - b.start);

  const fallbacks = inPrecedenceOrder.reduceRight<NaturalInputFields>(
    (fields, { fallback }) => mergeFields(fields, fallback),
    { tagNames: [] },
  );

  return {
    spans: inTextOrder.map(({ kind, start, end, text }) => ({ kind, start, end, text })),
    title: titleWithout(input, inTextOrder),
    fields: inTextOrder.reduce((fields, { patch }) => mergeFields(fields, patch), fallbacks),
  };
}
