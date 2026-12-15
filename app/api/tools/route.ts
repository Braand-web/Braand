import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {workspaceCapabilities} from '@/lib/capabilities';
import {createTool,listTools} from '@/lib/tools-runtime';

// Catalogue honnête des 35 familles + outils de l'espace. La création exige
// TOOLS_REGISTRY_ENABLED (OFF par défaut) ; le catalogue reste lisible.
export async function GET(request:Request){try{
 const who=await identity(request);
 const caps=workspaceCapabilities(who);
 return Response.json({catalog:caps.tools,registry:caps.toolsRegistry,...await listTools(who)},{headers:{'Cache-Control':'private, no-store'}});
}catch(error){return failure(error);}}
export async function POST(request:Request){try{
 const who=await identity(request);
 return Response.json(await createTool(who,await privateJSON(request,262144)),{status:201});
}catch(error){return failure(error);}}
