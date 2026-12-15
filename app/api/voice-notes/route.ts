import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {listVoiceNotes,createVoiceNote} from '@/lib/surfaces';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){try{return Response.json(await listVoiceNotes(await identity(request)),{headers});}catch(error){return failure(error);}}
export async function POST(request:Request){try{const who=await identity(request);return Response.json(await createVoiceNote(who,await privateJSON(request,262144)),{headers});}catch(error){return failure(error);}}
