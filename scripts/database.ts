import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { bootstrapInput, provisionWeddingCreator } from "../src/modules/auth/service";
import { connectDatabase } from "../src/server/database/connection";
import { prepareDatabase } from "../src/server/database/indexes";

async function readPassword() {
  if (process.env.MMM_BOOTSTRAP_PASSWORD) return process.env.MMM_BOOTSTRAP_PASSWORD;
  if (!stdin.isTTY) return undefined;

  const mutedOutput = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const prompt = createInterface({ input: stdin, output: mutedOutput, terminal: true });
  stdout.write("New password (12–128 characters): ");
  try {
    return await prompt.question("");
  } finally {
    prompt.close();
    stdout.write("\n");
  }
}

async function main() {
  const [, , command, email, displayName] = process.argv;
  if (command === "prepare") {
    await prepareDatabase();
    console.log("Database collections and indexes are ready.");
  } else if (command === "create-organizer") {
    const input = bootstrapInput.safeParse({ email, displayName, password: await readPassword() });
    if (!input.success) {
      console.error("Provide a valid email, display name, and password of 12–128 characters.");
      process.exitCode = 1;
      return;
    }
    await prepareDatabase();
    await provisionWeddingCreator(input.data);
    console.log("Wedding creator account provisioned.");
  }
}

main().catch(() => {
  console.error("Database command failed. Check database configuration, permissions, and whether the account already exists.");
  process.exitCode = 1;
}).finally(async () => {
  try {
    const connection = await connectDatabase();
    await connection.destroy();
  } catch {
    // A failed or unconfigured connection has nothing to close.
  }
});
