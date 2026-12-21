const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const runtime = fs.readFileSync("legacy-extraction/chat-runtime.js", "utf8");
const styles = fs.readFileSync("legacy-extraction/chat-styles.css", "utf8");

test("more-options menu declares its translator before first use", () => {
  const start = runtime.indexOf('if (chatMoreButton) chatMoreButton.addEventListener("click"');
  const end = runtime.indexOf("async function chatOpenConversation", start);
  assert.ok(start >= 0 && end > start, "Debe existir el controlador del menú");
  const handler = runtime.slice(start, end);
  assert.ok(handler.indexOf("const tr=") < handler.indexOf('menu.setAttribute("aria-label",tr('),
    "Evita ReferenceError por zona temporal muerta al abrir el menú");
  assert.ok(handler.includes('menu.setAttribute("aria-expanded"') || handler.includes('chatMoreButton.setAttribute("aria-expanded","true")'));
});

test("incoming ICE candidates arriving before offer setup are queued by call id", () => {
  assert.ok(runtime.includes("let vanlucEarlyIceSignals = new Map();"));
  const handlerStart = runtime.indexOf("async function vanlucHandleSignal(signal)");
  const handlerEnd = runtime.indexOf("function vanlucStartCallSignalListener", handlerStart);
  const handler = runtime.slice(handlerStart, handlerEnd);
  const queue = handler.indexOf('if(signal.signal_type==="ice" && (!vanlucCall || signal.call_id!==vanlucCall.id))');
  const offer = handler.indexOf('if(signal.signal_type==="offer")');
  assert.ok(queue >= 0 && offer > queue, "Los ICE tempranos se deben guardar antes de procesar la oferta");
  assert.ok(handler.includes("vanlucPendingCandidates=vanlucEarlyIceSignals.get(signal.call_id)||[];"));
  assert.ok(handler.includes("vanlucEarlyIceSignals.delete(signal.call_id);"));
});

test("La Guajira wallpaper is selectable and keeps message text legible", () => {
  assert.ok(runtime.includes('data-wall="guajira"'));
  assert.ok(styles.includes('.chat-messages[data-wallpaper="guajira"]'));
  assert.ok(styles.includes('url("../assets/fondo-alta-guajira.svg")'));
  assert.ok(styles.includes("backdrop-filter:blur(5px)"));
  assert.ok(fs.existsSync("assets/fondo-alta-guajira.svg"));
});

test("El control de audio remoto funciona en llamadas de voz y videollamadas", () => {
  const start = runtime.indexOf('root.querySelector("#vanlucCallSpeakerTop").addEventListener("click"');
  const end = runtime.indexOf("\n", start);
  const handler = runtime.slice(start, end);
  assert.ok(start >= 0, "Debe existir el control de altavoz");
  assert.ok(handler.includes('document.getElementById("vanlucRemoteAudio")'),
    "Debe controlar el elemento de audio usado en llamadas solo de voz");
  assert.ok(handler.includes('document.getElementById("vanlucRemoteVideo")'),
    "Debe controlar el elemento de vídeo usado en videollamadas");
  assert.ok(handler.includes('setAttribute("aria-pressed"'),
    "Debe comunicar el estado del control a tecnologías de asistencia");
});

test("Una segunda llamada entrante no reemplaza la llamada activa al responder ocupado", () => {
  const start = runtime.indexOf('if(signal.signal_type==="offer")');
  const end = runtime.indexOf('if(!vanlucCall || signal.call_id!==vanlucCall.id', start);
  const handler = runtime.slice(start, end);
  assert.ok(handler.includes('signal_type:"busy"'));
  assert.ok(handler.includes('recipient_id:signal.sender_id'));
  assert.ok(!handler.includes("vanlucCall=busy"),
    "Responder ocupado no debe sobrescribir ni borrar el estado de la llamada en curso");
});

