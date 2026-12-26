import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { fetchCollections } from '../../api/client';
import { useI18n } from '../../i18n/I18nContext';
import { collectionTrail } from '../../utils/collectionTree';
import { taskPagePath } from '../../utils/taskLinks';
import type { TaskDetailDto } from '../../contracts/taskDetail';

/** Where the item lives: its collection and the ones above it, its section, then its parent tasks. */
export function TaskBreadcrumb({ detail }: { detail: TaskDetailDto }) {
  const { t } = useI18n();
  const { data: collections = [] } = useQuery({ queryKey: ['collections'], queryFn: fetchCollections });
  const known = collectionTrail(detail.collection.id, collections);
  const trail = known.length > 0 ? known : [{ ...detail.collection, isInbox: false }];
  const steps: Array<{ id: string; content: ReactNode }> = [
    ...trail.map(({ id, name, isInbox }) => ({ id, content: <Link to={isInbox ? '/inbox' : `/collection/${id}`}>{name}</Link> })),
    ...(detail.section ? [{ id: detail.section.id, content: <span>{detail.section.name}</span> }] : []),
    ...detail.ancestors.map(({ id, title }) => ({ id, content: <Link to={taskPagePath(id)}>{title}</Link> })),
  ];

  return (
    <nav className="detail-breadcrumb" aria-label={t('detail.location')}>
      {steps.map(({ id, content }, index) => (
        <span key={id} className="detail-breadcrumb-item">
          {index > 0 && <span aria-hidden="true" className="detail-breadcrumb-sep">›</span>}
          {content}
        </span>
      ))}
    </nav>
  );
}
