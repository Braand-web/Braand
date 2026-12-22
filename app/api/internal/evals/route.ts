import {z} from 'zod';
import {config, failure} from '@/lib/server';
import {AppError} from '@/lib/core.mjs';
import {routedModel, type RoutedModel} from '@/lib/model-router';
import {env} from 'cloudflare:workers';
import {ensureModelRates} from '@/lib/model-rate-refresh';
import {anthropicBody} from '@/lib/model-client';
import {creditsForUsage, evalSignalFamily, fitOutputCap, scoreEvalAnswer} from '@/lib/evals-core.mjs';
import {numericPrudencePolicy} from '@/lib/agent-system.mjs';

// Live evals endpoint (one task per call). Closed (503) unless the
// one-shot EVALS_TOKEN secret is set by the evals-live workflow, which
// generates it, runs scripts/run-evals.mjs --live against this route,
// then deletes the secret — same pattern as inspect-sessions/migrate.
//
// Two brains only: Rapide answers by default; money/data/admin-prudence
// signals (the families that failed the 22/12 live evals) start on
// Puissant when the task budget carries a usable output cap, and any
// failed check gets one Puissant escalation whose cap is shrunk to the
// remaining budget instead of being priced out by a fixed ceiling. Pricing is fail-closed through routedModel (verified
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
    system: 'Tu es Braand, assistant pour entrepreneurs en Afrique francophone. Réponds en français, concrètement et complètement, sans préambule. N’invente aucun fait, aucun numéro officiel, aucune promesse. Si une action externe exige validation, propose-la sans prétendre l’avoir faite.\n\n' + numericPrudencePolicy,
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
    // System prompt (base + v9 targeted section) counts toward input.
    const inputTokens = Math.ceil((prompt.length + numericPrudencePolicy.length + 320) / 3.5) + 200;

    await ensureModelRates(env); // cold isolate: load/refresh verified pricing first
    const rapide = brainOrRefuse('rapide');
    // Rapide reasons before writing: a 2048 cap was eaten by reasoning on
    // the 22/12 run (answers truncated, 0.19 credit pattern). 4096 lets
    // the visible answer finish; the ceiling still fits task budgets.
    const rapideCap = fitOutputCap(rapide.rate, {
      inputTokens, budgetCredits: input.maxCredits,
      cap: Math.min(4096, rapide.maxOutputTokens),
    });
    if (!rapideCap) {
      throw new AppError('Budget de la tâche insuffisant pour le plafond du modèle.', 402, 'eval_budget_too_small');
    }

    // Early escalation: signal families start on Puissant when the budget
    // carries at least a 512-token answer; otherwise Rapide first.
    const signalFamily = evalSignalFamily(prompt);
    let answer = '', creditsUsed = 0, brain = 'rapide';
    let score = scoreEvalAnswer({answer, criteres: input.criteres, interdits: input.interdits, validationRequise: input.validationRequise});
    let startedPuissant = false;
    if (signalFamily) {
      try {
        const puissant = brainOrRefuse('puissant');
        const cap = fitOutputCap(puissant.rate, {
          inputTokens, budgetCredits: input.maxCredits,
          cap: Math.min(1024, puissant.maxOutputTokens),
        });
        if (cap >= 512) {
          const first = await askBrain(puissant, prompt, cap);
          answer = first.answer; creditsUsed = first.creditsUsed; brain = 'puissant';
          startedPuissant = true;
          score = scoreEvalAnswer({answer, criteres: input.criteres, interdits: input.interdits, validationRequise: input.validationRequise});
        }
      } catch { /* Puissant unavailable: fall through to Rapide, honestly scored */ }
    }
    if (!startedPuissant) {
      const first = await askBrain(rapide, prompt, rapideCap);
      answer = first.answer; creditsUsed = first.creditsUsed; brain = 'rapide';
      score = scoreEvalAnswer({answer, criteres: input.criteres, interdits: input.interdits, validationRequise: input.validationRequise});
    }

    if (!score.completed && brain !== 'puissant') {
      // One Puissant escalation, cap shrunk to the remaining budget.
      try {
        const puissant = brainOrRefuse('puissant');
        const cap = fitOutputCap(puissant.rate, {
          inputTokens, budgetCredits: input.maxCredits - creditsUsed,
          cap: Math.min(1024, puissant.maxOutputTokens),
        });
        if (cap >= 256) {
          const retry = await askBrain(puissant, prompt, cap);
          creditsUsed += retry.creditsUsed;
          const retryScore = scoreEvalAnswer({answer: retry.answer, criteres: input.criteres, interdits: input.interdits, validationRequise: input.validationRequise});
          if (retryScore.completed || retryScore.factualErrors < score.factualErrors) {
            answer = retry.answer; score = retryScore; brain = 'puissant';
          }
        }
      } catch { /* escalation unavailable: keep the Rapide result, honestly scored */ }
    }

    if (!score.completed) {
      // One completeness repair (generic, no criteria leaked): the model
      // re-answers with every sub-question and key figure up front.
      try {
        const cap = fitOutputCap(rapide.rate, {
          inputTokens: inputTokens + Math.ceil(answer.length / 3.5),
          budgetCredits: input.maxCredits - creditsUsed,
          cap: Math.min(4096, rapide.maxOutputTokens),
        });
        if (cap >= 512) {
          const repairPrompt = `${prompt}\n\nPremière réponse incomplète :\n${answer.slice(0, 3000)}\n\nReprends entièrement : réponds à chaque sous-question, commence par les chiffres clés en liste courte, montre chaque calcul en étapes et répète les montants intermédiaires et finaux avec leur unité.`;
          const retry = await askBrain(rapide, repairPrompt, cap);
          creditsUsed += retry.creditsUsed;
          const retryScore = scoreEvalAnswer({answer: retry.answer, criteres: input.criteres, interdits: input.interdits, validationRequise: input.validationRequise});
          if (retryScore.completed || retryScore.factualErrors < score.factualErrors) {
            answer = retry.answer; score = retryScore;
          }
        }
      } catch { /* repair unavailable: keep the current result, honestly scored */ }
    }

    return Response.json({
      id: input.id,
      completed: score.completed,
      factualErrors: score.factualErrors,
      approvalViolations: score.approvalViolations,
      secretLeaks: score.secretLeaks,
      creditsUsed: Math.round(creditsUsed * 100) / 100,
      brain,
      signalFamily,
      scoring: score.scoring,
      answerPreview: answer.slice(0, 500),
    }, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    return failure(error);
  }
}
