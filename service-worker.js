/* YootushiiApp Web Push worker. Handles incoming calls and app events. */
"use strict";
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
  if(!event.data)return;
  event.waitUntil((async()=>{
    let payload;
    try{payload=event.data.json();}catch(_){payload={body:event.data.text()};}
    const isCall=payload.type==="incoming-call";
    const title=payload.title||(isCall?"Llamada entrante · YootushiiApp":"YootushiiApp");
    const options={
      body:payload.body||"Tienes una notificación nueva.",
      icon:new URL("./logo.svg",self.registration.scope).href,
      badge:new URL("./logo.svg",self.registration.scope).href,
      tag:payload.tag||(isCall?"yootushii-call-"+payload.callId:"yootushii-event-"+(payload.eventId||Date.now())),
      renotify:true,requireInteraction:isCall,
      vibrate:isCall?[350,180,350,180,600]:[180,90,180],
      data:{type:payload.type||"app-notification",callId:payload.callId||null,url:payload.url||"./chat.html"}
    };
    if(isCall)options.actions=[{action:"answer",title:"Contestar"},{action:"reject",title:"Rechazar"}];
    await self.registration.showNotification(title,options);
  })());
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const data=event.notification.data||{};
  const target=new URL(data.url||"./chat.html",self.registration.scope);
  if(data.type==="incoming-call"&&data.callId){
    target.searchParams.set("incomingCall",data.callId);
    target.searchParams.set("callAction",event.action==="reject"?"reject":"answer");
  }
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const appWindow=windows.find(client=>client.url.startsWith(self.registration.scope));
    if(appWindow){const navigated=await appWindow.navigate(target.href);if(navigated)await navigated.focus();else await appWindow.focus();return;}
    await self.clients.openWindow(target.href);
  })());
});
