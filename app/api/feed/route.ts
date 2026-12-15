import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {listFeed,generateFeed,mutateFeedUnit} from '@/lib/surfaces';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){try{return Response.json(await listFeed(await identity(request)),{headers});}catch(error){return failure(error);}}
export async function POST(request:Request){try{const who=await identity(request),body=await privateJSON(request,65536) as {action?:string};
 return Response.json(body?.action==='generate'?await generateFeed(who):await mutateFeedUnit(who,body),{headers});}catch(error){return failure(error);}}
