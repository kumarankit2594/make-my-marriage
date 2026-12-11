import "server-only";
import { createConnection, type Connection } from "mongoose";
import { readDatabaseConfig } from "./config";

const runtime = globalThis as typeof globalThis & {
  weddingDatabase?: Promise<Connection>;
};

export function connectDatabase(): Promise<Connection> {
  if (!runtime.weddingDatabase) {
    const { uri, dbName } = readDatabaseConfig();
    const connection = createConnection(uri, {
      dbName,
      autoIndex: false,
      autoCreate: false,
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5_000,
    });

    runtime.weddingDatabase = connection.asPromise().catch(async () => {
      delete runtime.weddingDatabase;
      await connection.destroy().catch(() => undefined);
      throw new Error("Database connection unavailable.");
    });
  }

  return runtime.weddingDatabase;
}
