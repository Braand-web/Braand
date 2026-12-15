// One-time import of the Delio skill system into Braand's reviewed catalog.
// Normalises CRLF to LF, keeps Markdown knowledge (SKILL.md + references),
// namespaces ids that already exist in the main catalog with a `delio-`
// prefix, and writes skills/delio/catalog.json for build-skill-catalog.mjs.
// Scripts, binaries and data files stay out: they are inert reference material
// under the existing skill policy, never executable surface.
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

const project=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const sourceDir=process.argv[process.argv.indexOf('--source')+1];
if(!sourceDir)throw Error('Usage: node scripts/import-delio-skills.mjs --source <delio packet folder>');
const root=path.resolve(sourceDir);
const sources=[['skills-library','library'],['imported-skills','imported']];
// Every installed id counts (catalog.json, community, packs, adapted, user):
// the generated catalog is the committed snapshot of that set at import time.
const {SKILL_CATALOG}=await import(pathToFileURL(path.join(project,'lib','skills','catalog.generated.mjs')).href);
const taken=new Set(SKILL_CATALOG.map(entry=>entry.id));
const delioOutput=path.join(project,'skills','delio');

const categoryRules=[
 ['marketing',/\b(ad|ads|advert|marketing|seo|social|growth|sale|sales|offer|pricing|outreach|ecommerce|promo|testimonial|audience|campaign|brand|copy|email|newsletter|influencer|youtube|tiktok|instagram|facebook|reddit|customer|client|landing|cro|conversion|launch|niche|vsl|funnel)\b/],
 ['documents',/\b(pdf|docx|xlsx|pptx|invoice|document|docs|presentation|slide|report|changelog|memo|letter|contract|transcript|note)\b/],
 ['creative',/\b(animation|video|motion|svg|lottie|image|photo|design|3d|cgi|cartoon|anime|whiteboard|isometric|iso|music|song|audio|logo|color|colour|visual|render|film|movie|avatar|thumbnail|graphic|art|slide|brand-|book|faceless|explainer|audiogram|countdown|slideshow|kinetic|typography|glass|animation|fps|gsap|framer|three|shader|lower-third|intro|outro|storyboard|character|lookbook|infographic|diagram|chart)\b/],
];
const capabilityRules=[
 ['media_proposal',/\b(animation|video|motion|svg|lottie|image|photo|3d|cgi|cartoon|anime|whiteboard|isometric|music|song|audio|logo|visual|render|film|avatar|thumbnail|graphic|audiogram|slideshow|explainer|brand-kit|infographic|lower-third|intro|outro|lookbook|faceless|comic|real-estate|food|fashion|product-|countdown|kinetic|presentation-video|hyp|glass|iso)\b/],
 ['social_draft',/\b(social|tiktok|instagram|reels|shorts|facebook|linkedin|reddit|youtube-growth|youtube-thumbnail|post)\b/],
 ['campaign_plan',/\b(ad-creative|ads|advert|campaign|promo|sale-|offer|launch|ecommerce-ad|vsl|funnel|outreach)\b/],
 ['document_content_only',/\b(pdf|docx|xlsx|pptx|invoice|presentation|slide|document|comic-to-video|print)\b/],
 ['provided_data_analysis',/\b(data|analytics|price-watch|seo-audit|analysis|analytic)\b/],
 ['research',/\b(research|reverse-engineer|video-style-reverse|video-analysis)\b/],
 ['text_and_page_draft',/\b(landing|seo|copy|writing|page|website|ui|ux|frontend|impeccable|app)\b/],
];
const pick=(id,rules,fallback)=>rules.find(([,re])=>re.test(id))?.[0]??fallback;
const titleCase=id=>id.split('-').map(part=>part?part[0].toUpperCase()+part.slice(1):part).join(' ');

function parseFrontmatter(text){
 if(!text.startsWith('---\n'))throw Error('Missing frontmatter');
 const end=text.indexOf('\n---',4);
 if(end<0)throw Error('Unterminated frontmatter');
 const meta={};
 for(const line of text.slice(4,end).split('\n')){
  const match=line.match(/^([a-z-]+):\s*(.*)$/);
  if(match)meta[match[1]]=match[2].replace(/^"|"$/g,'');
 }
 return {meta,body:text.slice(end+5)};
}

