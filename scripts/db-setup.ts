// Creates the tables and a test unit with join code ARC123.
// Run: npm run db:setup   (reads DATABASE_URL from .env.local)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

const TEST_JOIN_CODE = "ARC123";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is not set. Add it to .env.local.");
    process.exit(1);
  }

  const client = new Client({ connectionString });
  await client.connect();
  try {
    const schema = readFileSync(join(process.cwd(), "db", "schema.sql"), "utf8");
    await client.query(schema);
    console.log("Schema applied.");

    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO units (teacher_name, topic, grade, join_code)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (join_code) DO UPDATE SET topic = EXCLUDED.topic
       RETURNING id`,
      ["Ms. Rivera", "Arc length, Calc 2", "College", TEST_JOIN_CODE],
    );
    console.log(`Test unit ready: join code ${TEST_JOIN_CODE}, id ${rows[0].id}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
