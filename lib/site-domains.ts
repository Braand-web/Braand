// Custom domains for published sites (Lot 5 reste). Claim + DNS TXT
// ownership proof + Host routing in services/sites/handler.mjs, behind
// SITES_CUSTOM_DOMAIN_ENABLED (default OFF).
//
// What is coded and provable here: domain validation, one claim per
// domain, TXT verification via DNS-over-HTTPS, verified-only serving.
// What activation still needs (documented, not faked): the hostname
// must be attached to the Worker (Cloudflare custom hostname or a zone
// route) so requests for it reach Braand at all — that needs a
// Cloudflare permission/zone decision from Franck. Until then the flag
// stays OFF and claims are refused with an honest message.
import {z} from 'zod';
import {auditLog, authorize, config, db, getResource, uid} from './server';
import {AppError} from './core.mjs';
import type {BillingIdentity} from './billing';

export const customDomainEnabled = () => config().SITES_CUSTOM_DOMAIN_ENABLED === 'true';

const DOMAIN_PATTERN = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export function normalizeDomain(raw: string): string {
  const domain = raw.trim().toLowerCase().replace(/\.$/, '');
  if (!DOMAIN_PATTERN.test(domain) || domain.endsWith('.braand.fun') || domain === 'braand.fun'
    || domain.endsWith('.workers.dev')) {
    throw new AppError('Domaine invalide. Exemple : www.monentreprise.com', 400, 'site_domain_invalid');
  }
  return domain;
}

let schemaReady: Promise<void> | null = null;
export function ensureSiteDomainsSchema() {
  schemaReady ??= db().batch([
    db().prepare(`CREATE TABLE IF NOT EXISTS site_domains(
      id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, organization_id TEXT NOT NULL,
      resource_id TEXT NOT NULL, domain TEXT NOT NULL UNIQUE,
      verify_token TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
        CHECK(status IN ('pending','verified','revoked')),
      verified_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`),
    db().prepare('CREATE INDEX IF NOT EXISTS site_domains_resource ON site_domains(resource_id,status)'),
  ]).then(() => undefined).catch((error) => { schemaReady = null; throw error; });
  return schemaReady;
}

function requireEnabled() {
  if (!customDomainEnabled()) {
    throw new AppError(
      'Le domaine personnalisé n’est pas encore activé sur Braand : il faut d’abord rattacher le domaine au serveur. Votre site reste en ligne sur son adresse Braand.',
      503, 'site_domain_disabled',
    );
  }
}

async function siteResource(who: BillingIdentity, siteId: string) {
  const resource = await getResource(who.tenant, siteId);
  if (resource.kind !== 'site' || resource.status === 'deleted') throw new AppError('Site introuvable.', 404, 'site_not_found');
  return resource;
}

const publicDomain = (row: {domain: string; verify_token: string; status: string; verified_at: number | null}) => ({
  domain: row.domain,
  status: row.status,
  verifiedAt: row.verified_at,
  dns: row.status === 'verified' ? null : {
    type: 'TXT',
    name: `_braand-verify.${row.domain}`,
    value: `braand-verify=${row.verify_token}`,
    instruction: `Ajoutez cet enregistrement TXT chez votre registrar, puis cliquez « Vérifier ». La propagation peut prendre quelques minutes.`,
  },
});

export async function listSiteDomains(who: BillingIdentity, siteId: string) {
  await ensureSiteDomainsSchema();
  await siteResource(who, siteId);
  const rows = await db().prepare("SELECT domain,verify_token,status,verified_at FROM site_domains WHERE resource_id=? AND workspace_id=? AND status!='revoked' ORDER BY created_at")
    .bind(siteId, who.tenant).all<{domain: string; verify_token: string; status: string; verified_at: number | null}>();
  return {enabled: customDomainEnabled(), domains: rows.results.map(publicDomain)};
}

