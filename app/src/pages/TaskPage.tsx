import { useParams } from 'react-router';
import { CollectionsSidebarToggle } from '../components/collections/CollectionsSidebarToggle';
import { DetailActivity } from '../components/detail/DetailActivity';
import { DetailDocument, SaveStateLabel } from '../components/detail/DetailDocument';
import { DetailProperties } from '../components/detail/DetailProperties';
import { DetailTaskRows } from '../components/detail/DetailTaskRows';
import { DetailTitleRow } from '../components/detail/DetailTitleRow';
import { DetailUnavailable } from '../components/detail/DetailUnavailable';
import { ShareButton } from '../components/detail/ShareButton';
import { TaskBreadcrumb } from '../components/detail/TaskBreadcrumb';
import { useTaskDetail } from '../hooks/useTaskDetail';
import { useI18n } from '../i18n/I18nContext';
import { isTaskId } from '../utils/taskLinks';
import '../components/detail/detailPanel.css';
import '../components/detail/detailContent.css';
import '../components/detail/detailEditor.css';
import './TaskPage.css';

export function TaskPage() {
  const { t } = useI18n();
  const { id } = useParams();
  if (!isTaskId(id)) return <DetailUnavailable pending={false} message={t('detail.notFound')} onRetry={null} />;
  return <TaskArticle key={id} taskId={id} />;
}

function TaskArticle({ taskId }: { taskId: string }) {
  const { t } = useI18n();
  const item = useTaskDetail(taskId);
  if (!item.loaded) return <DetailUnavailable pending={item.pending} message={item.message} onRetry={item.retry} />;

  const { detail, draft, rows, progress, toggle } = item;
  return (
    <article className="task-page">
      <header className="page-header-copy sticky-page-header">
        <CollectionsSidebarToggle placement="header" />
        <div className="task-page-bar">
          <TaskBreadcrumb detail={detail} />
          <span className="detail-save-state"><SaveStateLabel status={draft.state.status} ready={item.draftReady} /></span>
          <ShareButton taskId={taskId} />
        </div>
      </header>
      <DetailTitleRow task={detail.task} heading="h1" onSave={item.saveTitle} onToggle={() => toggle(taskId, !detail.task.isCompleted)} />
      <div className="task-page-columns">
        <div className="task-page-main">
          <DetailProperties task={detail.task} collection={detail.collection} section={detail.section} status={detail.status} progress={progress} claim={detail.claim} />
          <DetailDocument draft={draft} title={detail.task.title} references={item.references} onCreateTask={item.createSubtask} />
        </div>
        <div className="task-page-side">
          <section className="detail-section" aria-labelledby="task-page-subtasks">
            <h2 id="task-page-subtasks" className="detail-section-label">{t('detail.subtasks')}</h2>
            {rows.length === 0 ? <p className="detail-muted detail-empty">{t('detail.noSubtasks')}</p> : <DetailTaskRows rows={rows} onToggle={toggle} />}
          </section>
          <DetailActivity taskId={taskId} />
        </div>
      </div>
    </article>
  );
}
