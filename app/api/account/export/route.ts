import {identity, failure} from '@/lib/server';
import {exportAccount} from '@/lib/account-data';
export async function GET(request: Request) {
  try {
    const who = await identity(request);
    const data = await exportAccount(who);
    return new Response(JSON.stringify(data, null, 2), {headers: {'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="braand-export-compte.json"', 'Cache-Control': 'private, no-store'}});
  } catch (error) { return failure(error); }
}
