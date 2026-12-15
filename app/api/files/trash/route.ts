import {fileIdentity,failure,db} from "@/lib/server";
import {FILE_POLICY} from "@/lib/file-policy.mjs";

// Recoverable trash: soft-deleted files stay listed (and restorable via
// POST /api/files/{id}/restore) until the retention window expires.
export async function GET(request:Request){try{
 const {tenant}=await fileIdentity(request);
 const since=Date.now()-FILE_POLICY.softDeleteRetentionMs;
 const rows=await db().prepare(
  `SELECT id,display_name AS name,detected_mime AS mime,size_bytes AS size,deleted_at AS deletedAt
   FROM files WHERE workspace_id=? AND status='deleted' AND deleted_at>=?
   ORDER BY deleted_at DESC LIMIT 100`).bind(tenant,since)
  .all<{id:string;name:string;mime:string;size:number;deletedAt:number}>();
 return Response.json({
  retentionDays:Math.round(FILE_POLICY.softDeleteRetentionMs/86400000),
  files:rows.results.map(row=>({...row,size:Number(row.size||0),
   purgeAfter:Number(row.deletedAt)+FILE_POLICY.softDeleteRetentionMs})),
 },{headers:{"Cache-Control":"private, no-store"}});
}catch(error){return failure(error);}}
