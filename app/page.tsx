"use client";

import { useRef, useState } from "react";

export default function Home() {
  const [fullname, setFullname] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<{ fullname: string; testId: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Garde synchrone en plus du state React (qui ne se met à jour qu'au
  // prochain rendu) — évite qu'un double clic très rapide envoie deux
  // requêtes avant que le bouton n'ait eu le temps de se désactiver.
  const submittingRef = useRef(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;

    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullname: fullname.trim(), email: email.trim() }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 429) {
        throw new Error(data.error || "Trop de tentatives, réessaie dans quelques minutes.");
      }
      if (!res.ok) {
        throw new Error(data.error || "Une erreur est survenue, réessaie.");
      }

      setTicket({ fullname: fullname.trim(), testId: data.testId });
    } catch (err: any) {
      setError(err.message || "Impossible de contacter le serveur.");
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  }

  async function handleCopy() {
    if (!ticket) return;
    const cmd = `npx test-tech --id=${ticket.testId}`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // silencieux — le candidat peut sélectionner le texte manuellement
    }
  }

  return (
    <div className="stage">
      <p className="eyebrow">test-tech / accès candidat</p>

      <div className="card">
        <div className="titlebar">
          <div className="dot" />
          <div className="dot" />
          <div className="dot" />
          <span className="label">candidat@local</span>
        </div>

        <div className="body">
          {!ticket ? (
            <div className="form-view">
              <h1>Avant de commencer</h1>

              <div className="warning">
                <span className="mark">⚠</span>
                <div>
                  <p>
                    <strong>Ce test se déroule dans votre terminal</strong>, pas sur ce site.
                  </p>
                  <p>
                    Vous aurez besoin d&apos;un outil de codage IA installé sur votre machine
                    (Codex, OpenCode, Claude Code…).
                  </p>
                  <p>Votre session sera enregistrée pour évaluation.</p>
                  <p>
                    Prévoyez <strong>30 à 45 minutes</strong> dans un environnement calme.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit}>
                <div>
                  <label htmlFor="fullname">Nom complet</label>
                  <input
                    id="fullname"
                    type="text"
                    placeholder="Aïcha Koffi"
                    required
                    autoComplete="name"
                    value={fullname}
                    onChange={(e) => setFullname(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="email">Email</label>
                  <input
                    id="email"
                    type="email"
                    placeholder="aicha@exemple.com"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <button className="submit" type="submit" disabled={submitting}>
                  {submitting ? "Génération…" : "Générer mon accès →"}
                </button>
                {error && (
                  <p className="hint" style={{ color: "#e0705c" }}>
                    {error}
                  </p>
                )}
                <p className="hint">Vous recevrez une commande unique à coller dans votre terminal.</p>
              </form>
            </div>
          ) : (
            <div className="ticket show">
              <h1>C&apos;est prêt</h1>

              <div className="stub-row">
                <div className="stub-field">
                  <div className="k">Candidat</div>
                  <div className="v">{ticket.fullname}</div>
                </div>
                <div className="stub-field">
                  <div className="k">Test ID</div>
                  <div className="v">{ticket.testId}</div>
                </div>
              </div>

              <div className="perforation" />

              <div className="cmd-label">Collez ceci dans votre terminal</div>
              <div className="cmd-row">
                <code>
                  <span className="prompt">$</span> npx test-tech --id={ticket.testId}
                  <span className="caret" />
                </code>
                <button className={`copy-btn${copied ? " copied" : ""}`} onClick={handleCopy}>
                  {copied ? "copié ✓" : "copier"}
                </button>
              </div>

              <p className="ticket-note">
                Ouvrez un terminal dans le dossier du projet de test, collez la commande
                ci-dessus, puis suivez les instructions affichées. <b>Gardez cet identifiant</b>{" "}
                — il sert à retrouver votre session lors de la correction.
              </p>
            </div>
          )}
        </div>
      </div>

      <p className="footer-note">Une question avant de démarrer ? Écrivez-nous, on répond vite.</p>
    </div>
  );
}
