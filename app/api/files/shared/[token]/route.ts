import {env} from "cloudflare:workers";
import {db,config,failure} from "@/lib/server";
import {AppError} from "@/lib/core.mjs";
import {contentSecurityHeaders} from "@/lib/file-policy.mjs";
import {hashShareToken,isShareActive} from "@/lib/share-links.mjs";
import type {FileRecord} from "@/lib/contracts";

// Public download behind an expiring, revocable share link. Flag OFF by
// default (FILE_SHARE_LINKS_ENABLED): creation and download both stay closed
// until the owner enables it. Attachment only, never inline active content.
type Context={params:Promise<{token:string}>};
export async function GET(_request:Request,context:Context){try{
 if(config().FILE_SHARE_LINKS_ENABLED!=="true")throw new AppError("Lien introuvable.",404,"share_not_found");
 const {token}=await context.params;
 const hash=await hashShareToken(token);
 if(!hash)throw new AppError("Lien introuvable.",404,"share_not_found");
 const link=await db().prepare("SELECT * FROM file_share_links WHERE token_hash=?").bind(hash)
  .first<{id:string;workspace_id:string;file_id:string;expires_at:number;revoked_at:number|null}>();
 if(!link||!isShareActive(link))throw new AppError("Ce lien de partage a expiré ou a été révoqué.",410,"share_expired");
 const file=await db().prepare("SELECT * FROM files WHERE id=? AND workspace_id=? AND status='ready'")
  .bind(link.file_id,link.workspace_id).first<FileRecord>();
 if(!file?.storage_key)throw new AppError("Lien introuvable.",404,"share_not_found");
 const object=await env.BUCKET?.get(file.storage_key);
 if(!object)throw new AppError("Lien introuvable.",404,"share_not_found");
 await db().prepare("UPDATE file_share_links SET download_count=download_count+1 WHERE id=?").bind(link.id).run();
 const headers:Record<string,string>={...contentSecurityHeaders(file.detected_mime,"attachment",file.display_name)};
 headers["Content-Length"]=String(object.size);
 headers["Cache-Control"]="private, no-store";
 return new Response(object.body,{headers});
}catch(error){return failure(error);}}
