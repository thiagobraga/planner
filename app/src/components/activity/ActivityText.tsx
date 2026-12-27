import { useI18n } from '../../i18n/I18nContext';
import { openTaskDetails } from '../../stores/taskDetailStore';
import type { ActivityEntry } from '../../types/activity';
import { activityKind, activityVerb, changedFields } from '../../utils/activityText';

/** One log entry as a sentence: what was done, to which item, then where, who and when. */
export function ActivityText({ entry, meta, linkTask = false }: { entry: ActivityEntry; meta: string[]; linkTask?: boolean }) {
  const { t } = useI18n();
  const verb = activityVerb(entry.eventType);
  const kind = activityKind(entry.entityType);
  const fields = changedFields(entry).map((key) => t(key));
  const isTask = entry.entityType === 'task';
  const title = entry.title ? `"${entry.title}"` : isTask && t('activity.untitled');
  const canOpen = linkTask && isTask && entry.title && entry.eventType !== 'task_deleted';

  return (
    <>
      <span className="font-medium">{verb ? t(verb) : entry.eventType}</span> {kind && `${t(kind)} `}
      {canOpen ? (
        <button
          type="button"
          className="inline cursor-pointer border-0 bg-transparent p-0 text-left text-ink underline-offset-2 hover:underline"
          aria-label={t('history.openTask', { title: entry.title ?? '' })}
          onClick={() => openTaskDetails(entry.entityId, { focusPanel: true })}
        >
          {title}
        </button>
      ) : title}
      {fields.length > 0 && `: ${fields.join(', ')}`}
      {meta.length > 0 && <span className="text-ink-light">{` · ${meta.join(' · ')}`}</span>}
    </>
  );
}
