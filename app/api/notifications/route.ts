import {privateJSON} from '@/lib/private-json';
import {identity,failure} from '@/lib/server';
import {notificationState,saveNotificationPreferences,mutateNotification,registerPushSubscription} from '@/lib/surfaces';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){try{return Response.json(await notificationState(await identity(request)),{headers});}catch(error){return failure(error);}}
export async function POST(request:Request){try{const who=await identity(request),body=await privateJSON(request,65536) as {action?:string;preferences?:unknown;endpoint?:unknown};
 const result=body?.endpoint!==undefined?await registerPushSubscription(who,body)
  :Array.isArray(body?.preferences)?await saveNotificationPreferences(who,body)
  :await mutateNotification(who,body);
 return Response.json(result,{headers});}catch(error){return failure(error);}}