export async function claimSiteDomain(who: BillingIdentity, siteId: string, raw: unknown) {
  requireEnabled();
  await authorize(who.tenant, who.user.userId, 'write');
  await ensureSiteDomainsSchema();
  await siteResource(who, siteId);
  const domain = normalizeDomain(z.object({domain: z.string().min(4).max(253)}).strict().parse(raw).domain);
  const existing = await db().prepare("SELECT workspace_id,resource_id,status FROM site_domains WHERE domain=? AND status!='revoked'")
    .bind(domain).first<{workspace_id: string; resource_id: string; status: string}>();
  if (existing && !(existing.workspace_id === who.tenant && existing.resource_id === siteId)) {
    throw new AppError('Ce domaine est déjà rattaché à un autre site.', 409, 'site_domain_taken');
  }
  if (!existing) {
    const token = [...crypto.getRandomValues(new Uint8Array(18))]
      .map((b) => b.toString(16).padStart(2, '0')).join('');
    const now = Date.now();
    await db().prepare(`INSERT INTO site_domains(id,workspace_id,organization_id,resource_id,domain,verify_token,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'pending',?,?)`)
      .bind(uid(), who.tenant, who.organization, siteId, domain, token, now, now).run();
    await auditLog(who.tenant, who.user.userId, 'site.domain_claim', siteId, {domain});
  }
  return listSiteDomains(who, siteId);
}

type DohAnswer = {Answer?: Array<{type: number; data: string}>};
export async function verifySiteDomain(
  who: BillingIdentity, siteId: string, raw: unknown,
  fetchImpl: typeof fetch = fetch,
) {
  requireEnabled();
  await authorize(who.tenant, who.user.userId, 'write');
  await ensureSiteDomainsSchema();
  await siteResource(who, siteId);
  const domain = normalizeDomain(z.object({domain: z.string().min(4).max(253)}).strict().parse(raw).domain);
  const row = await db().prepare("SELECT verify_token,status FROM site_domains WHERE domain=? AND resource_id=? AND workspace_id=? AND status!='revoked'")
    .bind(domain, siteId, who.tenant).first<{verify_token: string; status: string}>();
  if (!row) throw new AppError('Domaine introuvable pour ce site.', 404, 'site_domain_not_found');
  if (row.status === 'verified') return listSiteDomains(who, siteId);
  const expected = `braand-verify=${row.verify_token}`;
  let found = false;
  try {
    const response = await fetchImpl(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent('_braand-verify.' + domain)}&type=TXT`,
      {headers: {accept: 'application/dns-json'}, signal: AbortSignal.timeout(10000)},
    );
    if (response.ok) {
      const data = await response.json() as DohAnswer;
      found = (data.Answer || []).some((answer) =>
        answer.type === 16 && answer.data.replaceAll('"', '').trim() === expected);
    }
  } catch { found = false; }
  if (!found) {
    throw new AppError(
      `Enregistrement TXT introuvable pour _braand-verify.${domain}. Vérifiez la valeur chez votre registrar et réessayez dans quelques minutes.`,
      422, 'site_domain_dns_missing',
    );
  }
  await db().prepare("UPDATE site_domains SET status='verified',verified_at=?,updated_at=? WHERE domain=?")
    .bind(Date.now(), Date.now(), domain).run();
  await auditLog(who.tenant, who.user.userId, 'site.domain_verified', siteId, {domain});
  return listSiteDomains(who, siteId);
}

export async function removeSiteDomain(who: BillingIdentity, siteId: string, raw: unknown) {
  await authorize(who.tenant, who.user.userId, 'write');
  await ensureSiteDomainsSchema();
  await siteResource(who, siteId);
  const domain = normalizeDomain(z.object({domain: z.string().min(4).max(253)}).strict().parse(raw).domain);
  await db().prepare("UPDATE site_domains SET status='revoked',updated_at=? WHERE domain=? AND resource_id=? AND workspace_id=?")
    .bind(Date.now(), domain, siteId, who.tenant).run();
  await auditLog(who.tenant, who.user.userId, 'site.domain_remove', siteId, {domain});
  return listSiteDomains(who, siteId);
}
