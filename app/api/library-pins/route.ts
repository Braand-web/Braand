import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {listLibraryPins,setLibraryPin,syncLibraryPins} from '@/lib/surfaces';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){try{return Response.json(await listLibraryPins(await identity(request)),{headers});}catch(error){return failure(error);}}
export async function POST(request:Request){try{const who=await identity(request),body=await privateJSON(request,65536) as {resourceIds?:unknown};
 return Response.json(Array.isArray(body?.resourceIds)?await syncLibraryPins(who,body):await setLibraryPin(who,body),{headers});}catch(error){return failure(error);}}
