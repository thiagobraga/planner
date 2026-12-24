import { describe, expect, it } from 'vitest';
import { apiToTask as listTask } from '../taskRows';
import { apiToTask as dailyTask } from '../dailySections';
import { createdTask } from '../../test/render';
import { fieldValue } from '../../test/customFields';

describe('custom field values reach the task rows', () => {
  it.each([['Inbox and Collections', listTask], ['Daily', dailyTask]])('in %s', (_page, toTask) => {
    const fields = [fieldValue()];
    expect(toTask(createdTask({ fields })).fields).toEqual(fields);
  });
});
