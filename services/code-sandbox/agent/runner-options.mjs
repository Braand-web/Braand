// Pure builder for one code-mode run inside the container. The runner imports
// it, and tests run it without the SDK. It reads exactly the environment the
// platform passes in (codeAgentRunnerEnv) — never a secret: the provider key
// stays server-side behind the proxy. The guardrails are the shared module,
// imported here at the repository-relative path (the image reproduces the same
// layout under /opt/braand).
import {CODE_AGENT_SAFE_TOOLS, preToolUseDecision} from '../../../lib/code-agent-guardrails.mjs';
import {resolveAskDecision} from './approvals.mjs';

const MODEL_NAME=/^claude-(opus-5-5|sonnet-5-5|fable-5-2)$/;
const id=value=>typeof value==='string'&&value.trim()?value.trim().slice(0,160):null;

/** @returns {{model:string,promptAppend:string,maxTurns:number,workId:string,agentName:string,saasName:string}} */
export function readRunnerEnv(env){
  const model=id(env.ANTHROPIC_MODEL);
  if(!model||!MODEL_NAME.test(model))throw new Error('code_agent_model_invalid');
  const workId=id(env.CODE_AGENT_WORK_ID);
  if(!workId)throw new Error('code_agent_work_invalid');
  if(!env.ANTHROPIC_BASE_URL||!/^https:\/\//.test(env.ANTHROPIC_BASE_URL))throw new Error('code_agent_proxy_missing');
  const maxTurnsRaw=Number(env.CODE_AGENT_MAX_TURNS);
  const maxTurns=Number.isSafeInteger(maxTurnsRaw)&&maxTurnsRaw>=1&&maxTurnsRaw<=500?maxTurnsRaw:200;
  const approvalWaitRaw=Number(env.CODE_AGENT_APPROVAL_WAIT_MS);
  return {
    model,
    promptAppend:'',
    maxTurns,
    workId,
    agentName:id(env.CODE_AGENT_NAME)||'Agent',
    saasName:id(env.CODE_AGENT_SAAS_NAME)||'Braand',
    approvalWaitMs:Number.isSafeInteger(approvalWaitRaw)&&approvalWaitRaw>0?approvalWaitRaw:null,
    proxyBaseUrl:env.ANTHROPIC_BASE_URL,
    sessionToken:typeof env.ANTHROPIC_AUTH_TOKEN==='string'?env.ANTHROPIC_AUTH_TOKEN:'',
  };
}

/** @param {ReturnType<typeof readRunnerEnv>} e */
// Claude Agent SDK options for the run: preset claude_code with the boss's 3B
// prompt appended, no setting sources (a user repo adds no hooks or
// permissions). The shared guardrails decide every call: read-only tools are
// pre-allowed, Bash runs after the forbidden-command check, Write/Edit are
// allowed, dangerous commands are denied, and network tools wait for the
// human approval interface before they can pass.
export function buildRunnerOptions(e,promptAppend=''){
  return {
    model:e.model,
    systemPrompt:{type:'preset',preset:'claude_code',append:typeof promptAppend==='string'?promptAppend.slice(0,50000):''},
    settingSources:[],
    cwd:'/workspace',
    allowedTools:[...CODE_AGENT_SAFE_TOOLS],
    maxTurns:e.maxTurns,
    permissionMode:'default',
    canUseTool:async(name,input)=>{
      const decision=preToolUseDecision(name,input);
      if(decision.decision==='allow')return {behavior:'allow',updatedInput:input};
      if(decision.decision==='deny')return {behavior:'deny',message:decision.reason};
      // Network tools wait for the user's decision through the platform proxy
      // instead of failing: the approval card lands in the conversation.
      try{return await resolveAskDecision({ANTHROPIC_BASE_URL:e.proxyBaseUrl,ANTHROPIC_AUTH_TOKEN:e.sessionToken},name,input,{waitMs:e.approvalWaitMs??undefined});}
      catch{return {behavior:'deny',message:'La validation humaine de cet accès réseau n’a pas pu être vérifiée. Expliquez pourquoi cet accès est nécessaire, puis demandez à l’utilisateur de relancer la tâche.'};}
    },
  };
}
