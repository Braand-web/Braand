// In-app support tickets (B-18). A ticket belongs to its author: every read
// and write is scoped by user_id, so another account gets the same 404 as a
// missing ticket. Delays come from lib/support-policy.mjs, the same source
// the help center and the refund page announce.
import {db, uid} from './server';
import {AppError} from './core.mjs';
import {containsExplicitLoginSecret} from './chat-secret-guard.mjs';
import {SUPPORT_CATEGORIES, SUPPORT_SLA, firstResponseDueAt, supportCategory} from './support-policy.mjs';

type Who = {user: {userId: string; email: string}; tenant: string; organization: string};
type TicketRow = {id: string; category: string; subject: string; status: string; priority: string; first_response_due_at: number; created_at: number; updated_at: number; closed_at: number | null};

const MAX_OPEN_PER_USER = 10;
const MAX_CREATED_PER_HOUR = 5;

function cleanText(value: unknown, field: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new AppError(`Champ « ${field} » invalide.`, 400, 'support_invalid');
  const text = value.trim();
  if (text.length < min || text.length > max) throw new AppError(`Le champ « ${field} » doit contenir entre ${min} et ${max} caractères.`, 400, 'support_invalid');
  if (containsExplicitLoginSecret(text)) throw new AppError('Ne joignez jamais un mot de passe, un code ou une clé secrète à un ticket. Décrivez le problème sans le secret.', 400, 'support_secret_rejected');
  return text;
}
function present(row: TicketRow) {
  return {id: row.id, category: row.category, categoryLabel: supportCategory(row.category)?.label ?? row.category, subject: row.subject, status: row.status, priority: row.priority, firstResponseDueAt: row.first_response_due_at, createdAt: row.created_at, updatedAt: row.updated_at, closedAt: row.closed_at};
}

export function supportPolicy() {
  return {categories: SUPPORT_CATEGORIES, sla: SUPPORT_SLA};
}

export async function createTicket(who: Who, input: unknown, now = Date.now()) {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const category = typeof body.category === 'string' ? supportCategory(body.category) : null;
  if (!category) throw new AppError('Choisissez une catégorie de demande.', 400, 'support_invalid');
  const subject = cleanText(body.subject, 'sujet', 4, 160);
  const message = cleanText(body.message, 'message', 10, 4000);
  const counts = await db().prepare("SELECT (SELECT COUNT(*) FROM support_tickets WHERE user_id=? AND status!='closed') open, (SELECT COUNT(*) FROM support_tickets WHERE user_id=? AND created_at>?) recent").bind(who.user.userId, who.user.userId, now - 3600000).first<{open: number; recent: number}>();
  if (Number(counts?.recent) >= MAX_CREATED_PER_HOUR) throw new AppError('Trop de tickets créés en une heure. Réessayez plus tard ou complétez un ticket existant.', 429, 'support_rate_limited');
  if (Number(counts?.open) >= MAX_OPEN_PER_USER) throw new AppError('Vous avez déjà 10 tickets ouverts. Fermez ceux qui sont résolus avant d’en ouvrir un nouveau.', 409, 'support_too_many_open');
  const id = uid(), priority = category.urgent ? 'urgent' : 'normal', due = firstResponseDueAt(category.id, now);
  await db().batch([
    db().prepare('INSERT INTO support_tickets(id,user_id,workspace_id,organization_id,category,subject,status,priority,first_response_due_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(id, who.user.userId, who.tenant, who.organization, category.id, subject, 'open', priority, due, now, now),
    db().prepare("INSERT INTO support_messages(id,ticket_id,author,body,created_at) VALUES (?,?, 'user',?,?)").bind(uid(), id, message, now),
  ]);
  return {...present({id, category: category.id, subject, status: 'open', priority, first_response_due_at: due, created_at: now, updated_at: now, closed_at: null}), sla: SUPPORT_SLA.label};
}

export async function listTickets(who: Who) {
  const rows = (await db().prepare('SELECT * FROM support_tickets WHERE user_id=? ORDER BY updated_at DESC LIMIT 50').bind(who.user.userId).all<TicketRow>()).results;
  return {tickets: rows.map(present), sla: SUPPORT_SLA.label};
}

async function ownTicket(who: Who, id: string): Promise<TicketRow> {
  const row = await db().prepare('SELECT * FROM support_tickets WHERE id=? AND user_id=?').bind(id, who.user.userId).first<TicketRow>();
  if (!row) throw new AppError('Ticket introuvable.', 404, 'support_not_found');
  return row;
}

export async function getTicket(who: Who, id: string) {
  const ticket = await ownTicket(who, id);
  const messages = (await db().prepare('SELECT author,body,created_at FROM support_messages WHERE ticket_id=? ORDER BY created_at').bind(id).all<{author: string; body: string; created_at: number}>()).results;
  return {...present(ticket), messages: messages.map(m => ({author: m.author, body: m.body, createdAt: m.created_at})), sla: SUPPORT_SLA.label};
}

export async function replyTicket(who: Who, id: string, input: unknown, now = Date.now()) {
  const ticket = await ownTicket(who, id);
  if (ticket.status === 'closed') throw new AppError('Ce ticket est fermé. Ouvrez-en un nouveau si le problème persiste.', 409, 'support_closed');
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const message = cleanText(body.message, 'message', 2, 4000);
  await db().batch([
    db().prepare("INSERT INTO support_messages(id,ticket_id,author,body,created_at) VALUES (?,?, 'user',?,?)").bind(uid(), id, message, now),
    db().prepare("UPDATE support_tickets SET status='open',updated_at=? WHERE id=? AND user_id=?").bind(now, id, who.user.userId),
  ]);
  return getTicket(who, id);
}

export async function closeTicket(who: Who, id: string, now = Date.now()) {
  await ownTicket(who, id);
  await db().prepare("UPDATE support_tickets SET status='closed',closed_at=?,updated_at=? WHERE id=? AND user_id=?").bind(now, now, id, who.user.userId).run();
  return getTicket(who, id);
}
