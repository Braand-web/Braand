import {identity, failure} from '@/lib/server';
import {privateJSON} from '@/lib/private-json';
import * as support from '@/lib/support';
const noStore = {headers: {'Cache-Control': 'private, no-store'}};
export async function GET(request: Request, {params}: {params: Promise<{id: string}>}) { try { const who = await identity(request); return Response.json(await support.getTicket(who, (await params).id), noStore); } catch (error) { return failure(error); } }
export async function POST(request: Request, {params}: {params: Promise<{id: string}>}) { try { const who = await identity(request); return Response.json(await support.replyTicket(who, (await params).id, await privateJSON(request, 16384)), noStore); } catch (error) { return failure(error); } }
export async function PATCH(request: Request, {params}: {params: Promise<{id: string}>}) { try { const who = await identity(request); const body = await privateJSON(request, 4096) as {action?: string}; if (body?.action !== 'close') return Response.json({error: 'Action inconnue.', code: 'support_invalid'}, {status: 400, ...noStore}); return Response.json(await support.closeTicket(who, (await params).id), noStore); } catch (error) { return failure(error); } }
