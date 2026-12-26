import type { Pool, PoolClient } from "pg";
import type { BoardViewModes, DailyView, DateDisplayFormat, NavStyle } from "../types/preferences.js";
import pool from "../db/pool.js";
import { AppError } from "../utils/AppError.js";
import { queueForNewTimeZone } from "./googleCalendar/choices.js";
import { buildEvent, publishEvent } from "./syncService.js";
import { runMutation } from "./mutationRunner.js";
import { validatePreferences } from "./preferencesValidation.js";
import type { UpdatePreferencesInput } from "../types/preferences.js";

interface PreferencesRow {
  user_id: string;
  time_zone: string;
  week_start: string;
  theme: string;
  notifications_enabled: boolean;
  font: string;
  show_dots: boolean;
  background: string;
  small_caps: boolean;
  hide_completed_tasks: boolean;
  show_notes: boolean;
  show_checkboxes: boolean;
  nav_style: NavStyle;
  agent_change_notices: boolean;
  locale: string;
  date_format: string;
  date_display_format: DateDisplayFormat;
  collapsed_collection_ids: string[];
  board_view_modes: BoardViewModes;
  daily_view: DailyView;
  full_width: boolean;
  align_task_items_right: boolean;
  move_completed_to_end: boolean;
}

function formatPreferences(row: PreferencesRow) {
  return {
    userId: row.user_id,
    timeZone: row.time_zone,
    weekStart: row.week_start,
    theme: row.theme,
    notificationsEnabled: row.notifications_enabled,
    font: row.font,
    showDots: row.show_dots,
    background: row.background,
    smallCaps: row.small_caps,
    hideCompletedTasks: row.hide_completed_tasks,
    showNotes: row.show_notes,
    showCheckboxes: row.show_checkboxes,
    navStyle: row.nav_style,
    agentChangeNotices: row.agent_change_notices,
    locale: row.locale,
    dateFormat: row.date_format ?? 'MMM DD ddd',
    dateDisplayFormat: row.date_display_format ?? "numeric",
    collapsedCollectionIds: row.collapsed_collection_ids,
    boardViewModes: row.board_view_modes ?? {},
    dailyView: row.daily_view,
    fullWidth: row.full_width,
    alignTaskItemsRight: row.align_task_items_right,
    moveCompletedToEnd: row.move_completed_to_end,
  };
}

export async function getPreferences(userId: string) {
  const result = await pool.query(
    `SELECT * FROM preferences WHERE user_id = $1`,
    [userId],
  );

  if (result.rows.length === 0) {
    throw new AppError({
      code: "NOT_FOUND",
      message: "Preferences not found",
      statusCode: 404,
    });
  }

  return formatPreferences(result.rows[0] as PreferencesRow);
}

