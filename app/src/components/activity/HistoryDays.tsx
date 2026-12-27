import { useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import type { ActivityEntry } from '../../types/activity';
import type { ApiCollection } from '../../types/api';
import { dateFromISO } from '../../utils/dailySections';
import { fmtISOInTimeZone } from '../../utils/date';
import { ActivityText } from './ActivityText';

interface HistoryDaysProps {
  entries: ActivityEntry[];
  timeZone: string | undefined;
  /** Names the collection of each change; leave empty when the list already shows only one. */
  collections: ApiCollection[];
  /** Marks my own changes, for lists that mix them with other people's. */
  nameMe: boolean;
}

export function HistoryDays({ entries, timeZone, collections, nameMe }: HistoryDaysProps) {
  const { t, formatDate } = useI18n();
  const { user } = useAuth();
  const today = fmtISOInTimeZone(new Date(), timeZone);

  const days = useMemo(() => {
    const byDay = new Map<string, ActivityEntry[]>();
    for (const entry of entries) {
      const day = fmtISOInTimeZone(new Date(entry.createdAt), timeZone);
      const sameDay = byDay.get(day);
      if (sameDay) sameDay.push(entry);
      else byDay.set(day, [entry]);
    }
    return [...byDay];
  }, [entries, timeZone]);

  const dayLabel = (day: string) => formatDate(dateFromISO(day), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
  });

  const actorOf = (entry: ActivityEntry): string | undefined => {
    const agent = entry.actor.label;
    if (entry.userId !== user?.id) {
      const person = entry.userName ?? t('history.someone');
      return agent ? t('history.viaAgent', { person, agent }) : person;
    }
    if (agent) return t('activity.via', { name: agent });
    return nameMe ? t('history.you') : undefined;
  };

  const collectionOf = (entry: ActivityEntry): string | undefined =>
    entry.entityType === 'collection' ? undefined : collections.find((collection) => collection.id === entry.collectionId)?.name;

  return days.map(([day, dayEntries]) => (
    <section key={day} className="mt-6" aria-labelledby={`history-${day}`}>
      <h2 id={`history-${day}`} className="m-0 h-6 text-[11px] leading-6 font-semibold tracking-[0.08em] text-ink-light uppercase">
        {dayLabel(day)}
        {day === today && <> · <span className="text-today">{t('page.today')}</span></>}
      </h2>
      <ul className="m-0 list-none p-0">
        {dayEntries.map((entry) => (
          <li key={entry.id} className="flex gap-3 text-[14px] leading-6">
            <time dateTime={entry.createdAt} className="w-[72px] shrink-0 whitespace-nowrap text-ink-light tabular-nums">
              {formatDate(new Date(entry.createdAt), { hour: '2-digit', minute: '2-digit', timeZone })}
            </time>
            <span className="min-w-0 break-words">
              <ActivityText entry={entry} meta={[collectionOf(entry), actorOf(entry)].filter((part) => part !== undefined)} linkTask />
            </span>
          </li>
        ))}
      </ul>
    </section>
  ));
}
