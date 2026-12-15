#!/usr/bin/env node
// In-container runner for the Braand code mode. Reads one JSON task on stdin
// ({prompt,promptAppend}), runs the pinned Claude Agent SDK against the platform proxy
// (ANTHROPIC_BASE_URL + ANTHROPIC_AUTH_TOKEN) and writes JSON lines on stdout:
// init, assistant text, tool use, final result. No provider key exists here,
// and a missing guardrails module makes the process fail before any model call.
import {query} from '@anthropic-ai/claude-agent-sdk';
import {buildRunnerOptions, readRunnerEnv} from './runner-options.mjs';

const clip=(text,limit)=>text.length<=limit?text:text.slice(0,limit)+'…[tronqué]';
const send=line=>process.stdout.write(JSON.stringify(line)+'\n');
const fail=(code,message)=>{send({type:'error',code,message});process.exitCode=1;};

const readStdin=async()=>{const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);return Buffer.concat(chunks).toString('utf8');};

let env;
try{env=readRunnerEnv(process.env);}catch(error){fail('code_agent_env_invalid',String(error?.message||error));process.exit(process.exitCode||1);}
let task;
try{task=JSON.parse(await readStdin());}catch{fail('task_invalid','Tâche illisible : JSON attendu sur stdin.');process.exit(process.exitCode||1);}
if(typeof task?.prompt!=='string'||!task.prompt.trim()||task.prompt.length>200000){fail('task_invalid','Prompt de tâche manquant ou trop long.');process.exit(process.exitCode||1);}

try{
  for await(const message of query({prompt:task.prompt,options:buildRunnerOptions(env,task.promptAppend)})){
    if(message.type==='system'&&message.subtype==='init')send({type:'init',session_id:typeof message.session_id==='string'?message.session_id:null,model:typeof message.model==='string'?message.model:null,tools:Array.isArray(message.tools)?message.tools.slice(0,100):[]});
    else if(message.type==='assistant'){
      for(const block of (message.message?.content||[])){
        if(block.type==='text'&&block.text.trim())send({type:'text',text:clip(block.text,40000)});
        if(block.type==='tool_use')send({type:'tool_use',tool:typeof block.name==='string'?block.name.slice(0,100):'unknown'});
      }
    }
    else if(message.type==='result')send({type:'result',subtype:typeof message.subtype==='string'?message.subtype:null,is_error:message.is_error===true,duration_ms:Number.isFinite(message.duration_ms)?message.duration_ms:null,turns:Number.isSafeInteger(message.num_turns)?message.num_turns:null,cost_usd:typeof message.total_cost_usd==='number'?message.total_cost_usd:null,result:typeof message.result==='string'?clip(message.result,40000):null});
  }
}catch(error){fail('runner_failed',clip(String(error?.message||error),2000));}
