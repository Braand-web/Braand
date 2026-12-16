import {z} from 'zod';
import {failure, identity} from '@/lib/server';
import {AppError} from '@/lib/core.mjs';
import {privateJSON} from '@/lib/private-json';
import {enforceRateLimit} from '@/lib/rate-limit';
import {
  checkPendingConnection, claimResume, regeneratePendingConnection, startGithubDeviceFlow,
} from '@/lib/guided-connection';

// Connexion guidée avec reprise automatique.
// POST {action:'start_github', conversationId?, reason?, resumePrompt?}
//      -> {pendingId, userCode, verificationUrl, expiresAt, intervalSeconds}
// POST {action:'regenerate', pendingId}
//      -> nouveau lien/code sur la même tâche en attente (jamais perdue)
// GET ?pendingId= -> vérifie (polling borné côté serveur) et, si connecté,
//      réclame la reprise : {status:'connected', claimed:true, resumePrompt}
//      délivré une seule fois. Aucun token ne transite par cette route.
const noStore = {'Cache-Control': 'private, no-store'};

function json(body: unknown, status = 200) {
  return Response.json(body, {status, headers: noStore});
}
function fail(error: unknown) {
  const response = failure(error);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

const postSchema = z.object({
  action: z.enum(['start_github', 'regenerate']),
  pendingId: z.string().uuid().optional(),
  reason: z.string().trim().max(240).optional(),
  resumePrompt: z.string().trim().max(4000).optional(),
  conversationId: z.string().trim().min(1).max(200).optional(),
}).strict();

export async function POST(request: Request) {
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      throw new AppError('Origine non autorisée.', 403);
    }
    const who = await identity(request, 'write');
    await enforceRateLimit('connector_write', request, who.user.userId);
    const body = postSchema.parse(await privateJSON(request, 20000));
    if (body.action === 'start_github') {
      return json(await startGithubDeviceFlow(
        who, body.conversationId || 'guided-connection', body.reason || '',
        {resumePrompt: body.resumePrompt}));
    }
    if (!body.pendingId) throw new AppError('pendingId requis pour régénérer.', 400, 'guided_pending_required');
    return json(await regeneratePendingConnection(who, body.pendingId));
  } catch (error) { return fail(error); }
}

export async function GET(request: Request) {
  try {
    const who = await identity(request);
    await enforceRateLimit('guided_connection_poll', request, who.user.userId);
    const pendingId = z.string().uuid().parse(new URL(request.url).searchParams.get('pendingId') || '');
    const checked = await checkPendingConnection(who, pendingId);
    if (checked.status !== 'connected') return json(checked);
    // Connecté : réclamer la reprise atomiquement. Le resumePrompt n'est
    // délivré qu'au premier appelant ; les suivants voient status 'resumed'
    // sans prompt, donc aucune double reprise.
    const claim = await claimResume(who, pendingId);
    if (!claim.claimed) return json({...checked, status: claim.status, claimed: false});
    return json({...checked, status: 'connected', claimed: true, resumePrompt: claim.resumePrompt});
  } catch (error) { return fail(error); }
}
