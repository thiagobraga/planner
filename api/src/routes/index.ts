import { Router, type Router as RouterType } from "express";
import taskRoutes from "./tasks.js";
import labelRoutes from "./labels.js";
import customFieldRoutes, { taskFieldRouter } from "./customFields.js";
import collectionRoutes from "./collections.js";
import sectionRoutes from "./sections.js";
import statusRoutes from "./statuses.js";
import viewRoutes from "./views.js";
import dailyRoutes from "./daily.js";
import filterRoutes from "./filters.js";
import searchRoutes from "./search.js";
import dateRoutes from "./dates.js";
import reminderRoutes, { taskReminderRouter } from "./reminders.js";
import commentRoutes, { taskCommentRouter } from "./comments.js";
import documentRoutes from "./documents.js";
import importRoutes from "./imports.js";
import preferencesRoutes from "./preferences.js";
import savedColorRoutes from "./savedColors.js";
import habitRoutes from "./habits.js";
import habitGroupRoutes from "./habitGroups.js";
import activityRoutes from "./activity.js";
import collaborationRoutes, { collectionCollabRouter } from "./collaboration.js";
import adminUserRoutes from "./adminUsers.js";
import adminStatsRoutes from "./adminStats.js";
import apiTokenRoutes from "./apiTokens.js";
import accountRoutes from "./account.js";
import calendarRoutes from "./calendar.js";
import mcpRoutes from "./mcp.js";
import oauthRoutes from "./oauth.js";
import { adminAuthMiddleware } from "../middleware/adminAuth.js";
import { requireSession } from "../middleware/requireScope.js";

const router: RouterType = Router();

// /health is mounted in index.ts ahead of authMiddleware; a copy here would be
// unreachable behind it.

// authMiddleware already ran globally in index.ts; adminAuth adds the role check.
router.use("/admin/users", requireSession, adminAuthMiddleware, adminUserRoutes);
router.use("/admin/stats", requireSession, adminAuthMiddleware, adminStatsRoutes);

router.use("/api-tokens", requireSession, apiTokenRoutes);
router.use("/account", requireSession, accountRoutes);
router.use("/calendar", requireSession, calendarRoutes);
router.use("/mcp", mcpRoutes);
router.use("/oauth", requireSession, oauthRoutes);

router.use("/tasks", taskRoutes);
router.use("/labels", labelRoutes);
router.use("/custom-fields", customFieldRoutes);
router.use("/tasks/:taskId/fields", taskFieldRouter);
router.use("/collections", collectionRoutes);
router.use("/views", viewRoutes);
router.use("/daily", dailyRoutes);
router.use("/filters", filterRoutes);
router.use("/search", searchRoutes);
router.use("/dates", dateRoutes);
router.use("/reminders", reminderRoutes);
router.use("/tasks/:taskId/reminders", taskReminderRouter);
router.use("/comments", commentRoutes);
router.use("/tasks/:taskId/comments", taskCommentRouter);
router.use("/tasks/:taskId/document", documentRoutes);
router.use("/imports", importRoutes);
router.use("/preferences", preferencesRoutes);
router.use("/saved-colors", savedColorRoutes);
router.use("/habits", habitRoutes);
router.use("/habit-groups", habitGroupRoutes);
router.use("/activity", activityRoutes);
router.use("/", collaborationRoutes);
router.use("/collections/:id", collectionCollabRouter);
router.use("/", sectionRoutes);
router.use("/", statusRoutes);

export default router;
