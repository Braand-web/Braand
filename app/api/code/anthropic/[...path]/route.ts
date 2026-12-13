import {handleCodeAgentProxy} from '@/lib/code-agent-proxy';
import {config} from '@/lib/server';
// Proxy Anthropic for the code mode: the in-container SDK reaches Anthropic
// only through here (/api/code/anthropic/v1/messages), with a short-lived
// session token as its whole authentication. No user identity, no browser
// session, and the real API key never leaves the server side.
export async function POST(request:Request){
  return handleCodeAgentProxy(request,config() as unknown as Record<string,string>);
}