test("El cierre de llamada conserva el bloqueo hasta completar la señal de colgado", () => {
  const start = runtime.indexOf("async function vanlucEndCall(notifyPeer)");
  const end = runtime.indexOf("if (chatAudioCallButton)", start);
  const handler = runtime.slice(start, end);
  assert.ok(handler.includes("if(vanlucCallEnding)return;"));
  assert.ok(handler.includes("vanlucCallEnding=true;"));
  assert.ok(handler.includes('signal_type:"hangup"'));
  assert.ok(handler.indexOf("await supabaseClient.from(\"vanluc_call_signals\")") <
    handler.indexOf("if(vanlucCall===call)vanlucCall=null;"),
    "La llamada no debe borrarse antes de terminar el envío de la señal");
  assert.ok(handler.includes("vanlucCallEnding=false;"));
});

test("La oferta entrante reserva el estado de llamada antes de consultar perfil o conversación", () => {
  const start=runtime.indexOf('if(signal.signal_type==="offer")');
  const end=runtime.indexOf('if(!vanlucCall || signal.call_id!==vanlucCall.id',start);
  const handler=runtime.slice(start,end);
  assert.ok(handler.includes("vanlucCallBusy=true;"));
  assert.ok(handler.indexOf("vanlucCallBusy=true;") <
    handler.indexOf('await supabaseClient.rpc("vanluc_get_chat_peer"'),
    "El bloqueo debe establecerse antes de cualquier espera de red");
  assert.ok(handler.includes("catch(error){") && handler.includes("vanlucCallBusy=false;"),
    "Si falla la preparación, debe liberarse el bloqueo para permitir nuevos intentos");
});

test("La misma oferta entrante duplicada no responde ocupado a su propia llamada", () => {
  const start=runtime.indexOf('if(signal.signal_type==="offer")');
  const end=runtime.indexOf('if(!vanlucCall || signal.call_id!==vanlucCall.id',start);
  const handler=runtime.slice(start,end);
  assert.ok(runtime.includes("let vanlucIncomingOfferId = null;"));
  assert.ok(handler.includes("if(vanlucCallBusy && vanlucIncomingOfferId===signal.call_id)return;"));
  assert.ok(handler.includes("vanlucIncomingOfferId=signal.call_id;"));
  assert.ok(handler.includes("vanlucIncomingOfferId=null;"));
});

test("El canal de señalización de llamadas se reconstruye al recuperar Internet", () => {
  assert.ok(runtime.includes('window.addEventListener("online",function(){'));
  assert.ok(runtime.includes("vanlucStartCallSignalListener();"));
  assert.ok(runtime.includes('status==="SUBSCRIBED"'));
  assert.ok(runtime.includes("vanlucCallChannelStarting"));
  assert.ok(runtime.includes("Se intentará recuperar al volver la conexión."));
});


