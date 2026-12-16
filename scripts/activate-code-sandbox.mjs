// After the sandbox Worker is deployed: bind it to the production Worker and
// turn on GitHub projects with live previews. Shares two fresh random secrets
// (call token, preview signing key) between both Workers, records the preview
// address, keeps every other binding and never prints a secret.
const account=process.env.CLOUDFLARE_ACCOUNT_ID,token=process.env.CLOUDFLARE_API_TOKEN,main='aira-production',sandbox='braand-code-sandbox-production';
const callToken=process.env.CODE_SANDBOX_CALL_TOKEN,previewSecret=process.env.CODE_PREVIEW_SECRET;
if(!account||!token)throw Error('Cloudflare credentials missing');
if(!/^[a-f0-9]{64}$/.test(callToken||'')||!/^[a-f0-9]{64}$/.test(previewSecret||''))throw Error('Generated secrets missing; nothing changed');
const api=async(path,method='GET',body)=>{const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method,headers:{authorization:'Bearer '+token,...(body instanceof FormData||body===undefined?{}:{'content-type':'application/json'})},body:body instanceof FormData||body===undefined?body:JSON.stringify(body)});const data=await response.json();if(!response.ok||!data.success)throw Error('Cloudflare refused '+method+' '+path+': '+JSON.stringify((data.errors||[]).map(e=>e.code)));return data.result;};
const patch=async(script,update)=>{
 const settings=await api('/workers/scripts/'+script+'/settings'),names=settings.bindings.map(b=>b.name),managed=update.map(b=>b.name);
 const bindings=[...settings.bindings.filter(b=>!managed.includes(b.name)),...update];
 const textCount=bindings.filter(b=>['plain_text','secret_text'].includes(b.type)).length;
 const varLimit=Number(process.env.BRAAND_VAR_LIMIT)||64;
 if(textCount>varLimit)throw Error(script+': variable limit reached ('+textCount+' > '+varLimit+'); nothing changed');
 const form=new FormData();form.set('settings',JSON.stringify({bindings}));
 await api('/workers/scripts/'+script+'/settings','PATCH',form);
 const after=(await api('/workers/scripts/'+script+'/settings')).bindings.map(b=>b.name);
 const lost=names.filter(n=>!after.includes(n));if(lost.length)throw Error(script+': bindings lost: '+lost.join(', '));
 return textCount;
};
const subdomain=(await api('/workers/subdomain')).subdomain;
if(!/^[a-z0-9-]+$/.test(subdomain||''))throw Error('No workers.dev subdomain on this account; enable it in Workers & Pages first');
const origin='https://'+sandbox+'.'+subdomain+'.workers.dev';
// The workflow exports BRAAND_PRODUCTION_CODE_SANDBOX_INTERNET; the old
// name is kept as an alias. (Before this fix the mismatch silently kept
// container internet OFF: no pip/git egress despite the workflow intent.)
const internet=process.env.BRAAND_PRODUCTION_CODE_SANDBOX_INTERNET==='true'||process.env.BRAAND_ACTIVATE_SANDBOX_INTERNET==='true';
if(internet)console.log('WARNING: sandbox container internet explicitly enabled; egress allowlist is defence in depth, not a firewall.');
await patch(sandbox,[{type:'plain_text',name:'CODE_SANDBOX_ENABLED',text:'true'},{type:'plain_text',name:'CODE_SANDBOX_INTERNET',text:internet?'true':'false'},{type:'secret_text',name:'CODE_SANDBOX_CALL_TOKEN',text:callToken},{type:'secret_text',name:'CODE_PREVIEW_SECRET',text:previewSecret}]);
const proxySecret=process.env.CODE_AGENT_PROXY_SECRET;
if(proxySecret&&!/^[a-f0-9]{64}$/.test(proxySecret))throw Error('CODE_AGENT_PROXY_SECRET must be 64 hex characters; nothing changed');
const count=await patch(main,[{type:'service',name:'CODE_SANDBOX',service:sandbox},{type:'plain_text',name:'CODE_SANDBOX_ENABLED',text:'true'},{type:'secret_text',name:'CODE_SANDBOX_CALL_TOKEN',text:callToken},{type:'secret_text',name:'CODE_PREVIEW_SECRET',text:previewSecret},{type:'plain_text',name:'CODE_PREVIEW_ORIGIN',text:origin},{type:'plain_text',name:'CODE_SANDBOX_METERING',text:'required'},...(proxySecret?[{type:'secret_text',name:'CODE_AGENT_PROXY_SECRET',text:proxySecret}]:[])]);
const varLimit=Number(process.env.BRAAND_VAR_LIMIT)||64;
console.log('Code sandbox bound and enabled; previews on '+origin+' ('+count+'/'+varLimit+' variables on the main Worker). All other bindings preserved.');
