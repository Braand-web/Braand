import {privateJSON} from '@/lib/private-json';
import {z} from 'zod';
import {identity, failure} from '@/lib/server';
import {decideCodeAccess} from '@/lib/code-agent-approvals';
// The user's decision on one code-mode network access request, decided in the
// conversation that raised it.
export async function POST(request:Request,context:{params:Promise<{id:string}>}){try{
  const who=await identity(request,'approve'),{id}=await context.params;
  const {decision,version}=z.object({decision:z.enum(['approve','reject']),version:z.number().int().positive()}).strict().parse(await privateJSON(request,65536));
  const resource=await decideCodeAccess(who,id,{decision,version});
  return Response.json({id:resource.id,status:resource.status,version:resource.version});
}catch(error){return failure(error);}}
