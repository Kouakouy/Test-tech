import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";

// Un log de session texte de plusieurs Mo serait anormal pour un test de
// 45 min — on plafonne pour éviter qu'un usage détourné remplisse la base.
const MAX_LOG_BYTES = 3 * 1024 * 1024; // 3 Mo

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const testId = body?.testId?.trim();
  const log = body?.log;

  if (!testId || typeof log !== "string") {
    return NextResponse.json({ error: "testId et log sont requis" }, { status: 400 });
  }

  if (Buffer.byteLength(log, "utf8") > MAX_LOG_BYTES) {
    return NextResponse.json({ error: "Log trop volumineux" }, { status: 413 });
  }

  try {
    const db = await getDb();

    // On n'accepte un log que pour un testId qui correspond à un candidat
    // connu — évite qu'un tiers dépose des logs orphelins.
    const candidate = await db.collection("candidates").findOne({ testId });
    if (!candidate) {
      return NextResponse.json({ error: "Test ID inconnu" }, { status: 404 });
    }

    await db.collection("sessions").updateOne(
      { testId },
      {
        $set: {
          testId,
          log,
          sizeBytes: Buffer.byteLength(log, "utf8"),
          receivedAt: new Date(),
        },
      },
      { upsert: true }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erreur MongoDB (POST /api/sessions):", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