test("El audio remoto usa una pista dedicada y el video remoto no duplica el sonido", () => {
  assert.ok(runtime.includes("const remoteAudioStream=new MediaStream();"));
  assert.ok(runtime.includes("const remoteVideoStream=new MediaStream();"));
  assert.ok(runtime.includes('remoteVideo.muted=true;'));
  assert.ok(runtime.includes('audio.srcObject=remoteAudioStream;'));
});
test("La interfaz saliente aparece antes de consultas de red y permisos del dispositivo", () => {
  const start=runtime.indexOf("async function vanlucBeginCall(mode)");
  const end=runtime.indexOf("async function vanlucAcceptIncoming()",start);
  const handler=runtime.slice(start,end);
  assert.ok(handler.indexOf("vanlucCallShow(") < handler.indexOf('await supabaseClient.rpc("vanluc_get_chat_peer"'));
  assert.ok(handler.indexOf("vanlucCallShow(") < handler.indexOf("await navigator.mediaDevices.getUserMedia"));
  assert.ok(handler.includes("vanlucStartRingback();"));
});
test("La llamada entrante muestra controles antes de cargar perfil y chat", () => {
  const offer=runtime.indexOf('if(signal.signal_type==="offer")');
  const accept=runtime.indexOf("async function vanlucAcceptIncoming()");
  const handler=runtime.slice(offer,accept);
  assert.ok(handler.indexOf("vanlucCallShow(") < handler.indexOf("vanlucGetPeerProfile("));
  assert.ok(handler.includes("vanlucStartIncomingRingtone();"));
  assert.ok(handler.includes("navigator.vibrate"));
  assert.ok(runtime.indexOf("vanlucStopRingback();",accept)>accept);
  assert.ok(runtime.includes('new Notification("Llamada entrante · YootushiiApp"'));
});
test("El tono de llamada no se corta al recibir solo una pista remota", () => {
  const start=runtime.indexOf("async function vanlucCreatePeerConnection()");
  const end=runtime.indexOf("async function vanlucApplyQueuedCandidates()",start);
  const handler=runtime.slice(start,end);
  assert.ok(!handler.includes("vanlucStopRingback();\n        };"));
  assert.ok(handler.includes('pc.connectionState==="connected"'));
});
test("La activación de avisos crea y guarda una suscripción Web Push real", () => {
  assert.ok(runtime.includes('functions.invoke("yootushii-push-config"'));
  assert.ok(runtime.includes("registration.pushManager.subscribe"));
  assert.ok(runtime.includes("applicationServerKey: chatBase64UrlToBytes(pushConfig.publicKey)"));
  assert.ok(runtime.includes('.from("yootushii_push_subscriptions").upsert'));
  assert.ok(runtime.includes("window.YootushiiUnregisterPushSubscription = chatRemovePushSubscription"));
});
test("La interfaz de llamada tiene controles alineados y video remoto con espejo", () => {
  assert.ok(styles.includes(".vanluc-call-top-actions"));
  assert.ok(styles.includes("#vanlucRemoteVideo"));
  assert.ok(styles.includes("scaleX(-1)"));
});

const pushWorker = fs.readFileSync("service-worker.js", "utf8");
const pushSchema = fs.readFileSync("legacy-extraction/supabase/yootushii-web-push-v1.sql", "utf8");
const pushSender = fs.readFileSync("supabase/functions/yootushii-send-call-push/index.ts", "utf8");
const pushConfig = fs.readFileSync("supabase/functions/yootushii-push-config/index.ts", "utf8");
const bootstrap = fs.readFileSync("yootushii-chat-bootstrap.js", "utf8");

test("Yootushii push worker displays incoming calls and opens an actionable call route", () => {
  assert.ok(pushWorker.includes('self.addEventListener("push"'));
  assert.ok(pushWorker.includes('self.registration.showNotification'));
  assert.ok(pushWorker.includes('options.actions=[{action:"answer"'));
  assert.ok(pushWorker.includes('{action:"reject",title:"Rechazar"}'));
  assert.ok(pushWorker.includes('{action:"answer",title:"Contestar"}'));
  assert.ok(pushWorker.includes('{action:"reject",title:"Rechazar"}'));
  assert.ok(pushWorker.includes('target.searchParams.set("incomingCall",data.callId)'));
});

test("Push subscriptions are isolated to Yootushii and protected by owner RLS", () => {
  assert.ok(pushSchema.includes("public.yootushii_push_subscriptions"));
  assert.ok(pushSchema.includes("alter table public.yootushii_push_subscriptions enable row level security"));
  assert.ok(pushSchema.includes("using (user_id = (select auth.uid()))"));
  assert.ok(pushSchema.includes("with check (user_id = (select auth.uid()))"));
  assert.ok(!pushSchema.includes("alter table public.vanluc_call_signals"));
});

test("The caller dispatches push asynchronously without delaying WebRTC signaling", () => {
  const start = runtime.indexOf("async function vanlucSendSignal(type, payload)");
  const end = runtime.indexOf("async function vanlucCreatePeerConnection()", start);
  const handler = runtime.slice(start, end);
  assert.ok(handler.includes('type === "offer"'));
  assert.ok(handler.includes('functions.invoke("yootushii-send-call-push"'));
  assert.ok(handler.includes("fire-and-forget"));
  assert.ok(handler.indexOf("if(result.error)throw result.error;") < handler.indexOf('functions.invoke("yootushii-send-call-push"'));
});

