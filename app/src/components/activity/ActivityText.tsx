import { Link } from 'react-router';
import { useI18n } from '../../i18n/I18nContext';
import { openTaskDetails } from '../../stores/taskDetailStore';
import type { ActivityEntry } from '../../types/activity';
import { activityKind, activityVerb, changedFields } from '../../utils/activityText';
import { taskPagePath } from '../../utils/taskLinks';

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
        <Link
          to={taskPagePath(entry.entityId)}
          className="text-ink no-underline underline-offset-2 hover:underline"
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            openTaskDetails(entry.entityId, { focusPanel: true });
          }}
        >
          {title}
        </Link>
      ) : title}
      {fields.length > 0 && `: ${fields.join(', ')}`}
      {meta.length > 0 && <span className="text-ink-light">{` · ${meta.join(' · ')}`}</span>}
    </>
  );
}
