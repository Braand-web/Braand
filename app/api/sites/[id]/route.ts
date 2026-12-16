import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {AppError} from '@/lib/core.mjs';
import {listSiteDomains,claimSiteDomain,verifySiteDomain,removeSiteDomain} from '@/lib/site-domains';
import {listSiteFiles,sitePreviewUrl,siteLeads,prepareSitePublication,approveSitePublication,suspendSitePublication,siteAnalytics,sitePublicationHistory,rollbackSitePublication,prepareSiteOrder,listSiteOrders} from '@/lib/sites';
import {z} from 'zod';

// Publication is only ever triggered here, by the signed-in user's click.
export async function GET(request:Request,context:{params:Promise<{id:string}>}){try{
 const who=await identity(request),{id}=await context.params,url=new URL(request.url);
 if(url.searchParams.has('preview'))return Response.json(await sitePreviewUrl(who,id));
 if(url.searchParams.has('leads'))return Response.json({leads:await siteLeads(who,id)});
 if(url.searchParams.has('traffic'))return Response.json(await siteAnalytics(who,id,Number(url.searchParams.get('days')||30)));
 if(url.searchParams.has('history'))return Response.json({history:await sitePublicationHistory(who,id)});
 if(url.searchParams.has('orders'))return Response.json(await listSiteOrders(who,id));
 if(url.searchParams.has('domains'))return Response.json(await listSiteDomains(who,id));
 return Response.json(await listSiteFiles(who,{siteId:id}));
}catch(error){return failure(error);}}
export async function POST(request:Request,context:{params:Promise<{id:string}>}){try{
 const who=await identity(request),{id}=await context.params,body=z.object({action:z.enum(['prepare','publish','suspend','rollback','order','domain_claim','domain_verify','domain_remove'])}).passthrough().parse(await privateJSON(request,65536));
 if(body.action==='prepare')return Response.json(await prepareSitePublication(who,id,body));
 if(body.action==='publish')return Response.json(await approveSitePublication(who,id,body));
 if(body.action==='suspend')return Response.json(await suspendSitePublication(who,id));
 if(body.action==='rollback')return Response.json(await rollbackSitePublication(who,id,body));
 if(body.action==='order')return Response.json(await prepareSiteOrder(who,id,body),{status:201});
 if(body.action==='domain_claim')return Response.json(await claimSiteDomain(who,id,{domain:(body as {domain?:unknown}).domain}),{status:201});
 if(body.action==='domain_verify')return Response.json(await verifySiteDomain(who,id,{domain:(body as {domain?:unknown}).domain}));
 if(body.action==='domain_remove')return Response.json(await removeSiteDomain(who,id,{domain:(body as {domain?:unknown}).domain}));
 throw new AppError('Action inconnue.',400);
}catch(error){return failure(error);}}