test("Opening a push notification restores the persisted offer even if Realtime missed it", () => {
  assert.ok(runtime.includes("window.YootushiiHandleIncomingPush = async function(callId, action)"));
  assert.ok(runtime.includes('.eq("signal_type", "offer").limit(1).maybeSingle()'));
  assert.ok(bootstrap.includes('callParams.get("incomingCall")'));
  assert.ok(bootstrap.includes('callParams.get("callAction") || "answer"'));
  assert.ok(bootstrap.includes('event.data?.type === "YOOTUSHII_INCOMING_CALL"'));
});

test("Push sender authenticates the caller and validates conversation membership and offer ownership", () => {
  assert.ok(pushSender.includes("userClient.auth.getUser(token)"));
  assert.ok(pushSender.includes('userClient.rpc("vanluc_get_chat_peer"'));
  assert.ok(pushSender.includes('.eq("sender_id", user.id)'));
  assert.ok(pushSender.includes('.eq("signal_type", "offer")'));
  assert.ok(pushSender.includes("YOOTUSHII_VAPID_PRIVATE_KEY"));
  assert.ok(!pushSender.includes("service_role"));
});

test("Push configuration endpoint exposes only the public VAPID key to authenticated users", () => {
  assert.ok(pushConfig.includes("supabase.auth.getUser(token)"));
  assert.ok(pushConfig.includes("BHpldu7zVYVeZTUGsh4Q3apTs35y6heHgmWGSfieY1xbWHuijJi01WVrUZDLIlYRBjQx9N83wl3szmlkzvYhadE"));
  assert.ok(!pushConfig.includes("YOOTUSHII_VAPID_PRIVATE_KEY"));
});

test("El ajuste visible de notificaciones activa el registro Web Push real", () => {
  const row = runtime.indexOf('addOption("♧","Notificaciones"');
  assert.ok(row >= 0);
  const end = runtime.indexOf('addOption("文"', row);
  const handler = runtime.slice(row, end > row ? end : row + 400);
  assert.ok(handler.includes("chatRequestNotifications();"));
  assert.ok(!handler.includes("chatStartNotificationListener();"));
});

test("Yootushii includes selectable tone libraries and device audio import", () => {
  assert.ok(runtime.includes("const YOO_TONE_LIBRARY"));
  assert.ok(runtime.includes('yooShowToneSettings(content)'));
  assert.ok(runtime.includes('input.accept="audio/*"'));
  assert.ok(runtime.includes('indexedDB.open("yootushii-tone-library",1)'));
  assert.ok(runtime.includes('prefs[kind]=select.value'));
  assert.ok(runtime.includes('yooPlayTone("call",true)'));
  assert.ok(runtime.includes('yooPlayTone("message",false)'));
  assert.ok(runtime.includes('yooPlayTone("notification",false)'));
});

test("La base de datos permite todos los estados que emite el runtime de llamadas", () => {
  const migration = fs.readFileSync("supabase/migrations/20261221103000_fix_yootushii_call_signal_types.sql", "utf8");
  for (const signal of ["offer", "answer", "ice", "reject", "busy", "hangup"]) {
    assert.ok(migration.includes("'" + signal + "'"), "Falta permitir la señal " + signal);
  }
  assert.ok(migration.includes("drop constraint if exists vanluc_call_signals_signal_type_check"));
  assert.ok(migration.includes("add constraint vanluc_call_signals_signal_type_check"));
});

test("La cabecera usa iconografía compacta con paleta Yootushii", () => {
  const html = fs.readFileSync("chat.html", "utf8");
  assert.ok(html.includes("yoo-camera-top-button"));
  assert.ok(html.includes("yoo-mochila-button"));
  assert.ok(html.includes(".yoo-top-actions .yoo-icon-button"));
  assert.ok(html.includes("linear-gradient(145deg,rgba(242,169,0,.18),rgba(217,78,52,.2))"));
  assert.ok(html.includes("Iconografía inferior redibujada con geometría de tejido Wayuu"));
  assert.ok(!html.includes('id="ayatawaaTabButton"'), "La cultura se abre desde la mochila superior, no duplica un tab inferior");
  assert.ok(html.includes('id="yooTextileTopButton"'));
  assert.ok(html.includes("yoo-bottom-nav .active svg"));
  assert.ok(html.includes("M15 15h4M15.5 17.5h5"), "El icono de grupos debe mostrar la pareja Wayuu estilizada");
});

