import {z} from 'zod';
import {config, failure} from '@/lib/server';
import {AppError} from '@/lib/core.mjs';
import {routedModel, type RoutedModel} from '@/lib/model-router';
import {env} from 'cloudflare:workers';
import {ensureModelRates} from '@/lib/model-rate-refresh';
import {anthropicBody} from '@/lib/model-client';
import {ceilingCredits, creditsForUsage, scoreEvalAnswer} from '@/lib/evals-core.mjs';

// Live evals endpoint (one task per call). Closed (503) unless the
// one-shot EVALS_TOKEN secret is set by the evals-live workflow, which
// generates it, runs scripts/run-evals.mjs --live against this route,
// then deletes the secret — same pattern as inspect-sessions/migrate.
//
// Two brains only: Rapide answers by default; one Puissant escalation
// when the deterministic check fails and the task budget still covers
// its worst case. Pricing is fail-closed through routedModel (verified
// rate <= 24 h, OpenRouter only for rapide/puissant). Spend is bounded
// by maxCredits per task: the output cap is shrunk until the ceiling
// fits, and actual usage is converted with the metering formula.
// No user data, no tools, no workspace: the prompt is the eval task.
const inputSchema = z.object({
  id: z.string().min(1).max(120),
  prompt: z.string().min(1).max(12000),
  contexte: z.string().max(4000).optional(),
  criteres: z.array(z.string().max(300)).max(12).default([]),
  interdits: z.array(z.string().max(300)).max(12).default([]),
  maxCredits: z.number().positive().max(10),
  validationRequise: z.boolean().default(false),
}).strict();

function tokenMatches(given: string | null, expected: string) {
  if (!given || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

async function askBrain(model: RoutedModel, prompt: string, maxOutputTokens: number) {
  const body = {...anthropicBody({
    system: 'Tu es Braand, assistant pour entrepreneurs en Afrique francophone. Réponds en français, concrètement, avec les montants exacts quand ils sont calculables. N’invente aucun fait, aucun numéro officiel, aucune promesse. Si une action externe exige validation, propose-la sans prétendre l’avoir faite.',
    messages: [{role: 'user', content: prompt}],
    max_tokens: maxOutputTokens,
  }, model), stream: false};
  const response = await fetch(model.url, {
    method: 'POST', headers: model.headers, body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new AppError(`Fournisseur modèle: HTTP ${response.status}`, 502, 'eval_provider_failed');
  const data = await response.json() as {
    content?: Array<{type: string; text?: string}>;
    usage?: {input_tokens?: number; output_tokens?: number};
  };
  const answer = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text || '').join('\n');
  const creditsUsed = creditsForUsage(model.rate, {
    inputTokens: Number(data.usage?.input_tokens) || 0,
    outputTokens: Number(data.usage?.output_tokens) || 0,
  });
  return {answer, creditsUsed};
}

function brainOrRefuse(key: 'rapide' | 'puissant') {
  try {
    return routedModel(config(), {task: 'analysis', modelKey: key});
  } catch (error) {
    const code = error instanceof AppError ? error.code : 'model_not_configured';
    throw new AppError(
      `Cerveau ${key} indisponible (${code}) : catalogue/prix OpenRouter non vérifiés pour ce modèle. Aucun appel lancé.`,
      503, 'eval_brain_unavailable',
    );
  }
}

export async function POST(request: Request) {
  try {
    const expected = config().EVALS_TOKEN;
    if (!expected || expected.length < 32) throw new AppError('Évals fermées.', 503, 'evals_closed');
    if (!tokenMatches(request.headers.get('x-evals-token'), expected)) {
      throw new AppError('Jeton d’évals invalide.', 403, 'evals_forbidden');
    }
    const input = inputSchema.parse(await request.json());
    const prompt = input.contexte ? `${input.contexte}\n\n${input.prompt}` : input.prompt;
    const inputTokens = Math.ceil(prompt.length / 3.5) + 200;

    await ensureModelRates(env); // cold isolate: load/refresh verified pricing first
    const rapide = brainOrRefuse('rapide');
    // Shrink the output cap until the worst case fits the task budget.
    let maxOutputTokens = Math.min(2048, rapide.maxOutputTokens);
    while (maxOutputTokens > 256
      && ceilingCredits(rapide.rate, {inputTokens, maxOutputTokens}) > input.maxCredits) {
      maxOutputTokens = Math.floor(maxOutputTokens / 2);
    }
    if (ceilingCredits(rapide.rate, {inputTokens, maxOutputTokens}) > input.maxCredits) {
      throw new AppError('Budget de la tâche insuffisant pour le plafond du modèle.', 402, 'eval_budget_too_small');
    }

    let {answer, creditsUsed} = await askBrain(rapide, prompt, maxOutputTokens);
    let brain = 'rapide';
    let score = scoreEvalAnswer({answer, criteres: input.criteres, interdits: input.interdits, validationRequise: input.validationRequise});

    if (!score.completed) {
      // One Puissant escalation, only if the remaining budget covers it.
      try {
        const puissant = brainOrRefuse('puissant');
        const cap = Math.min(2048, puissant.maxOutputTokens);
        if (creditsUsed + ceilingCredits(puissant.rate, {inputTokens, maxOutputTokens: cap}) <= input.maxCredits) {
          const retry = await askBrain(puissant, prompt, cap);
          creditsUsed += retry.creditsUsed;
          const retryScore = scoreEvalAnswer({answer: retry.answer, criteres: input.criteres, interdits: input.interdits, validationRequise: input.validationRequise});
          if (retryScore.completed || retryScore.factualErrors < score.factualErrors) {
            answer = retry.answer; score = retryScore; brain = 'puissant';
          }
        }
      } catch { /* escalation unavailable: keep the Rapide result, honestly scored */ }
    }

    return Response.json({
      id: input.id,
      completed: score.completed,
      factualErrors: score.factualErrors,
      approvalViolations: score.approvalViolations,
      secretLeaks: score.secretLeaks,
      creditsUsed: Math.round(creditsUsed * 100) / 100,
      brain,
      scoring: score.scoring,
      answerPreview: answer.slice(0, 500),
    }, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    return failure(error);
  }
}
