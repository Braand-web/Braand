import {fileIdentity,failure,db} from "@/lib/server";
import {AppError} from "@/lib/core.mjs";
import {rankFileSearch} from "@/lib/file-search.mjs";

// Full-text search in the user's own files (title + extracted text), strictly
// scoped to their workspace. Accent-insensitive ranking in lib/file-search.mjs.
export async function GET(request:Request){try{
 const {tenant}=await fileIdentity(request);
 const params=new URL(request.url).searchParams;
 const query=(params.get("q")||"").trim().slice(0,120);
 if(query.length<2)throw new AppError("Recherche trop courte (2 caractères minimum).",400,"search_too_short");
 const limit=Math.max(1,Math.min(50,Number(params.get("limit"))||20));
 const like="%"+query.replace(/[%_\\]/gu,"\\$&")+"%";
 const rows=await db().prepare(
  `SELECT r.id,r.title,r.updated_at AS updatedAt,json_extract(r.data,'$.text') AS text,f.detected_mime AS mime,f.size_bytes AS size
   FROM resources r JOIN files f ON f.id=r.id AND f.workspace_id=r.workspace_id
   WHERE r.workspace_id=? AND r.kind='file' AND r.status='ready' AND f.status='ready'
     AND (r.title LIKE ? ESCAPE '\\' OR json_extract(r.data,'$.text') LIKE ? ESCAPE '\\')
   ORDER BY r.updated_at DESC LIMIT 200`).bind(tenant,like,like)
  .all<{id:string;title:string;updatedAt:number;text:string|null;mime:string;size:number}>();
 const byId=new Map(rows.results.map(row=>[row.id,row]));
 const results=rankFileSearch(rows.results.map(row=>({...row,text:row.text||""})),query,limit)
  .map(result=>({...result,mime:byId.get(result.id)?.mime||null,size:Number(byId.get(result.id)?.size||0)}));
 return Response.json({query,results},{headers:{"Cache-Control":"private, no-store"}});
}catch(error){return failure(error);}}
