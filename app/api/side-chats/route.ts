import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {listSideChats,mutateSideChat} from '@/lib/surfaces';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){try{return Response.json(await listSideChats(await identity(request)),{headers});}catch(error){return failure(error);}}
export async function POST(request:Request){try{const who=await identity(request);return Response.json(await mutateSideChat(who,await privateJSON(request,65536)),{headers});}catch(error){return failure(error);}}
