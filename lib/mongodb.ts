import dns from "node:dns";
import { MongoClient } from "mongodb";

// mongodb+srv:// a besoin de résoudre un enregistrement DNS SRV pour
// découvrir les serveurs du cluster. Certains réseaux (DNS de FAI
// restrictif, VPN, certains routeurs/box) résolvent le DNS classique mais
// pas les enregistrements SRV, ce qui donne "querySrv ECONNREFUSED" — une
// erreur réseau, pas un problème d'identifiants ou de code. On force un
// résolveur fiable pour contourner ça, quel que soit le réseau.
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const uri = process.env.MONGODB_URI;

if (!uri) {
  throw new Error(
    "MONGODB_URI manquant. Ajoute-le dans .env.local (voir .env.local.example) " +
      "ou dans les variables d'environnement de ton hébergeur."
  );
}

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

let clientPromise: Promise<MongoClient>;

if (process.env.NODE_ENV === "development") {
  // En dev, Next.js recharge les modules à chaud : on garde le client sur
  // l'objet global pour ne pas ouvrir une nouvelle connexion à chaque reload.
  if (!global._mongoClientPromise) {
    const client = new MongoClient(uri);
    global._mongoClientPromise = client.connect();
  }
  clientPromise = global._mongoClientPromise;
} else {
  // En prod (serverless), une nouvelle instance de module par invocation
  // est normale ; pas besoin du cache global.
  const client = new MongoClient(uri);
  clientPromise = client.connect();
}

export default clientPromise;

export function getDb() {
  const dbName = process.env.MONGODB_DB || "test_tech";
  return clientPromise.then((client) => client.db(dbName));
}