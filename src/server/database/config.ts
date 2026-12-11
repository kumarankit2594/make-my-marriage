import "server-only";
import { z } from "zod";

const databaseEnvironment = z.object({
  MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\/\S+$/),
  MONGODB_DB_NAME: z.string().regex(/^[a-zA-Z0-9_-]{1,63}$/),
});

export function readDatabaseConfig(environment: Record<string, string | undefined> = process.env) {
  const result = databaseEnvironment.safeParse(environment);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map(issue => issue.path.join(".")))];
    throw new Error(`Missing or invalid database configuration: ${names.join(", ")}`);
  }

  return { uri: result.data.MONGODB_URI, dbName: result.data.MONGODB_DB_NAME };
}
