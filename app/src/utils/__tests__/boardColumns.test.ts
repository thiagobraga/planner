import { describe, expect, it } from 'vitest';
import { buildColumnId, buildColumns, parseColumnId } from '../boardColumns';
import type { ApiTask } from '../../types/api';

const baseTask: ApiTask = {
  id: 'task-1',
  title: 'Task',
  priority: 4,
  collectionId: 'collection-1',
  isCompleted: false,
  orderValue: 1000,
  type: 'task',
  depth: 0,
};

describe('board column ids', () => {
  it('round-trips every v1 group kind', () => {
    expect(parseColumnId(buildColumnId('status', 'status-1'))).toEqual({ groupBy: 'status', value: 'status-1' });
    expect(parseColumnId(buildColumnId('section', null))).toEqual({ groupBy: 'section', value: null });
    expect(parseColumnId(buildColumnId('priority', 2))).toEqual({ groupBy: 'priority', value: 2 });
  });

  it('rejects malformed ids and priorities', () => {
    expect(parseColumnId('priority:5')).toBeNull();
    expect(parseColumnId('label:bug')).toBeNull();
  });
});

describe('buildColumns', () => {
  it('uses board positions without changing list order and omits child cards', () => {
    const tasks = [
      { ...baseTask, id: 'a', statusId: 'status-1', orderValue: 0 },
      { ...baseTask, id: 'b', statusId: 'status-1', orderValue: 1000 },
      { ...baseTask, id: 'child', statusId: 'status-1', parentTaskId: 'a', orderValue: 500 },
    ];
    const [column] = buildColumns({
      groupBy: 'status',
      tasks,
      statuses: [{
        id: 'status-1', collectionId: 'collection-1', name: 'Todo', color: '#adb9c1',
        orderValue: 0, createdAt: '', updatedAt: '', nextStatusMode: 'default', nextStatusId: null, acceptStatusId: null, rejectStatusId: null,
      }],
      completionStatusId: 'status-done',
      sections: [],
      boardOrder: { status: { a: 2000, b: 1000 }, priority: {} },
      noSectionTitle: 'No section',
      priorityTitle: (priority) => `P${priority}`,
    });

    expect(column.tasks.map((task) => task.id)).toEqual(['b', 'a']);
    expect(tasks.map((task) => task.orderValue)).toEqual([0, 1000, 500]);
  });

  it('places the no-section column after all sections', () => {
    const section = (id: string, orderValue: number) => ({
      id, collectionId: 'collection-1', name: id, orderValue, createdAt: '', updatedAt: '',
    });
    const columns = buildColumns({
      groupBy: 'section', tasks: [], statuses: [], completionStatusId: null,
      sections: [section('b', 2000), section('a', 1000)],
      boardOrder: { status: {}, priority: {} }, noSectionTitle: 'No section',
      priorityTitle: (priority) => `P${priority}`,
    });
    expect(columns.map((column) => column.id)).toEqual(['section:a', 'section:b', 'section:none']);
  });

  it('always renders four priority columns', () => {
    const columns = buildColumns({
      groupBy: 'priority', tasks: [], statuses: [], sections: [],
      completionStatusId: null,
      boardOrder: { status: {}, priority: {} }, noSectionTitle: 'No section',
      priorityTitle: (priority) => `P${priority}`,
    });
    expect(columns.map((column) => column.id)).toEqual(['priority:1', 'priority:2', 'priority:3', 'priority:4']);
  });
});
