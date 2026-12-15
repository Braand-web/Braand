import {identity,failure,auditLog} from '@/lib/server';
import {githubConnection,githubPlan,removeGithubConnection} from '@/lib/github';
import {githubScopesAreBroad} from '@/lib/github-core.mjs';
// The signed-in user's GitHub connection: whether it is available, who is
// connected, and honestly whether the granted scopes are the broad legacy
// ones. Never the token.
export async function GET(request:Request){try{const {user}=await identity(request);const row=await githubConnection(user.userId).catch(()=>null);const plan=githubPlan();return Response.json({available:plan.canConnect,connected:!!row,login:row?.login??null,scopes:row?.scopes??null,scopesBroad:row?githubScopesAreBroad(row.scopes):plan.broad,mode:plan.mode,since:row?.created_at??null},{headers:{'Cache-Control':'private, no-store'}});}catch(error){return failure(error);}}
export async function DELETE(request:Request){try{const {tenant,user}=await identity(request,'write');await removeGithubConnection(user.userId);await auditLog(tenant,user.userId,'github.disconnected',user.userId,{});return Response.json({connected:false},{headers:{'Cache-Control':'private, no-store'}});}catch(error){return failure(error);}}
