/**
 * Test-only Mongo helpers.
 *
 * Default: in-memory MongoDB (mongodb-memory-server) — never touches production.
 * Optional: PAYDAY_SETTLE_TEST_URI must resolve to a DB name containing "test"
 * and must not be the production `finora` database.
 */
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

const FORBIDDEN_DB_NAMES = new Set([
  "finora",
  "admin",
  "local",
  "config",
  "production",
  "prod",
]);

export const PAYDAY_SETTLE_TEST_DB = "finora_payday_test";

let memoryServer: MongoMemoryServer | null = null;

/**
 * Rewrite a URI to a dedicated test database name.
 * Throws if the resulting DB name is not clearly a test DB.
 */
export function toSafeTestMongoUri(
  sourceUri: string,
  testDbName: string = PAYDAY_SETTLE_TEST_DB
): string {
  if (!/test/i.test(testDbName)) {
    throw new Error(`Test DB name must include "test": ${testDbName}`);
  }
  if (FORBIDDEN_DB_NAMES.has(testDbName.toLowerCase())) {
    throw new Error(`Refusing forbidden DB name: ${testDbName}`);
  }

  const uri = new URL(sourceUri);
  uri.pathname = `/${testDbName}`;
  const finalName = uri.pathname.replace(/^\//, "").split("/")[0] ?? "";
  if (
    !finalName ||
    FORBIDDEN_DB_NAMES.has(finalName.toLowerCase()) ||
    !/test/i.test(finalName)
  ) {
    throw new Error(
      `Refusing to run integration tests against non-test database: ${finalName}`
    );
  }
  return uri.toString();
}

export function assertTestDatabase(connection: typeof mongoose): void {
  const name = connection.connection.name;
  // Memory server default db is often "test"; external URI must include "test".
  if (!name || FORBIDDEN_DB_NAMES.has(name.toLowerCase())) {
    throw new Error(
      `Abort: connected to non-test database "${name}". Disconnecting.`
    );
  }
  if (name !== "test" && !/test/i.test(name)) {
    throw new Error(
      `Abort: connected to non-test database "${name}". Disconnecting.`
    );
  }
}

export async function connectPaydaySettleTestDb(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  const external = process.env.PAYDAY_SETTLE_TEST_URI?.trim();
  let uri: string;

  if (external) {
    uri = toSafeTestMongoUri(external, PAYDAY_SETTLE_TEST_DB);
  } else {
    memoryServer = await MongoMemoryServer.create({
      instance: { dbName: PAYDAY_SETTLE_TEST_DB },
    });
    uri = memoryServer.getUri(PAYDAY_SETTLE_TEST_DB);
  }

  await mongoose.connect(uri, {
    bufferCommands: false,
    retryWrites: false,
  });
  assertTestDatabase(mongoose);
  return mongoose;
}

export async function clearPaydaySettleTestCollections(): Promise<void> {
  assertTestDatabase(mongoose);
  const cols = await mongoose.connection.db?.collections();
  if (!cols) return;
  for (const col of cols) {
    await col.deleteMany({});
  }
}

export async function disconnectPaydaySettleTestDb(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
