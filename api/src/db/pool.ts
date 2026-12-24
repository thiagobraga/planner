import pg from "pg";
import { DATABASE_URL } from "../config.js";

const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Without a listener, losing an idle connection ends the process. The pool replaces it.
pool.on("error", (error) => console.error("[postgres] idle connection lost:", error.message));

export default pool;
