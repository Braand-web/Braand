// Lot 7 — pipeline médias réels : interface unique au-dessus des adaptateurs
// EXISTANTS, aucun nouveau provider payant.
//  - Montage/ffmpeg : service de rendu existant (lib/media-render.ts,
//    readiness + tarif vérifié + réservation crédits déjà en place).
//  - Génération : catalogue fal.ai approuvé (lib/providers.ts), metered.
//  - Transcription/ASR : aucun modèle ASR n'est dans le catalogue fal
//    approuvé à ce jour. L'étape est donc déclarée indisponible tant qu'un
//    modèle ASR approuvé et tarifé n'y entre pas — jamais de prix inventé,
//    jamais de transcription promise sans adaptateur réel.
//  - Ingestion : quotas par plan et découpage reprenable de
//    lib/media-ingestion.mjs (fichiers de l'utilisateur ou liens autorisés,
//    aucun contournement DRM/plateforme).
import {checkMediaQuota, planTranscriptionChunks} from './media-ingestion.mjs';

export const MEDIA_PIPELINE_OPS = Object.freeze([
  'probe', 'frames', 'transcribe', 'subtitles', 'edit', 'generate',
]);

/**
 * Planifie un pipeline sans l'exécuter. `readiness` vient des sondes réelles
 * (renderReadiness/videoEditingReadiness, falAvailability, catalogue fal).
 * Chaque étape dit son adaptateur, si elle est disponible, et son coût en
 * crédits seulement quand un tarif vérifié existe (sinon null = à deviser
 * avant approbation, jamais estimé).
 */
/** @param {{plan:string,bytes:number,seconds:number,ops:string[],readiness?:Record<string,boolean>,falCatalog?:Array<{id:string,credits?:number,tasks?:string[]}>}} input */
export function planMediaPipeline({plan, bytes, seconds, ops, readiness = {}, falCatalog = []}) {
  const quota = checkMediaQuota(plan, {bytes, seconds});
  if (!quota.ok) return {ok: false, reason: quota.reason === 'size' ? 'media_too_large' : 'media_too_long', limit: quota.limit, steps: []};
  const requested = Array.isArray(ops) && ops.length ? [...new Set(ops)] : ['probe'];
  const unknown = requested.filter((op) => !MEDIA_PIPELINE_OPS.includes(op));
  if (unknown.length) return {ok: false, reason: 'media_op_unknown', unknown, steps: []};

  // Un modèle ASR n'existe que s'il est au catalogue approuvé ET tarifé.
  const asrModel = falCatalog.find((item) =>
    (item.tasks || []).includes('transcription') && Number.isSafeInteger(item.credits) && item.credits > 0) || null;

  const steps = requested.map((op) => {
    switch (op) {
      case 'probe':
        return {op, adapter: 'ingestion', available: true, credits: 0, note: 'Métadonnées et contrôle quota, sans génération.'};
      case 'frames':
        return {op, adapter: 'inspect_media', available: true, credits: null, note: 'Frames échantillonnées revues par le modèle ; coût selon usage réel.'};
      case 'transcribe': {
        const chunks = planTranscriptionChunks(seconds);
        return asrModel && readiness.fal
          ? {op, adapter: 'fal', model: asrModel.id, available: true, credits: asrModel.credits * chunks.length, chunks: chunks.length, note: 'Transcription par morceaux bornés et reprenables, metered au tarif catalogue.'}
          : {op, adapter: null, available: false, credits: null, chunks: chunks.length, reason: 'asr_not_configured', note: 'Aucun modèle de transcription approuvé et tarifé au catalogue : étape indisponible, pas de promesse.'};
      }
      case 'subtitles':
        return {op, adapter: 'ingestion', available: true, credits: 0, dependsOn: 'transcribe', note: 'SRT/VTT formatés depuis les segments transcrits (lib/media-ingestion.mjs).'};
      case 'edit':
        return readiness.videoEditing
          ? {op, adapter: 'media-render', available: true, credits: null, note: 'Montage ffmpeg du service de rendu existant ; devis tarif vérifié avant approbation.'}
          : {op, adapter: 'media-render', available: false, credits: null, reason: 'render_unavailable', note: 'Service de montage en attente de mise en service vérifiée.'};
      case 'generate':
        return readiness.fal
          ? {op, adapter: 'fal', available: true, credits: null, note: 'Génération au catalogue approuvé ; devis exact avant approbation.'}
          : {op, adapter: 'fal', available: false, credits: null, reason: 'fal_not_ready', note: 'Génération média en attente de configuration ou d’activation.'};
      default:
        return {op, adapter: null, available: false, credits: null, reason: 'media_op_unknown'};
    }
  });
  const blocked = steps.filter((step) => !step.available);
  return {
    ok: !blocked.length,
    reason: blocked.length ? 'media_step_unavailable' : null,
    limit: quota.limit,
    steps,
    // Total seulement si chaque étape payante est tarifée ; sinon null.
    totalCredits: steps.every((step) => step.credits !== null)
      ? steps.reduce((sum, step) => sum + step.credits, 0) : null,
    guardrails: 'Fichiers de l’utilisateur ou liens autorisés uniquement ; aucun contournement DRM ou de protection de plateforme ; quotas taille/durée par plan.',
  };
}
