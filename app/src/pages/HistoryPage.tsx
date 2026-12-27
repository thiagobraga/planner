import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { fetchCollections } from '../api/client';
import { HistoryDays } from '../components/activity/HistoryDays';
import { HistoryToolbar } from '../components/activity/HistoryToolbar';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/Button';
import { useActivityLog } from '../hooks/useActivityLog';
import { usePreferences } from '../hooks/usePreferences';
import { useI18n } from '../i18n/I18nContext';
import type { ActivityQuery, HistoryShow } from '../types/activity';
import type { ApiCollection } from '../types/api';
import type { TranslationKey } from '../types/i18n';

const SOURCES: Record<HistoryShow, ActivityQuery['source']> = { mine: 'self', agents: 'token', all: undefined };
const EMPTY: Record<HistoryShow, TranslationKey> = { mine: 'history.emptyMine', agents: 'activity.empty', all: 'history.emptyAll' };

function toShow(value: string | null): HistoryShow {
  return value === 'agents' || value === 'all' ? value : 'mine';
}

function ignoreMissingCollection(id: string | undefined, collections: ApiCollection[] | undefined): string | undefined {
  const isMissing = collections !== undefined && !collections.some((collection) => collection.id === id);
  return isMissing ? undefined : id;
}

export function HistoryPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const { data: prefs } = usePreferences();
  const { data: collections } = useQuery({ queryKey: ['collections'], queryFn: fetchCollections });

  const show = toShow(params.get('show'));
  const collectionId = ignoreMissingCollection(params.get('collection') ?? undefined, collections);

  const setParam = (name: string, value: string | undefined) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (value) next.set(name, value);
    else next.delete(name);
    return next;
  }, { replace: true });

  const log = useActivityLog({ source: SOURCES[show], collectionId });
  const entries = useMemo(() => log.data?.pages.flatMap((page) => page.events) ?? [], [log.data]);

  return (
    <div className="w-full pb-24 text-ink">
      <PageHeader
        title={t('history.title')}
        actions={(
          <HistoryToolbar
            show={show}
            onShowChange={(value) => setParam('show', value === 'mine' ? undefined : value)}
            collections={collections ?? []}
            collectionId={collectionId}
            onCollectionChange={(id) => setParam('collection', id)}
          />
        )}
      />

      {log.isPending && <p role="status" className="m-0 mt-6 text-[14px] leading-6 text-ink-light">{t('common.loading')}</p>}
      {log.isSuccess && entries.length === 0 && (
        <p className="m-0 mt-6 text-[14px] leading-6 text-ink-light italic">
          {t(collectionId ? 'history.emptyCollection' : EMPTY[show])}
        </p>
      )}

      <HistoryDays
        entries={entries}
        timeZone={prefs?.timeZone}
        collections={collections ?? []}
        showCollection={!collectionId}
        labelOwnChanges={show === 'all'}
      />

      {log.isError && (
        <div role="alert" className="mt-6 flex flex-col items-start gap-6">
          <p className="m-0 text-[14px] leading-6 text-danger-text">{t('history.loadFailed')}</p>
          <Button variant="secondary" size="sm" onClick={() => void (log.isFetchNextPageError ? log.fetchNextPage() : log.refetch())}>
            {t('detail.retry')}
          </Button>
        </div>
      )}
      {log.hasNextPage && !log.isError && (
        <div className="mt-6">
          <Button variant="secondary" size="sm" onClick={() => void log.fetchNextPage()} disabled={log.isFetchingNextPage}>
            {t('activity.loadMore')}
          </Button>
        </div>
      )}
    </div>
  );
}
