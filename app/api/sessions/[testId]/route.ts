import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";

export async function GET(
  req: NextRequest,
  { params }: { params: { testId: string } }
) {
  const secret = req.headers.get("x-admin-secret");
  if (!process.env.ADMIN_SECRET || secret !== process.env.ADMIN_SECRET) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  try {
    const db = await getDb();
    const session = await db.collection("sessions").findOne({ testId: params.testId });

    if (!session) {
      return NextResponse.json({ error: "Aucun log pour ce candidat" }, { status: 404 });
    }

    return NextResponse.json({
      testId: session.testId,
      log: session.log,
      sizeBytes: session.sizeBytes,
      receivedAt: session.receivedAt,
    });
  } catch (err) {
    console.error("Erreur MongoDB (GET /api/sessions/[testId]):", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
