import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

const ID_CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // sans caractères ambigus (0/O, 1/I)

function slugify(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 8) || "candidat"
  );
}

function randomCode(len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) out += ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)];
  return out;
}

function makeTestId(firstName: string): string {
  return `TT-${randomCode(4)}-${slugify(firstName).toUpperCase()}`;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const allowed = await checkRateLimit(ip, "candidates:create");
  if (!allowed) {
    return NextResponse.json(
      { error: "Trop de tentatives, réessaie dans quelques minutes." },
      { status: 429 }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const fullname = body?.fullname?.trim();
  const email = body?.email?.trim().toLowerCase();

  if (!fullname || !email) {
    return NextResponse.json({ error: "fullname et email sont requis" }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "email invalide" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const candidates = db.collection("candidates");

    await candidates.createIndex({ testId: 1 }, { unique: true });
    await candidates.createIndex({ email: 1 });

    // Un même candidat qui revient (rechargement de page, double clic sur
    // le lien reçu par email...) récupère son testId existant plutôt que
    // d'en générer un nouveau — évite les doublons dans le tableau /admin.
    const existing = await candidates.findOne({ email });
    if (existing) {
      if (existing.fullname !== fullname) {
        await candidates.updateOne(
          { _id: existing._id },
          { $set: { fullname, updatedAt: new Date() } }
        );
      }
      return NextResponse.json({ ok: true, testId: existing.testId, reused: true }, { status: 200 });
    }

    const first = fullname.split(/\s+/)[0] || "candidat";

    // Collision d'ID extrêmement improbable vu l'espace aléatoire, mais on
    // gère le cas plutôt que de faire échouer l'inscription du candidat.
    let testId = makeTestId(first);
    let inserted = false;
    for (let attempt = 0; attempt < 3 && !inserted; attempt++) {
      try {
        await candidates.insertOne({
          fullname,
          email,
          testId,
          status: "started",
          startedAt: new Date(),
          updatedAt: new Date(),
          userAgent: req.headers.get("user-agent") || null,
        });
        inserted = true;
      } catch (err: any) {
        if (err?.code === 11000 && attempt < 2) {
          testId = makeTestId(first);
          continue;
        }
        throw err;
      }
    }

    return NextResponse.json({ ok: true, testId, reused: false }, { status: 201 });
  } catch (err) {
    console.error("Erreur MongoDB (POST /api/candidates):", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const secret = req.headers.get("x-admin-secret");
  if (!process.env.ADMIN_SECRET || secret !== process.env.ADMIN_SECRET) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    const db = await getDb();
    const candidates = await db
      .collection("candidates")
      .find({})
      .sort({ startedAt: -1 })
      .limit(200)
      .toArray();

    return NextResponse.json(candidates);
  } catch (err) {
    console.error("Erreur MongoDB (GET /api/candidates):", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
