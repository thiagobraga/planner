import type { TaskDetailTask } from '../../contracts/taskDetail';
import type { NaturalInputSubmission } from '../../types/naturalInput';
import { DetailTitle } from './DetailTitle';
import { TaskCheck } from './TaskCheck';

export function DetailTitleRow({ task, heading: Heading, onSave, onToggle }: {
  task: TaskDetailTask;
  heading: 'h1' | 'h2';
  onSave: (submission: NaturalInputSubmission) => Promise<unknown>;
  onToggle: () => void;
}) {
  return (
    <div className="detail-title-row">
      {task.type === 'task' && (
        <TaskCheck checked={task.isCompleted} label={task.title} size="large" onToggle={onToggle} />
      )}
      <Heading className="sr-only">{task.title}</Heading>
      <DetailTitle task={task} onSave={onSave} />
    </div>
  );
}
