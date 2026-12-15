// Lot 7 — branchement du pipeline médias sur l'ingestion existante et les
// adaptateurs réels (service de rendu ffmpeg, catalogue fal approuvé).
// Planification honnête d'abord : aucune exécution, aucun débit, tant que
// MEDIA_PIPELINE_ENABLED est OFF (défaut) ou qu'une étape est indisponible
// (ex. transcription sans modèle ASR approuvé et tarifé au catalogue).
import {z} from 'zod';
import {authorize, config, db, uid, auditLog} from './server';
import {AppError} from './core.mjs';
import {currentSubscription, type BillingIdentity} from './billing';
import {falCatalog, falAvailability} from './providers';
import {renderReadiness, videoEditingReadiness} from './media-render';
import {planMediaPipeline, MEDIA_PIPELINE_OPS} from './media-pipeline.mjs';

export const mediaPipelineEnabled = () => config().MEDIA_PIPELINE_ENABLED === 'true';

const input = z.object({
  fileId: z.string().min(1).max(80).optional(),
  bytes: z.number().int().positive(),
  seconds: z.number().positive().max(24 * 3600),
  ops: z.array(z.enum(MEDIA_PIPELINE_OPS as unknown as [string, ...string[]])).min(1).max(6),
}).strict();

export async function planMediaJob(who: BillingIdentity, raw: unknown) {
  await authorize(who.tenant, who.user.userId, 'read');
  const p = input.parse(raw);
  if (p.fileId) {
    // Le fichier doit appartenir à l'espace et sa taille réelle fait foi.
    const file = await db().prepare("SELECT size_bytes,detected_mime FROM files WHERE id=? AND workspace_id=? AND status='ready'")
      .bind(p.fileId, who.tenant).first<{size_bytes: number; detected_mime: string}>();
    if (!file) throw new AppError('Fichier introuvable dans la bibliothèque.', 404, 'file_not_found');
    if (!/^(video|audio)\//.test(file.detected_mime || ''))
      throw new AppError('Le pipeline médias attend un fichier vidéo ou audio de votre bibliothèque.', 415, 'media_type_invalid');
    p.bytes = file.size_bytes;
  }
  const sub = await currentSubscription(who.organization).catch(() => null);
  const plan = sub?.plan || 'essential';
  const catalog: ReturnType<typeof falCatalog> = (() => { try { return falCatalog(); } catch { return []; } })();
  const result = planMediaPipeline({
    plan, bytes: p.bytes, seconds: p.seconds, ops: p.ops,
    readiness: {fal: falAvailability().ready, render: renderReadiness().ready, videoEditing: videoEditingReadiness().ready},
    falCatalog: catalog,
  });
  const enabled = mediaPipelineEnabled();
  let jobId: string | null = null;
  if (enabled && result.ok) {
    jobId = uid();
    const now = Date.now();
    await db().batch([
      db().prepare(`CREATE TABLE IF NOT EXISTS media_pipeline_jobs(
        id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
        file_id TEXT,plan TEXT NOT NULL,ops TEXT NOT NULL,steps TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','blocked','approved','running','succeeded','failed')),
        credits INTEGER,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)`),
      db().prepare('INSERT INTO media_pipeline_jobs(id,workspace_id,organization_id,file_id,plan,ops,steps,status,credits,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .bind(jobId, who.tenant, who.organization, p.fileId || null, plan, JSON.stringify(p.ops), JSON.stringify(result.steps), 'planned', result.totalCredits, now, now),
    ]);
    await auditLog(who.tenant, who.user.userId, 'media.pipeline.planned', jobId, {ops: p.ops, credits: result.totalCredits});
  }
  return {enabled, plan, jobId, ...result,
    note: enabled ? 'Plan enregistré ; l’exécution exigera une approbation exacte du devis.' : 'Pipeline en attente d’activation : plan consultable, aucune exécution ni débit.'};
}
