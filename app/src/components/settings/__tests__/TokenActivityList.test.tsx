import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as client from '../../../api/client';
import { renderWithProviders } from '../../../test/render';
import { TokenActivityList } from '../TokenActivityList';

describe('TokenActivityList', () => {
  it.each([
    ['custom_field_created', 'Created'],
    ['custom_field_updated', 'Edited'],
    ['custom_field_deleted', 'Deleted'],
  ])('says %s in words', async (eventType, verb) => {
    vi.spyOn(client, 'fetchActivity').mockResolvedValue({
      events: [{
        id: 'a1', userId: 'u1', collectionId: null, entityType: 'custom_field', entityId: 'f1', eventType,
        createdAt: '2026-12-24T12:00:00.000Z', title: 'PR',
        afterData: null, userName: null, actor: { type: 'token', tokenId: 't1', grantId: null, label: 'Claude' },
      }],
      nextCursor: null,
    });

    renderWithProviders(<TokenActivityList query={{}} label="Activity" />);

    expect(await screen.findByText(verb)).toBeInTheDocument();
    expect(screen.queryByText(eventType)).not.toBeInTheDocument();
  });
});
