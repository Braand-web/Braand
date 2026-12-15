import {identity,config,auditLog} from '@/lib/server';
import {consumeGithubOAuthState,githubOAuthReady,saveGithubConnection} from '@/lib/github';
import {githubScopesAcceptable} from '@/lib/github-core.mjs';
// GitHub sends the user back here: consume the single-use state (bound to
// user + workspace + browser cookie) before any token exchange, exchange
// the code server-side, store the token sealed, return to Settings.
export async function GET(request:Request){
 const url=new URL(request.url);
 const secure=url.protocol==='https:'?'; Secure':'';
 const back=(status:string)=>new Response(null,{status:302,headers:{Location:url.origin+'/?settings=connections&github='+status,'Cache-Control':'no-store','Set-Cookie':`braand_github_oauth=; Path=/api/github; Max-Age=0; HttpOnly; SameSite=Lax${secure}`}});
 try{
  const {tenant,user}=await identity(request,'write');
  if(!githubOAuthReady())return back('unavailable');
  if(url.searchParams.get('error'))return back('cancelled');
  const code=url.searchParams.get('code')||'',rawState=url.searchParams.get('state')||'';
  const browserNonce=request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('braand_github_oauth='))?.slice('braand_github_oauth='.length)||null;
  // Consumed even if the exchange later fails: a state is never replayable.
  if(!/^[\w-]{4,80}$/.test(code)||!await consumeGithubOAuthState(rawState,tenant,user.userId,browserNonce))return back('invalid');
  const c=config() as Record<string,unknown>;
  const exchange=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','User-Agent':'Braand'},body:JSON.stringify({client_id:c.GITHUB_CLIENT_ID,client_secret:c.GITHUB_CLIENT_SECRET,code,redirect_uri:url.origin+'/api/github/callback'}),signal:AbortSignal.timeout(12000)});
  const token=await exchange.json().catch(()=>({})) as {access_token?:string;scope?:string};
  if(!exchange.ok||typeof token.access_token!=='string')return back('failed');
  // Refuse to store a token granted broader scopes than Braand requested.
  if(!githubScopesAcceptable(String(token.scope||'')))return back('failed');
  const me=await fetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+token.access_token,Accept:'application/vnd.github+json','User-Agent':'Braand'},signal:AbortSignal.timeout(12000)});
  const profile=await me.json().catch(()=>({})) as {login?:string};
  if(!me.ok||typeof profile.login!=='string')return back('failed');
  await saveGithubConnection(user.userId,profile.login,token.access_token,String(token.scope||''));
  await auditLog(tenant,user.userId,'github.connected',user.userId,{login:profile.login});
  return back('connected');
 }catch{return back('failed');}
}
