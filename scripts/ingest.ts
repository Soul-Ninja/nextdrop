import postgres from "postgres";
import { run } from "../src/lib/ingestion/runner";

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("missing database");
  const db = postgres(process.env.DATABASE_URL, { max: 2, connect_timeout: 10 });
  try {
    const results = await run(db);
    console.log("Ingestion outcomes", results);
    if (results.includes("failed")) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main().catch(() => {
  console.error("Ingestion unavailable. Check database configuration and permissions.");
  process.exitCode = 1;
});
