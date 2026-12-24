import { describe, expect, it } from 'vitest';
import { apiToTask as inboxTask } from '../../hooks/useInboxTaskRows';
import { apiToTask as collectionTask } from '../../hooks/useCollectionTasks';
import { apiToTask as dailyTask } from '../dailySections';
import { createdTask } from '../../test/render';
import { fieldValue } from '../../test/customFields';

describe('custom field values reach the task rows', () => {
  it.each([['Inbox', inboxTask], ['Collections', collectionTask], ['Daily', dailyTask]])('in %s', (_page, toTask) => {
    const fields = [fieldValue()];
    expect(toTask(createdTask({ fields })).fields).toEqual(fields);
  });
});
