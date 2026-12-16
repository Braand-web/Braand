"use client";
import {useCallback, useEffect, useState, type FormEvent} from "react";
import {api, post} from "@/lib/client-api";
import {SUPPORT_CATEGORIES, SUPPORT_SLA} from "@/lib/support-policy.mjs";

type Ticket = {id: string; categoryLabel: string; subject: string; status: string; firstResponseDueAt: number; updatedAt: number};
const statusLabel: Record<string, string> = {open: "En attente de réponse", answered: "Répondu", closed: "Fermé"};
const dateFr = (ms: number) => new Intl.DateTimeFormat("fr-FR", {dateStyle: "medium"}).format(new Date(ms));

export function SupportPanel() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [category, setCategory] = useState("technique");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    try { const result = await api<{tickets: Ticket[]}>("/api/support"); setTickets(result.tickets); }
    catch { /* le formulaire reste utilisable même si la liste échoue */ }
  }, []);
  useEffect(() => { const timer = setTimeout(() => void load(), 0); return () => clearTimeout(timer); }, [load]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/support", post({category, subject, message}));
      setSubject(""); setMessage("");
      setNotice("Ticket créé. " + SUPPORT_SLA.label);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Le ticket n’a pas pu être créé."); }
    finally { setBusy(false); }
  };
  const close = async (id: string) => {
    try { await api(`/api/support/${id}`, {method: "PATCH", headers: {"Content-Type": "application/json"}, body: JSON.stringify({action: "close"})}); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Fermeture impossible."); }
  };
  return <section className="settings-section" aria-labelledby="settings-support-title">
    <h4 id="settings-support-title">Support</h4>
    <p className="settings-intro">{SUPPORT_SLA.label} Ne joignez jamais un mot de passe, un code de validation ou un code secret : le support ne les demandera jamais.</p>
    {error && <div className="settings-error" role="alert"><p>{error}</p></div>}
    {notice && <p className="settings-service-note" role="status">{notice}</p>}
    <form className="settings-card" onSubmit={submit} style={{display: "grid", gap: 10, padding: 14}}>
      <label>Catégorie
        <select value={category} onChange={e => setCategory(e.target.value)} style={{display: "block", width: "100%", marginTop: 4}}>
          {SUPPORT_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label>Sujet
        <input value={subject} onChange={e => setSubject(e.target.value)} required minLength={4} maxLength={160} placeholder="Résumez le problème en une phrase" style={{display: "block", width: "100%", marginTop: 4}} />
      </label>
      <label>Message
        <textarea value={message} onChange={e => setMessage(e.target.value)} required minLength={10} maxLength={4000} rows={4} placeholder="Décrivez ce qui s’est passé, sans secret. Pour un paiement : date, montant, référence si vous l’avez." style={{display: "block", width: "100%", marginTop: 4}} />
      </label>
      <div><button type="submit" className="settings-button settings-primary" disabled={busy}>{busy ? "Envoi…" : "Créer le ticket"}</button></div>
    </form>
    {tickets.length === 0 && <p className="settings-service-note" role="status">Aucun ticket pour l’instant. Si vous en créez un ci-dessus, sa réponse apparaîtra ici.</p>}
    {tickets.length > 0 && <div className="settings-card" style={{marginTop: 12}}>
      {tickets.map(ticket => <div key={ticket.id} className="settings-row settings-row-action">
        <div className="settings-row-copy"><span>{ticket.subject}</span><small>{ticket.categoryLabel} · {statusLabel[ticket.status] ?? "En cours"} · première réponse visée le {dateFr(ticket.firstResponseDueAt)}</small></div>
        {ticket.status !== "closed" && <button type="button" className="settings-button" onClick={() => void close(ticket.id)}>Fermer</button>}
      </div>)}
    </div>}
  </section>;
}
