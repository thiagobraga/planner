export type ActorType = 'session' | 'token' | 'oauth';

export interface ActivityEntry {
  id: string;
  userId: string;
  collectionId: string | null;
  entityType: string;
  entityId: string;
  eventType: string;
  createdAt: string;
  title: string | null;
  afterData: { fields?: string[] } | null;
  /** Display name of the user behind the change; null when they never set one. */
  userName: string | null;
  actor: { type: ActorType; tokenId: string | null; grantId: string | null; label: string | null };
}

export interface ActivityPage {
  events: ActivityEntry[];
  nextCursor: string | null;
}

export interface ActivityQuery {
  tokenId?: string;
  source?: 'self' | 'token';
  collectionId?: string;
  cursor?: string;
}

/** Whose changes the History page lists. */
export type HistoryShow = 'mine' | 'agents' | 'all';
