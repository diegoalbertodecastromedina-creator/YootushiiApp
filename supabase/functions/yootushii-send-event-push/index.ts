import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return Response.json({error:"Method not allowed"},{status:405,headers:corsHeaders});
 try{
  const authorization=req.headers.get("Authorization");
  if(!authorization?.startsWith("Bearer "))return Response.json({error:"Authentication required"},{status:401,headers:corsHeaders});
  const publishableKeys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}");
  const secretKeys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
  const publishableKey=publishableKeys.default||Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey=secretKeys.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!publishableKey||!secretKey)throw new Error("Supabase server keys are not configured.");
  const url=Deno.env.get("SUPABASE_URL")!,token=authorization.slice(7);
  const userClient=createClient(url,publishableKey,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await userClient.auth.getUser(token);
  if(authError||!user)return Response.json({error:"Invalid session"},{status:401,headers:corsHeaders});
  const {event_type,event_id}=await req.json();
  if(!["message","contact_request"].includes(event_type)||typeof event_id!=="string"||!uuidPattern.test(event_id))
   return Response.json({error:"Invalid notification event"},{status:400,headers:corsHeaders});
  const admin=createClient(url,secretKey,{auth:{persistSession:false,autoRefreshToken:false}});
  let recipientIds:string[]=[],title="YootushiiApp",body="Tienes una notificación nueva.";
  if(event_type==="message"){
   const {data:message,error}=await admin.from("vanluc_messages").select("id,conversation_id,sender_id").eq("id",event_id).maybeSingle();
   if(error||!message||message.sender_id!==user.id)return Response.json({error:"Message not found or not owned by caller"},{status:403,headers:corsHeaders});
   const {data:members,error:memberError}=await admin.from("vanluc_conversation_members").select("user_id").eq("conversation_id",message.conversation_id).neq("user_id",user.id);
   if(memberError)throw memberError;
   recipientIds=(members||[]).map((row:any)=>row.user_id);
   const {data:profile}=await admin.from("yootushii_profiles").select("full_name,username").eq("user_id",user.id).maybeSingle();
   title="Nuevo mensaje · YootushiiApp";body=(profile?.full_name||profile?.username||"Un contacto")+" te envió un mensaje.";
  }else{
   const {data:request,error}=await admin.from("vanluc_contact_requests").select("id,sender_id,recipient_id,status").eq("id",event_id).maybeSingle();
   if(error||!request||request.sender_id!==user.id||request.status!=="pending")return Response.json({error:"Contact request not found or not owned by caller"},{status:403,headers:corsHeaders});
   recipientIds=[request.recipient_id];
   const {data:profile}=await admin.from("yootushii_profiles").select("full_name,username").eq("user_id",user.id).maybeSingle();
   title="Nueva solicitud de contacto";body=(profile?.full_name||profile?.username||"Una persona")+" quiere agregarte a sus contactos.";
  }
  if(!recipientIds.length)return Response.json({sent:0,reason:"No recipients"},{headers:corsHeaders});
  const publicKey="BHpldu7zVYVeZTUGsh4Q3apTs35y6heHgmWGSfieY1xbWHuijJi01WVrUZDLIlYRBjQx9N83wl3szmlkzvYhadE";
  const privateKey=Deno.env.get("YOOTUSHII_VAPID_PRIVATE_KEY"),subject=Deno.env.get("YOOTUSHII_VAPID_SUBJECT");
  if(!privateKey||!subject)return Response.json({error:"Web Push VAPID secrets are not configured"},{status:503,headers:corsHeaders});
  const {data:subscriptions,error:subError}=await admin.from("yootushii_push_subscriptions").select("id,user_id,endpoint,p256dh,auth").in("user_id",recipientIds);
  if(subError)throw subError;
  if(!subscriptions?.length)return Response.json({sent:0,reason:"No registered devices"},{headers:corsHeaders});
  webpush.setVapidDetails(subject,publicKey,privateKey);
  let sent=0;const expired:string[]=[];
  await Promise.all(subscriptions.map(async(sub:any)=>{
   try{await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},JSON.stringify({type:"app-notification",eventId:event_id,title,body,url:"./chat.html"}),{TTL:86400,urgency:"normal"});sent++;}
   catch(error){const code=(error as {statusCode?:number})?.statusCode;if(code===404||code===410)expired.push(sub.id);else console.warn("Yootushii event push failed:",code||"unknown");}
  }));
  if(expired.length)await admin.from("yootushii_push_subscriptions").delete().in("id",expired);
  return Response.json({sent,removedExpired:expired.length},{headers:corsHeaders});
 }catch(error){console.error("yootushii-send-event-push:",error);return Response.json({error:"Unable to dispatch notification"},{status:500,headers:corsHeaders});}
});
