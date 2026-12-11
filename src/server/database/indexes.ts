import "server-only";
import { authModels } from "@/modules/auth/models";
import { weddingModels } from "@/modules/weddings/models";
import { connectDatabase } from "./connection";

export async function prepareDatabase() {
  const connection = await connectDatabase();
  const models = { ...authModels(connection), ...weddingModels(connection) };
  for (const model of Object.values(models)) {
    await model.createCollection();
    await model.createIndexes();
  }
}
