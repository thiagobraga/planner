export type ActorType = "session" | "token" | "oauth";

export interface ActivityRow {
  id: string;
  user_id: string;
  collection_id: string | null;
  entity_type: string;
  entity_id: string;
  event_type: string;
  before_data: unknown | null;
  after_data: unknown | null;
  created_at: string;
  actor_type: ActorType;
  api_token_id: string | null;
  oauth_grant_id: string | null;
  actor_label: string | null;
  title: string | null;
  user_name: string | null;
  cursor_at: string;
}

export interface SearchableEntity {
  id: string;
  type: "task" | "collection" | "label";
  text: string;
  updatedAt: string;
  description?: string | null;
}

export interface SearchResults {
  tasks: Array<SearchableEntity & { statusName: string | null }>;
  collections: SearchableEntity[];
  labels: SearchableEntity[];
}

export interface CommentRow {
  id: string;
  task_id: string;
  user_id: string;
  body: string;
  created_at: string;
  updated_at: string | null;
  actor_label: string | null;
}

export interface ReminderRow {
  id: string;
  task_id: string;
  user_id: string;
  remind_at: string;
  is_fired: boolean;
  created_at: string;
}

/** The non-browser caller behind a request, when there is one. */
export interface RequestActor {
  type: Exclude<ActorType, "session">;
  /** The API token id, or the OAuth grant id. */
  credentialId: string;
  label: string;
}

export interface ActivityRecord {
  id?: string;
  userId: string;
  collectionId: string | null;
  entityType: string;
  entityId: string;
  eventType: string;
  beforeData?: unknown;
  afterData?: unknown;
}

export interface ActivityEntry {
  id: string;
  userId: string;
  collectionId: string | null;
  entityType: string;
  entityId: string;
  eventType: string;
  beforeData: unknown | null;
  afterData: unknown | null;
  createdAt: string;
  /** Best available title: snapshot at the time, else the live task's. */
  title: string | null;
  /** Display name of the user behind the change; null when they never set one. */
  userName: string | null;
  actor: { type: ActorType; tokenId: string | null; grantId: string | null; label: string | null };
}

export interface ListActivityOptions {
  /** The previous page's `nextCursor`; returns the events after it. */
  cursor?: string;
  collectionId?: string;
  tokenId?: string;
  /** The caller's own activity: "self" in the browser, "token" through agents. */
  source?: "self" | "token";
}
