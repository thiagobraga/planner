/**
 * Call before removing a task. Picks the neighbour from the rendered rows, since
 * the task array also holds rows hidden inside collapsed branches.
 */
export function focusAfterDelete(taskId: string): void {
  const rendered = [...document.querySelectorAll<HTMLElement>('[data-task-id]')];
  const previousId = rendered[rendered.findIndex((row) => row.dataset.taskId === taskId) - 1]?.dataset.taskId;
  setTimeout(() => {
    const rows = [...document.querySelectorAll<HTMLElement>('[data-task-id]')];
    const target = rows.find((row) => row.dataset.taskId === previousId) ?? rows[0];
    if (target) target.focus();
    else document.querySelector<HTMLElement>('.task-add-input')?.focus();
  }, 0);
}
