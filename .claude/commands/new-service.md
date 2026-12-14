Scaffold a new API service named $ARGUMENTS following project conventions.

Use $ARGUMENTS as the service name (e.g. "reminder" → reminderService).

## Files to create

### 1. Service - `api/src/services/$ARGUMENTSService.ts`

Follow this pattern (example uses "reminder" as the name):

```typescript
import pool from '../db/pool.js';
import { buildEvent, publishEvent } from './syncService.js';

export async function getAll(userId: string) {
  const { rows } = await pool.query(
    'SELECT * FROM reminders WHERE user_id = $1 ORDER BY created_at DESC',
    [userId],
  );
  return rows;
}

export async function create(userId: string, data: { taskId: string; remindAt: Date }) {
  const { rows } = await pool.query(
    'INSERT INTO reminders (user_id, task_id, remind_at) VALUES ($1, $2, $3) RETURNING *',
    [userId, data.taskId, data.remindAt],
  );
  await publishEvent(buildEvent({ entityType: 'reminder', eventType: 'created', entityId: rows[0].id, userId, payload: rows[0] }));
  return rows[0];
}
```

### 2. Route - `api/src/routes/$ARGUMENTS.ts`

Auth and CSRF are applied globally in `api/src/index.ts`; do not add them per router. Read `api/src/routes/labels.ts` and copy its shape (typed handlers, `req.userId`, validation, `next(err)`).

### 3. Register in `api/src/routes/index.ts`

```typescript
import $ARGUMENTSRoutes from './$ARGUMENTS.js';
router.use('/$ARGUMENTS_PLURAL', $ARGUMENTSRoutes);
```

Writes that record activity go through `runMutation` with `tx.recordActivity()` and `tx.emit()` (`services/mutationRunner.ts`). Types go in `api/src/types/`.

### 4. Test

Write the failing test first: an integration test against real PostgreSQL and Redis, following `api/src/services/__tests__/commentService.integration.test.ts`. No mock-DB pattern.

After generating the files, verify with:

```bash
docker compose exec api npm exec vitest run src/services/__tests__/$ARGUMENTSService.integration.test.ts
```
