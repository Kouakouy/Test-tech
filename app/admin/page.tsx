"use client";

import { Fragment, useState } from "react";

interface Candidate {
  _id: string;
  fullname: string;
  email: string;
  testId: string;
  status: string;
  startedAt: string;
}

// "submitted" veut dire "a quitté sa session agent", pas "a rendu un
// travail validé" — le libellé évite volontairement de suggérer une
// évaluation de qualité.
const STATUS_LABEL: Record<string, string> = {
  started: "inscrit",
  in_progress: "en cours",
  submitted: "session terminée",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminPage() {
  const [secret, setSecret] = useState("");
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  const [openLogFor, setOpenLogFor] = useState<string | null>(null);
  const [logContent, setLogContent] = useState<string | null>(null);
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  async function load(currentSecret: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/candidates", {
        headers: { "x-admin-secret": currentSecret },
        cache: "no-store",
      });
      if (res.status === 401) {
        setError("Secret incorrect.");
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error("Erreur serveur");
      const data = await res.json();
      setCandidates(data);
      setUnlocked(true);
    } catch (err: any) {
      setError(err.message || "Impossible de charger la liste.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    load(secret);
  }

  async function toggleLog(testId: string) {
    if (openLogFor === testId) {
      setOpenLogFor(null);
      setLogContent(null);
      return;
    }
    setOpenLogFor(testId);
    setLogContent(null);
    setLogError(null);
    setLogLoading(true);
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(testId)}`, {
        headers: { "x-admin-secret": secret },
        cache: "no-store",
      });
      if (res.status === 404) {
        setLogError("Ce candidat n'a pas encore de log de session.");
        return;
      }
      if (!res.ok) throw new Error("Erreur serveur");
      const data = await res.json();
      setLogContent(data.log);
    } catch (err: any) {
      setLogError(err.message || "Impossible de charger le log.");
    } finally {
      setLogLoading(false);
    }
  }

  function downloadLog(testId: string) {
    if (!logContent) return;
    const blob = new Blob([logContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${testId}.log`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="stage" style={{ maxWidth: unlocked ? 820 : 520 }}>
      <p className="eyebrow">test-tech / espace recruteur</p>

      <div className="card">
        <div className="titlebar">
          <div className="dot" />
          <div className="dot" />
          <div className="dot" />
          <span className="label">admin@local</span>
        </div>

        <div className="body">
          {!unlocked ? (
            <div className="form-view">
              <h1>Accès recruteur</h1>
              <form onSubmit={handleSubmit}>
                <div>
                  <label htmlFor="secret">Secret admin</label>
                  <input
                    id="secret"
                    type="password"
                    placeholder="••••••••"
                    required
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                  />
                </div>
                <button className="submit" type="submit" disabled={loading}>
                  {loading ? "Vérification…" : "Voir les candidats →"}
                </button>
                {error && (
                  <p className="hint" style={{ color: "#e0705c" }}>
                    {error}
                  </p>
                )}
                <p className="hint">
                  La valeur de <code>ADMIN_SECRET</code> définie dans tes variables
                  d&apos;environnement.
                </p>
              </form>
            </div>
          ) : (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 18,
                }}
              >
                <h1 style={{ margin: 0 }}>
                  {candidates?.length ?? 0} candidat{(candidates?.length ?? 0) > 1 ? "s" : ""}
                </h1>
                <button className="copy-btn" onClick={() => load(secret)} disabled={loading}>
                  {loading ? "…" : "rafraîchir"}
                </button>
              </div>

              {candidates && candidates.length === 0 && (
                <p className="hint">Aucun candidat n&apos;a encore démarré le test.</p>
              )}

              {candidates && candidates.length > 0 && (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Candidat</th>
                      <th>Email</th>
                      <th>Test ID</th>
                      <th>Statut</th>
                      <th>Démarré</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((c) => (
                      <Fragment key={c._id}>
                        <tr>
                          <td>{c.fullname}</td>
                          <td className="dim">{c.email}</td>
                          <td className="mono">{c.testId}</td>
                          <td>
                            <span className={`badge badge-${c.status}`}>
                              {STATUS_LABEL[c.status] || c.status}
                            </span>
                          </td>
                          <td className="dim">{formatDate(c.startedAt)}</td>
                          <td>
                            <button className="copy-btn" onClick={() => toggleLog(c.testId)}>
                              {openLogFor === c.testId ? "fermer" : "voir le log"}
                            </button>
                          </td>
                        </tr>
                        {openLogFor === c.testId && (
                          <tr>
                            <td colSpan={6} style={{ padding: "0 0 16px" }}>
                              {logLoading && <p className="hint">Chargement du log…</p>}
                              {logError && (
                                <p className="hint" style={{ color: "#e0705c" }}>
                                  {logError}
                                </p>
                              )}
                              {logContent && (
                                <div>
                                  <div
                                    style={{
                                      display: "flex",
                                      justifyContent: "flex-end",
                                      marginBottom: 6,
                                    }}
                                  >
                                    <button
                                      className="copy-btn"
                                      onClick={() => downloadLog(c.testId)}
                                    >
                                      télécharger
                                    </button>
                                  </div>
                                  <pre className="log-view">{logContent}</pre>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