test("La compilación web y APK incluye el catálogo de expresiones del diccionario", () => {
  const buildScript = fs.readFileSync("scripts/prepare-web.mjs", "utf8");
  assert.ok(buildScript.includes('"data"'), "El directorio data debe copiarse a www");
  assert.ok(buildScript.includes("dictionaryPath"));
  assert.ok(buildScript.includes("dictionary.total !== dictionary.expresiones.length"));
  const dictionary = JSON.parse(fs.readFileSync("data/diccionario-wayuunaiki.json", "utf8"));
  assert.equal(dictionary.total, dictionary.expresiones.length);
  assert.equal(dictionary.expresiones.length, 46);
});

test("El cargador del diccionario admite ampliar el catálogo sin cambiar el código", () => {
  const html = fs.readFileSync("diccionario.html", "utf8");
  assert.ok(html.includes("data.expresiones.length===0"));
  assert.ok(html.includes("data.total!==data.expresiones.length"));
  assert.ok(!html.includes("data.expresiones.length!==46"));
});

test("Al abrir una conversación se habilitan texto, adjuntos y emojis", () => {
  const start = runtime.indexOf("async function chatOpenConversation");
  const end = runtime.indexOf("function chatShowPeerProfile", start);
  const handler = runtime.slice(start, end);
  assert.ok(handler.includes("chatComposeInput.disabled=false"));
  assert.ok(handler.includes("chatSendButton.disabled=false"));
  assert.ok(handler.includes("button.disabled=false"));
  assert.ok(runtime.includes('if(chatEmojiButton)chatEmojiButton.addEventListener("click"'));
  assert.ok(runtime.includes('input.setRangeText(emoji,start,end,"end")'));
});

test("El botón de voz graba con MediaRecorder y detiene el micrófono al terminar", () => {
  assert.ok(runtime.includes("async function chatStartVoiceRecording()"));
  assert.ok(runtime.includes("navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})"));
  assert.ok(runtime.includes("new MediaRecorder(chatRecorderStream"));
  assert.ok(runtime.includes("chatRecorderStream.getTracks().forEach(function(track){track.stop();})"));
  assert.ok(runtime.includes('chatSendButton.addEventListener("click"'));
});

test("El botón físico y el gesto de Android retroceden desde la conversación a chats y luego al inicio", () => {
  const native = fs.readFileSync("native/android/app/src/main/java/com/yootushii/app/MainActivity.java", "utf8");
  const bootstrap = fs.readFileSync("yootushii-chat-bootstrap.js", "utf8");
  assert.ok(native.includes("getOnBackPressedDispatcher()"));
  assert.ok(native.includes("yootushiiNativeBack"));
  assert.ok(bootstrap.includes('window.addEventListener("yootushiiNativeBack"'));
  assert.ok(bootstrap.includes('document.getElementById("chatBackButton")?.click()'));
  assert.ok(bootstrap.includes('window.location.href = "./"'));
});

test("El icono de cámara superior abre los modos de foto, vídeo y nota de vídeo", () => {
  assert.ok(runtime.includes('const chatTopCameraButton=document.getElementById("chatTopCameraButton")'));
  assert.ok(runtime.includes('chatTopCameraButton.addEventListener("click",chatOpenCameraModes)'));
  assert.ok(runtime.includes('function chatOpenCameraModes()'));
  assert.ok(runtime.includes('if(mode==="photo")chatCameraPhotoInput.click()'));
  assert.ok(runtime.includes('if(mode==="video"||mode==="note")chatVideoInput.click()'));
});
