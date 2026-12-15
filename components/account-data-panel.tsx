"use client";
import {useCallback, useEffect, useState, type FormEvent} from "react";
import {api, post} from "@/lib/client-api";

type Blockers = {blockers: {code: string; message: string}[]; creditsForfeited: number; retained: string[]};

export function AccountDataPanel({email}: {email?: string}) {
  const [state, setState] = useState<Blockers | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const load = useCallback(async () => {
    try { setState(await api<Blockers>("/api/account/delete")); } catch { setState(null); }
  }, []);
  useEffect(() => { const timer = setTimeout(() => void load(), 0); return () => clearTimeout(timer); }, [load]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api<{receiptId: string; note: string}>("/api/account/delete", post({confirmation, email: confirmEmail}));
      setReceipt(`Reçu de suppression : ${result.receiptId}. ${result.note}`);
      setConfirming(false);
    } catch (e) { setError(e instanceof Error ? e.message : "La suppression n’a pas abouti."); }
    finally { setBusy(false); }
  };
  return <section className="settings-section" aria-labelledby="settings-data-title">
    <h4 id="settings-data-title">Vos données</h4>
    <div className="settings-card">
      <div className="settings-row settings-row-action">
        <div className="settings-row-copy"><span>Exporter mes données</span><small>JSON de votre espace personnel, sans les secrets. Téléchargez aussi vos fichiers depuis l’espace Fichiers.</small></div>
        <a className="settings-button" href="/api/account/export" download>Exporter</a>
      </div>
      <div className="settings-row settings-row-action">
        <div className="settings-row-copy"><span>Supprimer mon compte</span><small>Définitif : espace personnel, conversations, fichiers et sessions effacés.{state && state.creditsForfeited > 0 ? ` ${state.creditsForfeited} crédits restants seront perdus.` : ""}</small></div>
        {!receipt && <button type="button" className="settings-button" onClick={() => setConfirming(value => !value)}>Supprimer…</button>}
      </div>
    </div>
    {state && state.blockers.length > 0 && <div className="settings-error" role="alert">{state.blockers.map(b => <p key={b.code}>{b.message}</p>)}</div>}
    {error && <div className="settings-error" role="alert"><p>{error}</p></div>}
    {receipt && <p className="settings-service-note" role="status">{receipt}</p>}
    {confirming && !receipt && <form className="settings-card" onSubmit={submit} style={{display: "grid", gap: 10, padding: 14, marginTop: 12}}>
      <p>Les pièces financières anonymisées sont conservées pour les obligations comptables ({state?.retained.join(", ") ?? "factures et journal des crédits"}). Exportez vos données avant de continuer.</p>
      <label>Tapez SUPPRIMER
        <input value={confirmation} onChange={e => setConfirmation(e.target.value)} required style={{display: "block", width: "100%", marginTop: 4}} autoComplete="off" />
      </label>
      <label>Confirmez votre e-mail{email ? ` (${email})` : ""}
        <input value={confirmEmail} onChange={e => setConfirmEmail(e.target.value)} required type="email" style={{display: "block", width: "100%", marginTop: 4}} autoComplete="off" />
      </label>
      <div><button type="submit" className="settings-button" disabled={busy || confirmation !== "SUPPRIMER"}>{busy ? "Suppression…" : "Supprimer définitivement"}</button></div>
    </form>}
  </section>;
}
