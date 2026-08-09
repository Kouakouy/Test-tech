import { getDb } from "./mongodb";

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 5;

/**
 * Rate-limit simple par IP, basé sur une collection Mongo à expiration TTL.
 * Pas de mémoire partagée nécessaire (fonctionne même en serverless où
 * chaque invocation peut être une instance différente), au prix d'un aller-
 * retour DB par requête. Suffisant pour se protéger d'un abus basique sur
 * un formulaire public — pas conçu pour tenir sous une vraie attaque DDoS.
 */
export async function checkRateLimit(ip: string, bucket: string): Promise<boolean> {
  const db = await getDb();
  const col = db.collection("rate_limits");
  await col.createIndex({ createdAt: 1 }, { expireAfterSeconds: Math.ceil(WINDOW_MS / 1000) });

  const since = new Date(Date.now() - WINDOW_MS);
  const count = await col.countDocuments({ ip, bucket, createdAt: { $gte: since } });

  if (count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }

  await col.insertOne({ ip, bucket, createdAt: new Date() });
  return true;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "unknown";
}
