import type { EvalContext, EvalTask, FilterExpr } from '../types/filters.js';
import { statusNamePattern } from '../utils/statusName.js';

function predicate(expr: FilterExpr, ctx: EvalContext): (task: EvalTask) => boolean {
  switch (expr.type) {
    case 'and': {
      const left = predicate(expr.left, ctx);
      const right = predicate(expr.right, ctx);
      return (task) => left(task) && right(task);
    }
    case 'or': {
      const left = predicate(expr.left, ctx);
      const right = predicate(expr.right, ctx);
      return (task) => left(task) || right(task);
    }
    case 'not': {
      const inner = predicate(expr.expr, ctx);
      return (task) => !inner(task);
    }
    case 'collection':
      return (task) => task.collectionName === expr.name;
    case 'status': {
      const pattern = statusNamePattern(expr.name);
      return (task) => task.statusName != null && pattern.test(task.statusName);
    }
    case 'label':
      return (task) => task.labelNames.includes(expr.name);
    case 'priority':
      return (task) => task.priority === expr.level;
    case 'today':
      return (task) => task.dueDate === ctx.today;
    case 'overdue':
      return (task) => !!task.dueDate && task.dueDate < ctx.today;
    case 'noDate':
      return (task) => !task.dueDate;
    case 'dueOn':
      return (task) => task.dueDate === expr.date;
    case 'dueBefore':
      return (task) => !!task.dueDate && task.dueDate < expr.date;
    case 'dueAfter':
      return (task) => !!task.dueDate && task.dueDate > expr.date;
    case 'assignedTo': {
      const user = expr.user === 'me' ? ctx.currentUser : expr.user;
      return (task) => task.assigneeUser === user;
    }
    case 'text': {
      const needle = expr.value.toLowerCase();
      return (task) => task.title.toLowerCase().includes(needle) ||
        (task.description?.toLowerCase().includes(needle) ?? false);
    }
  }
}

export function evaluateFilter(expr: FilterExpr, tasks: EvalTask[], ctx: EvalContext): EvalTask[] {
  return tasks.filter(predicate(expr, ctx));
}
