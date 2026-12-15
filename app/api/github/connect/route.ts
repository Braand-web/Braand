import {identity,failure,config} from '@/lib/server';
import {createGithubOAuthState,githubPlan} from '@/lib/github';
// Starts the user's GitHub connection. B-28: the state is single-use, stored
// hashed in the database and bound to this user, workspace and browser
// (HttpOnly nonce cookie). Legacy OAuth scopes stay broad until the
// fine-grained GitHub App is registered; the plan fails closed if the
// fine-grained flag is on without that registration.
export async function GET(request:Request){try{
 const {tenant,user}=await identity(request,'write'),origin=new URL(request.url).origin;
 const plan=githubPlan();
 if(!plan.canConnect)return Response.redirect(origin+'/?settings=connections&github=unavailable',302);
 const {state,browserNonce}=await createGithubOAuthState(tenant,user.userId);
 const url=new URL('https://github.com/login/oauth/authorize');
 url.searchParams.set('client_id',String((config() as Record<string,unknown>).GITHUB_CLIENT_ID));url.searchParams.set('scope',plan.scopes||'');
 url.searchParams.set('redirect_uri',origin+'/api/github/callback');url.searchParams.set('state',state);url.searchParams.set('allow_signup','true');
 const secure=new URL(request.url).protocol==='https:'?'; Secure':'';
 return new Response(null,{status:302,headers:{Location:url.href,'Cache-Control':'no-store','Set-Cookie':`braand_github_oauth=${browserNonce}; Path=/api/github; Max-Age=600; HttpOnly; SameSite=Lax${secure}`}});
}catch(error){return failure(error);}}
