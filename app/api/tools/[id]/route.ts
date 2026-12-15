import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {AppError} from '@/lib/core.mjs';
import {toolJournal,testTool,approveTool,disableTool,revokeTool} from '@/lib/tools-runtime';
import {z} from 'zod';

// Boucle gouvernée : test sandbox -> approbation -> activation ; désactivation
// et révocation immédiates. L'approbation vient du clic de l'utilisateur.
export async function GET(request:Request,context:{params:Promise<{id:string}>}){try{
 const who=await identity(request),{id}=await context.params;
 return Response.json(await toolJournal(who,id),{headers:{'Cache-Control':'private, no-store'}});
}catch(error){return failure(error);}}
export async function POST(request:Request,context:{params:Promise<{id:string}>}){try{
 const who=await identity(request),{id}=await context.params;
 const body=z.object({action:z.enum(['test','approve','disable','revoke'])}).passthrough().parse(await privateJSON(request,65536));
 if(body.action==='test')return Response.json(await testTool(who,id));
 if(body.action==='approve')return Response.json(await approveTool(who,id,body));
 if(body.action==='disable')return Response.json(await disableTool(who,id));
 if(body.action==='revoke')return Response.json(await revokeTool(who,id));
 throw new AppError('Action inconnue.',400);
}catch(error){return failure(error);}}
