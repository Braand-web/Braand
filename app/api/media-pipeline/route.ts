import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {planMediaJob} from '@/lib/media-pipeline-runtime';

// Planification honnête du pipeline médias (quotas, adaptateurs réels,
// étapes indisponibles dites). Aucune exécution depuis cette route.
export async function POST(request:Request){try{
 const who=await identity(request);
 return Response.json(await planMediaJob(who,await privateJSON(request,65536)));
}catch(error){return failure(error);}}
