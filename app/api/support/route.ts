import {identity, failure} from '@/lib/server';
import {privateJSON} from '@/lib/private-json';
import * as support from '@/lib/support';
const noStore = {headers: {'Cache-Control': 'private, no-store'}};
export async function GET(request: Request) { try { const who = await identity(request); return Response.json({...await support.listTickets(who), policy: support.supportPolicy()}, noStore); } catch (error) { return failure(error); } }
export async function POST(request: Request) { try { const who = await identity(request); return Response.json(await support.createTicket(who, await privateJSON(request, 16384)), {status: 201, ...noStore}); } catch (error) { return failure(error); } }
