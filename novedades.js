import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const config=window.YootushiiSupabaseConfig,$=id=>document.getElementById(id),BUCKET="yootushii-status-media",AUDIO_BUCKET="yootushii-status-audio",MAX_VIDEO_SECONDS = 180,MAX_MEDIA=50*1024*1024,MAX_AUDIO=20*1024*1024;
let supabase,user,invisible=false,activeFeed="contacts",statuses=[],profiles=new Map(),views=new Map(),currentAudio=null,currentIndex=0,currentStoryId=null,mode="video",selectedClipFile=null,trimSourceUrl=null,trimDuration=0;
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const say=(s,error=false)=>{const n=$("publishStatusMessage");if(n){n.textContent=s||"";n.style.color=error?"#ff9b91":"#F2A900";}};
function setBusy(v){$("publishStatus").disabled=v;$("publishStatus").textContent=v?"Publicando…":"Publicar novedad";}
function ago(v){const m=Math.max(0,Math.floor((Date.now()-new Date(v).getTime())/60000));return m<1?"Ahora":m<60?"Hace "+m+" min":"Hace "+Math.floor(m/60)+" h";}
async function preferences(){const {data,error}=await supabase.from("yootushii_status_preferences").select("invisible_mode").eq("user_id",user.id).maybeSingle();if(error)throw error;invisible=!!data?.invisible_mode;$("invisibleMode").checked=invisible;$("privacyStatus").textContent=invisible?"Modo invisible activado. Tus vistas no se registran; tampoco puedes ver quién vio tus estados.":"Modo visible. Puedes consultar las visualizaciones de tus estados.";}
async function loadStories(){
 const list=$("storyList");list.innerHTML="";
 let q=supabase.from("yootushii_statuses").select("id,author_id,body,media_type,media_path,audio_path,audio_url,audio_title,audience,duration_seconds,created_at,expires_at").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(100);
 if(activeFeed==="contacts")q=q.eq("audience","contacts");if(activeFeed==="community")q=q.eq("audience","community");if(activeFeed==="mine")q=q.eq("author_id",user.id);
 const {data,error}=await q;if(error){$("emptyState").hidden=false;$("emptyState").querySelector("p").textContent="No se pudieron cargar las novedades. Comprueba tu conexión.";console.error(error);return;}
 statuses=data||[];const ids=[...new Set(statuses.map(s=>s.author_id))];profiles=new Map();views=new Map();
 if(ids.length){const {data:p}=await supabase.from("profiles").select("user_id,display_name,avatar_url").in("user_id",ids);(p||[]).forEach(x=>profiles.set(x.user_id,x));}
 const mine=statuses.filter(s=>s.author_id===user.id).map(s=>s.id);
 if(mine.length&&!invisible){const {data:v}=await supabase.from("yootushii_status_views").select("status_id,viewer_id").in("status_id",mine);(v||[]).forEach(x=>views.set(x.status_id,(views.get(x.status_id)||0)+1));}
 renderStories();
}
function renderStories(){
 const list=$("storyList");list.innerHTML="";
 if(!statuses.length){$("emptyState").hidden=false;$("storyOverlay").hidden=true;$("storyProgress").hidden=true;$("storyStage").querySelectorAll(".stage-media,.stage-shade,.text-canvas").forEach(n=>n.remove());currentStoryId=null;return;}
 $("emptyState").hidden=true;$("storyProgress").hidden=false;
 statuses.forEach((s,i)=>{const name=profiles.get(s.author_id)?.display_name||"Usuario";const b=document.createElement("button");b.className="story-chip";b.type="button";b.innerHTML='<span class="chip-ring"><span class="chip-inner"></span></span><small></small>';b.querySelector(".chip-inner").textContent=name.trim().slice(0,1).toUpperCase()||"Y";b.querySelector("small").textContent=name;b.addEventListener("click",()=>openStory(s.id));list.appendChild(b);});
 if(!statuses.some(s=>s.id===currentStoryId))openStory(statuses[0].id);
}
async function signed(path,bucket=BUCKET){if(!path)return null;const {data,error}=await supabase.storage.from(bucket).createSignedUrl(path,300);if(error)throw error;return data?.signedUrl||null;}
async function openStory(id){
 const s=statuses.find(x=>x.id===id);if(!s)return;currentStoryId=id;currentIndex=statuses.findIndex(x=>x.id===id);
 if(currentAudio){currentAudio.pause();currentAudio=null;}
 const stage=$("storyStage");stage.querySelectorAll(".stage-media,.stage-shade,.text-canvas").forEach(n=>n.remove());
 const author=profiles.get(s.author_id)?.display_name||"Usuario Yootushii";$("viewerAuthor").textContent=author;$("viewerMeta").textContent=ago(s.created_at)+" · "+(s.audience==="community"?"Toda la comunidad":"Mis contactos");$("storyOverlay").hidden=false;
 try{
  if(s.media_path){const src=await signed(s.media_path);if(src){const media=document.createElement(s.media_type==="video"?"video":"img");media.className="stage-media"+(s.media_type==="image"?" stage-image":"");media.src=src;if(s.media_type==="video"){media.autoplay=true;media.controls=false;media.playsInline=true;media.loop=true;media.addEventListener("click",()=>media.paused?media.play():media.pause());}else media.alt="Imagen de novedad";stage.appendChild(media);}}
  if(s.body&&s.media_type!=="video"){const t=document.createElement("div");t.className="text-canvas";t.textContent=s.body;stage.appendChild(t);}
  const shade=document.createElement("div");shade.className="stage-shade";stage.appendChild(shade);
  $("musicPill").hidden=true;
  let audioSrc=s.audio_url||null;if(s.audio_path)audioSrc=await signed(s.audio_path,AUDIO_BUCKET);
  if(audioSrc){currentAudio=new Audio(audioSrc);currentAudio.loop=true;$("musicLabel").textContent=s.audio_title||"Música";$("musicPill").hidden=false;$("musicToggle").textContent="▶";$("musicToggle").onclick=async()=>{if(!currentAudio)return;if(currentAudio.paused){try{await currentAudio.play();$("musicToggle").textContent="Ⅱ";}catch{say("El navegador no permitió reproducir el audio.",true);}}else{currentAudio.pause();$("musicToggle").textContent="▶";}};}
 }catch(e){console.error("Story media:",e);say("No se pudo cargar el contenido multimedia.",true);}
 const actions=$("viewerActions");actions.innerHTML="";
 if(s.author_id===user.id){const d=document.createElement("button");d.textContent="Eliminar";d.onclick=()=>deleteStory(s.id);actions.appendChild(d);if(!invisible){const v=document.createElement("button");v.textContent=(views.get(s.id)||0)+" visualizaciones";v.onclick=()=>showViews(s.id);actions.appendChild(v);}}
 else{const r=document.createElement("button");r.textContent="♡ Reaccionar";r.onclick=()=>react(s.id);const p=document.createElement("button");p.textContent="Responder";p.onclick=()=>reply(s.id);actions.append(r,p);if(!invisible)await supabase.from("yootushii_status_views").upsert({status_id:s.id,viewer_id:user.id},{onConflict:"status_id,viewer_id",ignoreDuplicates:true});}
 const progress=$("storyProgress").querySelector("i");progress.style.width=s.media_type==="video"?"100%":"0%";if(s.media_type!=="video"){progress.style.transition="width 8s linear";requestAnimationFrame(()=>progress.style.width="100%");}else progress.style.transition="none";
}
function nextStory(dir){if(!statuses.length)return;const i=(currentIndex+dir+statuses.length)%statuses.length;openStory(statuses[i].id);}
async function validateVideo(file){const url=URL.createObjectURL(file);try{const d=await new Promise((res,rej)=>{const v=document.createElement("video");v.preload="metadata";v.onloadedmetadata=()=>res(v.duration);v.onerror=()=>rej(new Error("No se pudo leer la duración del video."));v.src=url;});if(!Number.isFinite(d)||d<=0)throw new Error("No se pudo leer la duración del video.");return Math.ceil(d);}finally{URL.revokeObjectURL(url);}}
function loadTrimSource(file){
 selectedClipFile=null;if(trimSourceUrl)URL.revokeObjectURL(trimSourceUrl);trimSourceUrl=URL.createObjectURL(file);const video=$("trimPreview");video.src=trimSourceUrl;video.load();$("trimEditor").classList.add("open");$("trimMessage").textContent="Cargando duración del vídeo…";
 video.onloadedmetadata=()=>{trimDuration=video.duration;if(!Number.isFinite(trimDuration)||trimDuration<=0){$("trimMessage").textContent="No se pudo leer este vídeo en el navegador.";return;}$("trimStart").value="0";$("trimEnd").value=Math.min(trimDuration,MAX_VIDEO_SECONDS).toFixed(1);$("trimEnd").max=trimDuration.toFixed(1);$("trimStart").max=trimDuration.toFixed(1);$("trimMessage").textContent="Duración original: "+trimDuration.toFixed(1)+" s. Elige un fragmento de hasta 180 segundos; el resultado debe pesar máximo 50 MB.";};
}
async function prepareVideoClip(){
 const original=$("statusMedia").files?.[0];if(!original)return say("Primero selecciona un vídeo.",true);
 const start=Number($("trimStart").value),end=Number($("trimEnd").value),length=end-start;
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||length<1||length>MAX_VIDEO_SECONDS||end>trimDuration+0.1)return say("El fragmento debe durar entre 1 y 180 segundos y estar dentro del vídeo.",true);
 const video=$("trimPreview"),capture=video.captureStream||video.mozCaptureStream;
 if(!capture||typeof MediaRecorder==="undefined")return say("Este navegador no permite recortar aquí. Recorta el vídeo desde la galería del teléfono y vuelve a seleccionarlo.",true);
 $("trimButton").disabled=true;$("trimButton").textContent="Preparando recorte…";$("trimMessage").textContent="Estamos preparando tu fragmento. No cierres esta pantalla.";
 let recorder=null,stream=null;
 try{
  if(Math.abs(video.currentTime-start)>0.05){await new Promise(resolve=>{const timer=setTimeout(resolve,2500);video.addEventListener("seeked",()=>{clearTimeout(timer);resolve();},{once:true});video.currentTime=start;});}
  stream=capture.call(video);
  const candidates=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm","video/mp4"];
  const mime=candidates.find(t=>MediaRecorder.isTypeSupported?.(t))||"";
  recorder=mime?new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1600000,audioBitsPerSecond:96000}):new MediaRecorder(stream);
  const chunks=[];const recording=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};recorder.onerror=e=>reject(e.error||new Error("No se pudo generar el recorte."));recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||"video/webm"}));});
  recorder.start(1000);await video.play();
  await new Promise(resolve=>{const timer=setInterval(()=>{if(video.currentTime>=end||video.ended){clearInterval(timer);video.pause();if(recorder.state!=="inactive")recorder.stop();resolve();}},40);});
  const blob=await recording;
  if(!blob.size)throw new Error("El recorte quedó vacío. Inténtalo de nuevo.");
  if(blob.size>MAX_MEDIA)throw new Error("El fragmento todavía supera 50 MB. Selecciona una parte más corta.");
  const ext=blob.type.includes("mp4")?"mp4":"webm";selectedClipFile=new File([blob],"yootushii-recorte."+ext,{type:blob.type});
  $("trimMessage").textContent="✓ Recorte listo · "+length.toFixed(1)+" s · "+(blob.size/1048576).toFixed(1)+" MB. Se publicará este fragmento.";
  $("mediaInfo").textContent="Fragmento preparado: "+(blob.size/1048576).toFixed(1)+" MB.";say("Fragmento listo para publicar.");
 }catch(e){console.error("Video trim:",e);say(e.message||"No se pudo recortar el vídeo.",true);$("trimMessage").textContent=e.message||"No se pudo recortar el vídeo.";}
 finally{if(recorder&&recorder.state!=="inactive"){try{recorder.stop();}catch{}}if(stream)stream.getTracks().forEach(t=>t.stop());$("trimButton").disabled=false;$("trimButton").textContent="✂ Usar este fragmento";}
}
function setMode(value){mode=value;document.querySelectorAll(".mode").forEach(b=>b.classList.toggle("active",b.dataset.mode===mode));$("textLabel").hidden=mode==="video";$("statusText").hidden=mode==="video";$("musicFields").hidden=mode==="video";$("trimEditor").classList.toggle("open",mode==="video"&&!!$("statusMedia").files?.length);$("mediaLabel").textContent=mode==="video"?"VIDEO (HASTA 3 MINUTOS)":mode==="image"?"IMAGEN":"SIN ARCHIVO VISUAL";$("statusMedia").accept=mode==="video"?"video/*":"image/jpeg,image/png,image/webp,image/gif";$("statusMedia").disabled=mode==="text";$("mediaPickLabel").textContent=mode==="video"?"＋ Elegir video del teléfono":mode==="image"?"＋ Elegir imagen del teléfono":"No necesitas imagen";$("mediaInfo").textContent=mode==="video"?"Video de hasta 3 minutos · máximo 50 MB. Si pesa más, recorta un fragmento.":mode==="image"?"Imagen · máximo 50 MB.":"El texto aparecerá en pantalla completa.";if(mode==="text"){$("statusMedia").value="";selectedClipFile=null;$("trimEditor").classList.remove("open");}}
async function publish(){
 const body=$("statusText").value.trim(),originalFile=$("statusMedia").files?.[0]||null,file=mode==="video"?(selectedClipFile||originalFile):originalFile,audio=$("statusAudio").files?.[0]||null,url=$("audioUrl").value.trim(),audience=$("statusAudience").value;
 if(mode==="video"&&!file)return say("Selecciona un video.",true);if(mode==="image"&&(!file||!file.type.startsWith("image/")))return say("Selecciona una imagen.",true);if(mode==="text"&&!body)return say("Escribe el texto que quieres compartir.",true);if(file&&file.size>MAX_MEDIA)return say("El archivo supera 50 MB.",true);if(audio&&(audio.size>MAX_AUDIO||!audio.type.startsWith("audio/")))return say("El audio debe ser válido y no superar 20 MB.",true);if((mode==="text"||mode==="image")&&!audio&&!url)return say("Añade música desde tu teléfono o un enlace directo autorizado.",true);if(url){try{if(new URL(url).protocol!=="https:")throw 0;}catch{return say("El enlace debe ser una URL HTTPS válida.",true);}}
 let duration=null;if(mode==="video"){try{duration=await validateVideo(file);if(duration>MAX_VIDEO_SECONDS)return say("El vídeo completo supera 3 minutos. Selecciona un fragmento de hasta 3 minutos.",true);}catch(e){return say(e.message,true);}}
 setBusy(true);say("");const id=crypto.randomUUID(),mediaPath=file?user.id+"/"+id+"/"+crypto.randomUUID():null,audioPath=audio?user.id+"/"+id+"/audio-"+crypto.randomUUID():null;
 const row={id,author_id:user.id,body:body||null,media_type:mode,media_path:mediaPath,audio_path:audioPath,audio_url:url||null,audio_title:audio?.name||(url?"Audio externo":null),audience:audience,duration_seconds:duration};
 try{const {error}=await supabase.from("yootushii_statuses").insert(row);if(error)throw error;
  for(const [path,f,bucket] of [[mediaPath,file,BUCKET],[audioPath,audio,AUDIO_BUCKET]]){if(!path||!f)continue;const {error:up}=await supabase.storage.from(bucket).upload(path,f,{contentType:f.type,upsert:false,cacheControl:"300"});if(up){if(mediaPath)await supabase.storage.from(BUCKET).remove([mediaPath]);if(audioPath)await supabase.storage.from(AUDIO_BUCKET).remove([audioPath]);await supabase.from("yootushii_statuses").delete().eq("id",id);throw up;}}
  $("statusText").value="";$("statusMedia").value="";$("statusAudio").value="";$("audioUrl").value="";selectedClipFile=null;$("trimEditor").classList.remove("open");if(trimSourceUrl){URL.revokeObjectURL(trimSourceUrl);trimSourceUrl=null;}$("composer").classList.remove("open");activeFeed="mine";await loadStories();say("");
 }catch(e){console.error(e);say(e.message||"No se pudo publicar.",true);}finally{setBusy(false);}
}
async function react(id){const value=prompt("Elige una reacción:","❤️");if(!value)return;const {error}=await supabase.from("yootushii_status_reactions").upsert({status_id:id,user_id:user.id,reaction:value.trim()},{onConflict:"status_id,user_id"});if(error)alert(error.message);else alert("Reacción enviada.");}
async function reply(id){const s=statuses.find(x=>x.id===id),message=prompt("Escribe tu respuesta privada:");if(!s||!message?.trim())return;const {data:conversationId,error}=await supabase.rpc("vanluc_start_direct_chat",{p_target_user_id:s.author_id});if(error)return alert("Para responder en privado, primero deben ser contactos aceptados.");const {error:send}=await supabase.from("vanluc_messages").insert({conversation_id:conversationId,sender_id:user.id,body:message.trim()});if(send)alert(send.message);else alert("Respuesta privada enviada.");}
async function deleteStory(id){const s=statuses.find(x=>x.id===id);if(!s||!confirm("¿Eliminar esta novedad?"))return;const paths=[s.media_path,s.audio_path].filter(Boolean);if(s.media_path)await supabase.storage.from(BUCKET).remove([s.media_path]);if(s.audio_path)await supabase.storage.from(AUDIO_BUCKET).remove([s.audio_path]);const {error}=await supabase.from("yootushii_statuses").delete().eq("id",id);if(error)alert(error.message);else{if(currentAudio){currentAudio.pause();currentAudio=null;}currentStoryId=null;await loadStories();}}
async function showViews(id){
 if(invisible)return alert("El modo invisible impide consultar visualizaciones.");
 const list=$("viewsList"),count=$("viewsCount");list.innerHTML="<p class='hint'>Cargando visualizaciones…</p>";$("viewsModal").classList.add("open");
 const {data,error}=await supabase.from("yootushii_status_views").select("viewer_id,viewed_at").eq("status_id",id).order("viewed_at",{ascending:false});
 if(error){list.textContent=error.message;return;}
 const rows=data||[],ids=[...new Set(rows.map(x=>x.viewer_id))];count.textContent=rows.length+" visualizaciones";
 if(!ids.length){list.textContent="Todavía nadie ha visto esta novedad.";return;}
 const {data:people,error:profileError}=await supabase.from("profiles").select("user_id,display_name,avatar_url").in("user_id",ids);
 if(profileError){list.textContent="No se pudieron cargar los nombres de quienes vieron tu Estado.";return;}
 const peopleById=new Map((people||[]).map(p=>[p.user_id,p]));list.innerHTML="";
 rows.forEach(row=>{const person=peopleById.get(row.viewer_id),name=person?.display_name||"Usuario Yootushii",item=document.createElement("div");item.className="viewer-row";const avatar=document.createElement("div");avatar.className="viewer-avatar";const avatarUrl=person?.avatar_url;if(avatarUrl&&/^https:\/\//i.test(avatarUrl)){const photo=document.createElement("img");photo.src=avatarUrl;photo.alt="";photo.loading="lazy";photo.referrerPolicy="no-referrer";photo.style.cssText="width:100%;height:100%;object-fit:cover;border-radius:50%";avatar.append(photo);}else avatar.textContent=name.trim().charAt(0).toUpperCase()||"Y";const info=document.createElement("div"),title=document.createElement("div"),time=document.createElement("div");title.className="viewer-name";title.textContent=name;time.className="viewer-time";time.textContent=row.viewed_at?new Date(row.viewed_at).toLocaleString("es-CO",{dateStyle:"medium",timeStyle:"short"}):"Visualización registrada";info.append(title,time);item.append(avatar,info);list.append(item);});
}
async function setInvisible(value){const {error}=await supabase.from("yootushii_status_preferences").upsert({user_id:user.id,invisible_mode:value,updated_at:new Date().toISOString()},{onConflict:"user_id"});if(error){$("invisibleMode").checked=!value;$("privacyStatus").textContent=error.message;return;}invisible=value;await loadStories();$("privacyStatus").textContent=value?"Modo invisible activado. No se registran tus vistas y no puedes consultar las propias.":"Modo visible activado.";}
async function start(){
 if(!config?.url||!config?.publishableKey)throw new Error("Falta la configuración de Supabase.");supabase=createClient(config.url,config.publishableKey,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});const {data,error}=await supabase.auth.getSession();if(error)throw error;if(!data.session?.user){location.replace("./auth.html");return;}user=data.session.user;
 await preferences();setMode("video");
 $("invisibleMode").addEventListener("change",e=>setInvisible(e.target.checked));$("privacyButton").onclick=()=>$("privacyPanel").classList.toggle("open");$("createStatus").onclick=()=>$("composer").classList.add("open");$("composerClose").onclick=()=>$("composer").classList.remove("open");$("viewsClose").onclick=()=>$("viewsModal").classList.remove("open");$("viewsModal").addEventListener("click",e=>{if(e.target===$("viewsModal"))$("viewsModal").classList.remove("open");});$("trimButton").onclick=prepareVideoClip;$("trimStart").addEventListener("input",()=>{selectedClipFile=null;$("trimMessage").textContent="Cambiaste el fragmento. Pulsa «Usar este fragmento» para preparar el nuevo recorte."});$("trimEnd").addEventListener("input",()=>{selectedClipFile=null;$("trimMessage").textContent="Cambiaste el fragmento. Pulsa «Usar este fragmento» para preparar el nuevo recorte."});document.querySelectorAll(".mode").forEach(b=>b.onclick=()=>setMode(b.dataset.mode));$("publishStatus").onclick=publish;
 $("feedContacts").onclick=()=>{activeFeed="contacts";currentStoryId=null;loadStories();};$("feedCommunity").onclick=()=>{activeFeed="community";currentStoryId=null;loadStories();};$("statusMedia").onchange=e=>{const f=e.target.files?.[0];selectedClipFile=null;if(mode==="video"&&f){loadTrimSource(f);$("mediaInfo").textContent=f.name+" · "+(f.size/1048576).toFixed(1)+" MB"+(f.size>MAX_MEDIA?" · supera 50 MB: recorta un fragmento para publicarlo.":"");}else{$("trimEditor").classList.remove("open");$("mediaInfo").textContent=f?f.name+" · "+(f.size/1048576).toFixed(1)+" MB":"";}};
 let touchX=0;$("storyStage").addEventListener("touchstart",e=>{touchX=e.changedTouches[0].clientX;},{passive:true});$("storyStage").addEventListener("touchend",e=>{const dx=e.changedTouches[0].clientX-touchX;if(Math.abs(dx)>70)nextStory(dx<0?1:-1);},{passive:true});
 await loadStories();const channel=supabase.channel("yootushii-status-feed").on("postgres_changes",{event:"*",schema:"public",table:"yootushii_statuses"},()=>loadStories()).on("postgres_changes",{event:"*",schema:"public",table:"yootushii_status_reactions"},()=>loadStories()).subscribe();window.addEventListener("pagehide",()=>{if(currentAudio)currentAudio.pause();supabase.removeChannel(channel);},{once:true});
}
start().catch(e=>{console.error("Yootushii Novedades:",e);$("emptyState").hidden=false;$("emptyState").querySelector("h1").textContent="No se pudo iniciar Novedades";$("emptyState").querySelector("p").textContent=e.message||"Vuelve a iniciar sesión e inténtalo de nuevo.";});
