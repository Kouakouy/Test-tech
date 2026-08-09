import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";

const ALLOWED_STATUSES = ["started", "in_progress", "submitted"];

/**
 * Appelée par le wrapper `test-tech` depuis la machine du candidat, pas par
 * le recruteur — donc pas de x-admin-secret ici. La sécurité repose sur le
 * testId lui-même : c'est un identifiant à usage unique, imprévisible
 * (généré aléatoirement sur la page d'accueil), qui joue le rôle d'un
 * jeton de session. Il n'autorise que la mise à jour DU statut de CE
 * candidat, rien de plus sensible n'est exposé par cette route.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { testId: string } }
) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const status = body?.status;
  if (!ALLOWED_STATUSES.includes(status)) {
    return NextResponse.json(
      { error: `status doit être l'un de : ${ALLOWED_STATUSES.join(", ")}` },
      { status: 400 }
    );
  }

  try {
    const db = await getDb();
    const result = await db.collection("candidates").updateOne(
      { testId: params.testId },
      { $set: { status, updatedAt: new Date() } }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: "Test ID inconnu" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erreur MongoDB (PATCH /api/candidates/[testId]):", err);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
