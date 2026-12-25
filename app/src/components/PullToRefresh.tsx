import { useRef, type CSSProperties } from 'react';
import { RotateCw } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { PULL_THRESHOLD, isArmed, type PullState } from '../utils/pullGesture';

function indicatorDistance(state: PullState): number {
  if (state.phase === 'pulling') return state.distance;
  return state.phase === 'refreshing' || state.phase === 'failed' ? PULL_THRESHOLD : 0;
}

/** Must be the first child of the page scroller, which it listens to. */
export function PullToRefresh() {
  const { t } = useI18n();
  const rootRef = useRef<HTMLDivElement>(null);
  const state = usePullToRefresh(rootRef);
  const distance = indicatorDistance(state);
  const isReady = isArmed(state) || state.phase === 'refreshing';

  return (
    <div
      ref={rootRef}
      className="pull-to-refresh"
      data-phase={state.phase}
      style={{ '--pull-distance': `${distance}px` } as CSSProperties}
    >
      <div className="pull-to-refresh-disc">
        <RotateCw
          aria-hidden="true"
          size={16}
          strokeWidth={1.5}
          className={`pull-to-refresh-icon ${isReady ? 'text-ink' : 'text-ink-light'}`}
          style={{ rotate: `${(distance / PULL_THRESHOLD) * 270}deg` }}
        />
        <span role="status" className={state.phase === 'failed' ? undefined : 'sr-only'}>
          {state.phase === 'refreshing' && t('shell.refreshing')}
          {state.phase === 'failed' && t('shell.refreshFailed')}
        </span>
      </div>
    </div>
  );
}