export async function updatePreferences(userId: string, input: UpdatePreferencesInput) {
  validatePreferences(input);

  const setClauses: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (input.timeZone !== undefined) {
    setClauses.push(`time_zone = $${paramIndex++}`);
    values.push(input.timeZone);
  }
  if (input.weekStart !== undefined) {
    setClauses.push(`week_start = $${paramIndex++}`);
    values.push(input.weekStart);
  }
  if (input.theme !== undefined) {
    setClauses.push(`theme = $${paramIndex++}`);
    values.push(input.theme);
  }
  if (input.notificationsEnabled !== undefined) {
    setClauses.push(`notifications_enabled = $${paramIndex++}`);
    values.push(input.notificationsEnabled);
  }
  if (input.font !== undefined) {
    setClauses.push(`font = $${paramIndex++}`);
    values.push(input.font);
  }
  if (input.showDots !== undefined) {
    setClauses.push(`show_dots = $${paramIndex++}`);
    values.push(input.showDots);
  }
  if (input.background !== undefined) {
    setClauses.push(`background = $${paramIndex++}`);
    values.push(input.background);
  }
  if (input.smallCaps !== undefined) {
    setClauses.push(`small_caps = $${paramIndex++}`);
    values.push(input.smallCaps);
  }
  if (input.hideCompletedTasks !== undefined) {
    setClauses.push(`hide_completed_tasks = $${paramIndex++}`);
    values.push(input.hideCompletedTasks);
  }
  if (input.showNotes !== undefined) {
    setClauses.push(`show_notes = $${paramIndex++}`);
    values.push(input.showNotes);
  }
  if (input.showCheckboxes !== undefined) {
    setClauses.push(`show_checkboxes = $${paramIndex++}`);
    values.push(input.showCheckboxes);
  }
  if (input.navStyle !== undefined) {
    setClauses.push(`nav_style = $${paramIndex++}`);
    values.push(input.navStyle);
  }
  if (input.agentChangeNotices !== undefined) {
    setClauses.push(`agent_change_notices = $${paramIndex++}`);
    values.push(input.agentChangeNotices);
  }
  if (input.locale !== undefined) {
    setClauses.push(`locale = $${paramIndex++}`);
    values.push(input.locale);
  }
  if (input.dateFormat !== undefined) {
    setClauses.push(`date_format = $${paramIndex++}`);
    values.push(input.dateFormat);
  }
  if (input.dateDisplayFormat !== undefined) {
    setClauses.push(`date_display_format = $${paramIndex++}`);
    values.push(input.dateDisplayFormat);
  }
  if (input.collapsedCollectionIds !== undefined) {
    setClauses.push(`collapsed_collection_ids = $${paramIndex++}`);
    values.push([...new Set(input.collapsedCollectionIds)]);
  }
  if (input.boardViewModes !== undefined) {
    // Each sent entry is merged into the stored one, so changing one field of one
    // collection never drops its other fields or the other collections.
    setClauses.push(`board_view_modes = board_view_modes || COALESCE((
      SELECT jsonb_object_agg(entry.key, COALESCE(board_view_modes -> entry.key, '{}'::jsonb) || entry.value)
      FROM jsonb_each($${paramIndex++}::jsonb) AS entry
    ), '{}'::jsonb)`);
    values.push(input.boardViewModes);
  }
  if (input.dailyView !== undefined) {
    setClauses.push(`daily_view = $${paramIndex++}`);
    values.push({ style: input.dailyView.style, range: input.dailyView.range });
  }
  if (input.fullWidth !== undefined) {
    setClauses.push(`full_width = $${paramIndex++}`);
    values.push(input.fullWidth);
  }
  if (input.alignTaskItemsRight !== undefined) {
    setClauses.push(`align_task_items_right = $${paramIndex++}`);
    values.push(input.alignTaskItemsRight);
  }
  if (input.moveCompletedToEnd !== undefined) {
    setClauses.push(`move_completed_to_end = $${paramIndex++}`);
    values.push(input.moveCompletedToEnd);
  }

  if (setClauses.length === 0) {
    return getPreferences(userId);
  }

  values.push(userId);
  const write = async (db: Pool | PoolClient) => {
    const result = await db.query<PreferencesRow>(
      `UPDATE preferences SET ${setClauses.join(", ")} WHERE user_id = $${paramIndex} RETURNING *`,
      values,
    );

    if (result.rows.length === 0) {
      throw new AppError({
        code: "NOT_FOUND",
        message: "Preferences not found",
        statusCode: 404,
      });
    }
    return formatPreferences(result.rows[0]);
  };
  const updateEvent = (preferences: ReturnType<typeof formatPreferences>) => ({
    entityType: "preferences",
    eventType: "updated",
    entityId: userId,
    userId,
    payload: preferences,
  } as const);

  if (input.dateDisplayFormat !== undefined || input.timeZone !== undefined) {
    return runMutation(async (tx) => {
      const preferences = await write(tx.client);
      if (input.dateDisplayFormat !== undefined) {
        await tx.recordActivity({
          ...updateEvent(preferences),
          collectionId: null,
          afterData: { dateDisplayFormat: preferences.dateDisplayFormat },
        });
      }
      if (input.timeZone !== undefined) await queueForNewTimeZone(tx.client, userId);
      tx.emit(updateEvent(preferences));
      return preferences;
    });
  }

  const preferences = await write(pool);
  publishEvent(buildEvent(updateEvent(preferences))).catch((err) => console.error("[sync] publish failed", err));
  return preferences;
}
