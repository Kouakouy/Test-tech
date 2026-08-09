// scripts/setup-indexes.mjs
// Usage : npm run setup:indexes
// Crée l'index unique sur testId (idempotent, ne fait rien s'il existe déjà).
import { MongoClient } from "mongodb";
import "dotenv/config";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "test_tech";

if (!uri) {
  console.error("MONGODB_URI manquant. Renseigne-le dans .env.local avant de lancer ce script.");
  process.exit(1);
}

const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(dbName);
  await db.collection("candidates").createIndex({ testId: 1 }, { unique: true });
  await db.collection("candidates").createIndex({ email: 1 });
  console.log(`Index créés sur ${dbName}.candidates (testId unique, email).`);
} catch (err) {
  console.error("Erreur lors de la création des index :", err);
  process.exit(1);
} finally {
  await client.close();
}