async function collectMarkdown(folder,base=folder){
 const files=[];
 for(const item of await readdir(folder,{withFileTypes:true})){
  if(item.isSymbolicLink())throw Error('Symlink forbidden in Delio pack');
  const full=path.join(folder,item.name);
  if(item.isDirectory())files.push(...await collectMarkdown(full,base));
  else if(item.isFile()&&item.name.endsWith('.md'))files.push(path.relative(base,full).split(path.sep).join('/'));
 }
 return files;
}

const seen=new Set();
const entries=[];
for(const [folderName,area] of sources){
 const folderRoot=path.join(root,folderName);
 let names;
 try{names=await readdir(folderRoot,{withFileTypes:true});}catch{continue;}
 for(const dir of names){
  if(!dir.isDirectory())continue;
  const source=path.join(folderRoot,dir.name);
  const originalSkillMd=await readFile(path.join(source,'SKILL.md'),'utf8');
  const {meta}=parseFrontmatter(originalSkillMd.replace(/\r\n/g,'\n'));
  const name=meta.name||dir.name;
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))throw Error('Invalid Delio skill name: '+name);
  let id=taken.has(name)||seen.has(name)?'delio-'+name:name;
  if(id.length>64)throw Error('Identifier too long: '+id);
  seen.add(id);
  const description=(meta.description||'').slice(0,1200).trim();
  if(!description)throw Error('Missing description for '+name);
  const skillDir=path.join(delioOutput,area,id);
  await mkdir(skillDir,{recursive:true});
  const files=await collectMarkdown(source);
  const ordered={};
  for(const relative of files.sort((a,b)=>a.localeCompare(b,'en'))){
   const bytes=await readFile(path.join(source,relative));
   if(bytes.length>131072)throw Error('Delio skill file exceeds 128 KiB: '+name+'/'+relative);
   const content=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/\r\n/g,'\n');
   const target=relative==='SKILL.md'?'SKILL.md':'references/'+relative;
   if(target==='SKILL.md'){
    if(!content.startsWith('---\n'))throw Error('Missing frontmatter: '+name);
    ordered[target]=content.replace(new RegExp('^name: '+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$','m'),'name: '+id);
   }else ordered[target]=content;
  }
  if(!ordered['SKILL.md'])throw Error('Missing SKILL.md: '+name);
  if(!ordered['SKILL.md'].startsWith('---\nname: '+id+'\n'))throw Error('Frontmatter name must match id: '+id);
  for(const [relative,content] of Object.entries(ordered)){
   const target=path.join(skillDir,relative);
   await mkdir(path.dirname(target),{recursive:true});
   await writeFile(target,content);
  }
  entries.push({
   id,
   title:titleCase(id.replace(/^delio-/,'')).slice(0,160),
   description,
   category:pick(name,categoryRules,'operations'),
   capability:pick(name,capabilityRules,'workspace_context'),
   directory:'delio/'+area+'/'+id,
   license:'Delio-provided',
   version:/^\d+\.\d+\.\d+$/.test(meta.version||'')?meta.version:'1.0.0',
   files:Object.keys(ordered).length,
   bytes:Object.values(ordered).reduce((sum,text)=>sum+Buffer.byteLength(text),0),
  });
 }
}
if(entries.length!==202)throw Error('Expected 202 Delio skills, imported '+entries.length);
entries.sort((a,b)=>a.id.localeCompare(b,'en'));
const exported=entries.map(entry=>{const copy={...entry};delete copy.files;delete copy.bytes;return copy;});
await writeFile(path.join(delioOutput,'catalog.json'),JSON.stringify(exported,null,1)+'\n');
const summary=Object.entries(entries.reduce((acc,entry)=>{acc[entry.category]=(acc[entry.category]||0)+1;return acc;},{}));
console.log('Imported '+entries.length+' Delio skills ('+summary.map(([category,count])=>count+' '+category).join(', ')+'), total '+entries.reduce((sum,entry)=>sum+entry.bytes,0)+' bytes of Markdown.');
console.log('Namespaced with delio- prefix: '+entries.filter(entry=>entry.id.startsWith('delio-')).map(entry=>entry.id).join(', '));
