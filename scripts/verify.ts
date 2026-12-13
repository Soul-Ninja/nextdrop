import postgres from "postgres";
import { z } from "zod";
import { stage } from "../src/lib/verification/extract";
import { approve } from "../src/lib/verification/publish";

async function main() {
  const action = z.enum(["stage","approve"]).parse(process.argv[2]);
  const id = z.uuid().parse(process.argv[3]);
  const db = postgres(z.string().min(1).parse(process.env.DATABASE_URL));
  try {
    console.log(action === "stage" ? await stage(db,id) : await approve(db,id));
  } finally {
    await db.end();
  }
}

main().catch(() => {
  console.error("Verification failed. Check evidence, authority, review eligibility and database access.");
  process.exitCode = 1;
});
