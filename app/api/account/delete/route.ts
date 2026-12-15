import {identity, failure} from '@/lib/server';
import {privateJSON} from '@/lib/private-json';
import {deleteAccount, deletionBlockers} from '@/lib/account-data';
const noStore = {headers: {'Cache-Control': 'private, no-store'}};
export async function GET(request: Request) { try { const who = await identity(request); return Response.json(await deletionBlockers(who), noStore); } catch (error) { return failure(error); } }
export async function POST(request: Request) { try { const who = await identity(request); return Response.json(await deleteAccount(who, await privateJSON(request, 4096)), noStore); } catch (error) { return failure(error); } }
