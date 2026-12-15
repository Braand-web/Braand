import { failure } from '@/lib/server';
import { requireOperationsScheduler } from '@/lib/operations';
import { runWorkTick, flushWorkOutbox } from '@/lib/work';
import { runSocialTick } from '@/lib/social';
import { cleanupDrafts } from '@/lib/drafts';
import { runMediaTick } from '@/lib/media-jobs';
import { runRenderTick } from '@/lib/media-render';
import { runRoutineTick } from '@/lib/routines';
import { runMemoryNightTick } from '@/lib/memory-night';
// Each subsystem is isolated: one failing tick must never block the others
// (a media failure used to stop work and social for the whole minute).
async function isolated<T>(name: string, run: () => Promise<T>) {
  try { return {name, ok: true as const, result: await run()}; }
  catch (error) { console.error('platform-tick', name, error instanceof Error ? error.name : 'unknown'); return {name, ok: false as const, result: null}; }
}
export async function POST(request: Request) { try {
    await requireOperationsScheduler(request);
    const [cleanup, routines, outbox, media, render, work, social, memoryNight] = await Promise.all([
      isolated('cleanup', cleanupDrafts),
      isolated('routines', runRoutineTick),
      isolated('outbox', flushWorkOutbox),
      isolated('media', runMediaTick),
      isolated('render', runRenderTick),
      isolated('work', runWorkTick),
      isolated('social', runSocialTick),
      isolated('memoryNight', () => runMemoryNightTick()),
    ]);
    const parts = [cleanup, routines, outbox, media, render, work, social, memoryNight];
    return Response.json({media: media.result, render: render.result, work: work.result, social: social.result, routines: routines.result, memoryNight: memoryNight.result, failures: parts.filter(p => !p.ok).map(p => p.name)}, {headers: {'Cache-Control': 'no-store'}});
}
catch (error) {
    return failure(error);
} }
