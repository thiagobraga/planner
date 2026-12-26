import { X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useTaskDetail } from '../../hooks/useTaskDetail';
import { closeTaskDetails, setDetailMode, useTaskDetailStore } from '../../stores/taskDetailStore';
import { DetailFrame } from './DetailFrame';
import { DetailHeader } from './DetailHeader';
import { DetailProperties } from './DetailProperties';
import { DetailDocument, SaveStateLabel } from './DetailDocument';
import { DetailTaskRows } from './DetailTaskRows';
import { DetailActivity } from './DetailActivity';
import { DetailUnavailable } from './DetailUnavailable';
import type { DetailLayout, DetailMode } from '../../types/detail';
import './detailPanel.css';
import './detailContent.css';
import './detailEditor.css';
import './detailSheet.css';

function DetailBody({ taskId, layout, mode, onModeChange }: { taskId: string; layout: DetailLayout; mode: DetailMode; onModeChange: (mode: DetailMode) => void }) {
  const { t } = useI18n();
  const item = useTaskDetail(taskId);

  if (!item.loaded) {
    return (
      <div className="detail-state">
        <div className="detail-header-top detail-header-top--bare">
          <span className="detail-breadcrumb" />
          <CloseOnly />
        </div>
        <DetailUnavailable pending={item.pending} message={item.message} onRetry={item.retry} />
      </div>
    );
  }

  const { detail, draft, rows, rowsOutsideDescription, progress, toggle } = item;
  return (
    <>
      <DetailHeader
        detail={detail}
        layout={layout}
        mode={mode}
        onModeChange={onModeChange}
        progress={progress}
        saveState={<SaveStateLabel status={draft.state.status} ready={item.draftReady} />}
        onSaveTitle={item.saveTitle}
        onToggle={() => toggle(taskId, !detail.task.isCompleted)}
      />
      <div className="detail-body">
        {mode === 'tasks' ? (
          <section className="detail-section" aria-label={t('detail.subtasks')}>
            {rows.length === 0 ? <p className="detail-muted detail-empty">{t('detail.noSubtasks')}</p> : <DetailTaskRows rows={rows} onToggle={toggle} outsideText={new Set(rowsOutsideDescription.map((row) => row.item.id))} />}
          </section>
        ) : (
          <>
            <DetailProperties task={detail.task} collection={detail.collection} section={detail.section} status={detail.status} progress={progress} claim={detail.claim} />
            <DetailDocument draft={draft} title={detail.task.title} references={item.references} onCreateTask={item.createSubtask} />
            {rowsOutsideDescription.length > 0 && (
              <section className="detail-section detail-section--compact" aria-labelledby="detail-other-subtasks">
                <h3 id="detail-other-subtasks" className="detail-section-label">{t('detail.otherSubtasks')}</h3>
                <DetailTaskRows rows={rowsOutsideDescription} onToggle={toggle} />
              </section>
            )}
            <DetailActivity taskId={taskId} />
          </>
        )}
      </div>
    </>
  );
}

function CloseOnly() {
  const { t } = useI18n();
  return (
    <button type="button" className="detail-close" aria-label={t('detail.close')} onClick={() => closeTaskDetails()}>
      <X size={16} aria-hidden="true" />
    </button>
  );
}

export default function TaskDetailPanel({ taskId, layout }: { taskId: string; layout: DetailLayout }) {
  const { t } = useI18n();
  const mode = useTaskDetailStore((state) => state.mode);
  return (
    <DetailFrame layout={layout} label={t('detail.panel')}>
      <DetailBody key={taskId} taskId={taskId} layout={layout} mode={mode} onModeChange={setDetailMode} />
    </DetailFrame>
  );
}
