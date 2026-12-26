// Shared wire contract. api/src/contracts and app/src/contracts must stay
// byte-identical (infra/scripts/ci/check-contracts.sh): types only, no imports.

/** `setup`: connected, but the user has not started syncing yet. */
export type CalendarConnectionStatus = 'setup' | 'active' | 'needs_reconnect' | 'calendar_missing';

export interface CalendarChoices {
  syncEvents: boolean;
  syncTasks: boolean;
  syncNotes: boolean;
}

export interface CalendarConnection extends CalendarChoices {
  status: CalendarConnectionStatus;
  googleEmail: string;
  calendarName: string | null;
  lastSyncedAt: string | null;
  /** Items not sent to Google yet. */
  waiting: number;
}

export interface CalendarState {
  /** False when the server has no Google settings: hide the feature. */
  available: boolean;
  connection: CalendarConnection | null;
}

/** `?calendar=` on /settings/integrations after the user returns from Google. */
export type CalendarConnectResult =
  | 'connected'
  | 'cancelled'
  | 'permission_missing'
  | 'other_account'
  | 'expired'
  | 'failed';

export interface CalendarDisconnectResult {
  /** False: Google may still list Planner, so the user should remove it there. */
  revoked: boolean;
  calendarDeleted: boolean;
}
