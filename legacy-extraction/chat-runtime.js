      // YOOTUSHII CHAT · Mensajería directa con Supabase y actualización en tiempo real.
      const chatTranslate = (key, fallback) => window.YootushiiI18n?.t(key) || fallback;
      const chatSearchForm = document.getElementById("chatSearchForm");
      const chatSearchInput = document.getElementById("chatSearchInput");
      const chatSearchResults = document.getElementById("chatSearchResults");
      const chatHandleForm = document.getElementById("chatHandleForm");
      const chatHandleInput = document.getElementById("chatHandleInput");
      const chatHandleStatus = document.getElementById("chatHandleStatus");
      const chatContactRequests = document.getElementById("chatContactRequests");
      const chatContactsList = document.getElementById("chatContactsList");
      const chatConversationList = document.getElementById("chatConversationList");
      const chatMessages = document.getElementById("chatMessages");
      const chatActiveTitle = document.getElementById("chatActiveTitle");
      const chatStatus = document.getElementById("chatStatus");
      const chatComposeForm = document.getElementById("chatComposeForm");
      const chatComposeInput = document.getElementById("chatComposeInput");
      const chatSendButton = document.getElementById("chatSendButton");
      let activeChatId = null;
      let activeChatChannel = null;
      let activeChatTitle = "";
      let activeChatPeerId = null;
      let activeChatPeerProfile = null;
      let chatLoadToken = 0;
      let chatNotificationChannel = null;
      const chatEnableNotifications = document.getElementById("chatEnableNotifications");
      const chatNotificationStatus = document.getElementById("chatNotificationStatus");

      function chatUpdateNotificationStatus(message) {
        if (chatNotificationStatus) chatNotificationStatus.textContent = message || "";
      }
      async function chatRequestNotifications() {
        if (!("Notification" in window)) {
          chatUpdateNotificationStatus(chatTranslate("chat_runtime.notifications_unsupported","Este navegador no admite notificaciones. Prueba con Chrome actualizado."));
          return;
        }
        if (!currentSession || !currentSession.user) {
          chatUpdateNotificationStatus(chatTranslate("chat_runtime.sign_in_for_notifications","Inicia sesión antes de activar las notificaciones."));
          return;
        }
        try {
          const permission = await Notification.requestPermission();
          if (permission === "granted") {
            if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
              throw new Error(chatTranslate("chat_runtime.push_unsupported","Este navegador no admite notificaciones push. Actualiza Chrome."));
            }
            // Reutiliza el trabajador único registrado al iniciar la aplicación.
            await navigator.serviceWorker.ready;
            chatUpdateNotificationStatus(chatTranslate("chat_runtime.notifications_ready","Permiso concedido y receptor de notificaciones instalado. Estamos conectando los avisos de llamadas."));
            if (chatEnableNotifications) chatEnableNotifications.textContent = chatTranslate("chat_runtime.notifications_activated","NOTIFICACIONES ACTIVADAS");
            chatStartNotificationListener();
            new Notification("YootushiiApp", {body:chatTranslate("chat_runtime.notifications_preparing","Permiso concedido. Estamos preparando los avisos de llamadas y mensajes.")});
          } else {
            chatUpdateNotificationStatus(chatTranslate("chat_runtime.notifications_denied","No se concedió permiso. Actívalo desde los ajustes del sitio en Chrome."));
          }
        } catch (error) {
          chatUpdateNotificationStatus("No se pudo activar: " + (error.message || "revisa los permisos del navegador."));
        }
      }
      function chatStartNotificationListener() {
        if (!supabaseClient || !currentSession || !currentSession.user || !("Notification" in window) || Notification.permission !== "granted") return;
        if (chatNotificationChannel) supabaseClient.removeChannel(chatNotificationChannel);
        const myUserId = currentSession.user.id;
        chatNotificationChannel = supabaseClient.channel("vanluc-notifications-" + myUserId)
          .on("postgres_changes", {event:"INSERT", schema:"public", table:"vanluc_messages"}, function(payload) {
            const message = payload.new;
            if (!message || message.sender_id === myUserId) return;
            const isViewingThisChat = activeChatId === message.conversation_id && !document.hidden;
            const isMedia = (message.body || "").startsWith("VANLUC_MEDIA:");
            const preview = isMedia ? "Te enviaron un archivo o una nota de voz." : (message.body || "Tienes un mensaje nuevo.").slice(0, 110);
            if (!document.hidden) {
              const oldToast = document.getElementById("vanlucIncomingToast"); if (oldToast) oldToast.remove();
              const toast = document.createElement("div"); toast.id = "vanlucIncomingToast"; toast.className = "chat-incoming-toast";
              const mark = document.createElement("strong"); mark.textContent = "YOOTUSHII";
              const copy = document.createElement("span"); copy.textContent = "Nuevo mensaje: " + preview;
              toast.append(mark, copy); document.body.appendChild(toast);
              window.setTimeout(function () { toast.remove(); }, 5500);
            } else if ("Notification" in window && Notification.permission === "granted") {
              try { new Notification("Nuevo mensaje · YootushiiApp", {body:preview,tag:"yootushii-" + message.conversation_id,icon:"./favicon.ico"}); }
              catch (error) { console.warn("No se pudo mostrar la notificación:", error); }
            }
            if (typeof chatLoadConversations === "function") chatLoadConversations();
          }).subscribe(function(status) {
            if (status === "SUBSCRIBED") chatUpdateNotificationStatus(chatTranslate("chat_runtime.notifications_active","Avisos activos en este dispositivo mientras YootushiiApp esté abierto."));
          });
      }
      if (chatEnableNotifications) chatEnableNotifications.addEventListener("click", chatRequestNotifications);

      function chatSetStatus(message) { if (chatStatus) chatStatus.textContent = message || ""; }
      function chatRequireSession() {
        if (!supabaseClient || !currentSession || !currentSession.user) {
          chatSetStatus(chatTranslate("chat_runtime.sign_in_required","Inicia sesión para usar YootushiiApp."));
          openAuth();
          return false;
        }
        return true;
      }
      function chatRenderMessage(message) {
        const bubble = document.createElement("div");
        bubble.className = "chat-bubble" + (message.sender_id === currentSession.user.id ? " mine" : "");
        bubble.dataset.messageId = message.id || "";
        const raw = message.body || "";
        const time = document.createElement("time");
        time.textContent = message.created_at ? new Date(message.created_at).toLocaleString("es-CO", {hour:"2-digit", minute:"2-digit", day:"2-digit", month:"short"}) : "";
        if (raw.startsWith("VANLUC_MEDIA:")) {
          let media = null;
          try { media = JSON.parse(raw.slice(13)); } catch (error) {}
          if (!media || !media.path || !["audio","image","video","document"].includes(media.kind)) {
            const fallback = document.createElement("div"); fallback.textContent = chatTranslate("chat_runtime.media_unavailable","Archivo multimedia no disponible."); bubble.append(fallback);
          } else {
            const loading = document.createElement("div"); loading.textContent = media.name || "Contenido multimedia"; bubble.append(loading);
            supabaseClient.storage.from("vanluc-chat-media").createSignedUrl(media.path, 3600).then(function(result) {
              if (result.error || !result.data || !result.data.signedUrl) { loading.textContent = chatTranslate("chat_runtime.media_load_failed","No se pudo cargar este archivo. Vuelve a abrir la conversación."); return; }
              loading.remove();
              let element;
              if (media.kind === "image") { element = document.createElement("img"); element.alt = media.name || "Fotografía compartida"; element.src = result.data.signedUrl; }
              else if (media.kind === "video") { element = document.createElement("video"); element.src = result.data.signedUrl; element.controls = true; element.playsInline = true; }
              else if (media.kind === "document") { element = document.createElement("a"); element.href = result.data.signedUrl; element.target = "_blank"; element.rel = "noopener"; element.download = media.name || "documento"; element.textContent = "▤  " + (media.name || "Abrir documento"); element.className = "chat-attachment-name"; }
              else {
                const card = document.createElement("div"); card.className = "chat-audio-card";
                element = document.createElement("audio"); element.src = result.data.signedUrl; element.preload = "metadata";
                const play = document.createElement("button"); play.type = "button"; play.className = "chat-audio-play"; play.textContent = "▶"; play.setAttribute("aria-label", chatTranslate("chat_runtime.play_voice_note","Reproducir nota de voz"));
                const meta = document.createElement("div"); meta.className = "chat-audio-meta";
                const name = document.createElement("span"); name.textContent = media.name || "Nota de voz";
                const state = document.createElement("small"); state.textContent = chatTranslate("chat_runtime.tap_to_play","Toca ▶ para escuchar");
                meta.append(name, state);
                const menu = document.createElement("details"); menu.className = "chat-audio-menu";
                const summary = document.createElement("summary"); summary.textContent = "⋮"; summary.setAttribute("aria-label", chatTranslate("chat_runtime.audio_more_options","Más opciones de audio"));
                const panel = document.createElement("div"); panel.className = "chat-audio-menu-panel";
                const download = document.createElement("a"); download.href = result.data.signedUrl; download.download = media.name || "nota-de-voz"; download.textContent = chatTranslate("chat_runtime.download_audio","Descargar audio");
                const open = document.createElement("a"); open.href = result.data.signedUrl; open.target = "_blank"; open.rel = "noopener"; open.textContent = chatTranslate("chat_runtime.open_audio","Abrir audio");
                panel.append(download, open); menu.append(summary, panel);
                play.addEventListener("click", async function () {
                  if (element.paused) {
                    document.querySelectorAll(".chat-bubble audio").forEach(function (other) { if (other !== element) other.pause(); });
                    try { await element.play(); } catch (error) { state.textContent = chatTranslate("chat_runtime.playback_failed","No se pudo reproducir. Intenta de nuevo."); }
                  } else element.pause();
                });
                element.addEventListener("play", function () { play.textContent = "Ⅱ"; play.setAttribute("aria-label", chatTranslate("chat_runtime.pause_voice_note","Pausar nota de voz")); state.textContent = chatTranslate("chat_runtime.playing","Reproduciendo…"); });
                element.addEventListener("pause", function () { play.textContent = "▶"; play.setAttribute("aria-label", chatTranslate("chat_runtime.play_voice_note","Reproducir nota de voz")); if (!element.ended) state.textContent = chatTranslate("chat_runtime.paused","Pausada"); });
                element.addEventListener("ended", function () { play.textContent = "▶"; state.textContent = chatTranslate("chat_runtime.voice_note_finished","Nota de voz finalizada"); });
                element.addEventListener("loadedmetadata", function () { const seconds = Math.floor(element.duration || 0); if (seconds) state.textContent = chatTranslate("chat_runtime.voice_note_label","Nota de voz") + " · " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"); });
                card.append(play, meta, menu, element); bubble.insertBefore(card, time);
              }
            }).catch(function() { loading.textContent = chatTranslate("chat_runtime.media_load_failed_generic","No se pudo cargar el archivo multimedia."); });
          }
        } else if(raw.startsWith("VANLUC_LOCATION:")||raw.startsWith("VANLUC_CONTACT:")||raw.startsWith("VANLUC_POLL:")||raw.startsWith("VANLUC_EVENT:")){
          let data={};try{data=JSON.parse(raw.slice(raw.indexOf(":")+1));}catch(e){}
          const card=document.createElement("div");card.className="chat-rich-card";
          if(raw.startsWith("VANLUC_LOCATION:")){const a=document.createElement("a");a.href=data.maps||"#";a.target="_blank";a.rel="noopener";a.textContent="⌖  Ver ubicación compartida en el mapa";card.append(a);}
          else if(raw.startsWith("VANLUC_CONTACT:")){const strong=document.createElement("strong");strong.textContent="♙  "+(data.name||"Contacto");card.append(strong);if(data.phone){const p=document.createElement("div");p.textContent="Teléfono: "+data.phone;card.append(p);}if(data.email){const p=document.createElement("div");p.textContent="Correo: "+data.email;card.append(p);}}
          else if(raw.startsWith("VANLUC_POLL:")){const strong=document.createElement("strong");strong.textContent="☷  "+(data.question||"Encuesta");card.append(strong);(data.options||[]).forEach(function(option){const p=document.createElement("div");p.textContent="• "+option;card.append(p);});const note=document.createElement("small");note.textContent="Encuesta compartida · votaciones aún no habilitadas";card.append(note);}
          else {const strong=document.createElement("strong");strong.textContent="▦  "+(data.title||"Evento");card.append(strong);[data.date,data.place].filter(Boolean).forEach(function(v){const p=document.createElement("div");p.textContent=v;card.append(p);});}
          bubble.append(card);
        } else {
          const body = document.createElement("div"); body.textContent = raw; bubble.append(body);
        }
        bubble.append(time);
        chatMessages.appendChild(bubble);
      }
      function chatClearStorageKey(conversationId){return "yootushii.chat.clearedAt."+currentSession.user.id+"."+conversationId;}
      function chatGetClearBefore(conversationId){
        try{return Number(localStorage.getItem(chatClearStorageKey(conversationId))||0)||0;}
        catch(error){console.warn("No se pudo leer el estado local del chat:",error);return 0;}
      }
      function chatShowEmptyState(message){
        const empty=document.createElement("p");empty.className="chat-empty";empty.textContent=message;chatMessages.appendChild(empty);
      }
      function chatClearConversationForDevice(){
        if(!activeChatId||!currentSession?.user){chatShowActionDialog("Abre una conversación","Selecciona primero el chat que quieres vaciar.");return;}
        const confirmed=window.confirm("¿Vaciar esta conversación en este dispositivo? Los mensajes dejarán de mostrarse aquí, pero no se borrarán de la cuenta ni del teléfono de la otra persona. Los mensajes nuevos seguirán apareciendo.");
        if(!confirmed)return;
        try{
          localStorage.setItem(chatClearStorageKey(activeChatId),String(Date.now()));
          chatMessages.replaceChildren();
          chatShowEmptyState("Has vaciado esta conversación en este dispositivo. Los mensajes nuevos aparecerán aquí.");
          chatMessages.scrollTop=chatMessages.scrollHeight;
          chatSetStatus("Chat vaciado solo en este dispositivo.");
        }catch(error){chatShowActionDialog("No se pudo vaciar el chat","El navegador no permitió guardar este cambio local. Revisa el espacio y los permisos del sitio.");}
      }
      async function chatLoadMessages(conversationId) {
        const token = ++chatLoadToken;
        const result = await supabaseClient.from("vanluc_messages").select("id,conversation_id,sender_id,body,created_at").eq("conversation_id", conversationId).order("created_at", {ascending:true}).limit(100);
        if (token !== chatLoadToken || activeChatId !== conversationId) return;
        if (result.error) { chatSetStatus(chatTranslate("chat_runtime.messages_load_failed","No se pudieron cargar los mensajes: ")+result.error.message); return; }
        const clearBefore=chatGetClearBefore(conversationId);
        const visibleMessages=(result.data||[]).filter(message=>new Date(message.created_at||0).getTime()>clearBefore);
        chatMessages.replaceChildren();
        if (!visibleMessages.length) {
          chatShowEmptyState(clearBefore?"Has vaciado esta conversación en este dispositivo. Los mensajes nuevos aparecerán aquí.":chatTranslate("chat_runtime.first_message_prompt","Esta conversación está lista. ¡Envía el primer mensaje!"));
        } else visibleMessages.forEach(chatRenderMessage);
        chatMessages.scrollTop = chatMessages.scrollHeight;
      }
      const chatSectionElement = document.getElementById("chatSection");
      const chatBackButton = document.getElementById("chatBackButton");
      const chatAudioCallButton = document.getElementById("chatAudioCallButton");
      const chatVideoCallButton = document.getElementById("chatVideoCallButton");
      const chatMoreButton = document.getElementById("chatMoreButton");
      const chatActiveName = document.getElementById("chatActiveName");
      if (chatBackButton) chatBackButton.addEventListener("click", async function () {
        chatSectionElement.classList.remove("chat-in-conversation");
        document.querySelector("#chatSection .chat-conversation")?.setAttribute("hidden","");
        if (activeChatChannel) { await supabaseClient.removeChannel(activeChatChannel); activeChatChannel = null; }
        activeChatId = null;
        chatComposeInput.disabled = true; chatSendButton.disabled = true;
        [chatAttachButton, chatEmojiButton].forEach(function(button){if(button)button.disabled=true;});
        await chatLoadConversations();
      });
      function chatShowActionDialog(title, message) {
        let modal = document.getElementById("vanlucChatActionDialog");
        if (!modal) {
          modal = document.createElement("div");
          modal.id = "vanlucChatActionDialog";
          modal.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,5,14,.78);backdrop-filter:blur(10px)";
          modal.innerHTML = '<div style="width:min(100%,360px);padding:22px;border:1px solid #287ac0;border-radius:20px;background:linear-gradient(145deg,#122b48,#07111f);box-shadow:0 18px 60px #000b;color:#fff"><div style="color:#F2A900;font-size:11px;letter-spacing:2px;margin-bottom:10px">YOOTUSHII CONNECT</div><h3 id="vanlucChatDialogTitle" style="margin:0 0 10px;font-size:18px"></h3><p id="vanlucChatDialogMessage" style="margin:0 0 20px;color:#b8cce0;font-size:13px;line-height:1.6"></p><button id="vanlucChatDialogClose" type="button" style="width:100%;padding:13px;border:0;border-radius:12px;background:#F2A900;color:#080b10;font-weight:800">'+chatTranslate("dialogs.understood","ENTENDIDO")+'</button></div>' ;
          document.body.appendChild(modal);
          modal.addEventListener("click", function(e){ if(e.target===modal) modal.remove(); });
          modal.querySelector("#vanlucChatDialogClose").addEventListener("click", function(){modal.remove();});
        }
        modal.querySelector("#vanlucChatDialogTitle").textContent=title;
        modal.querySelector("#vanlucChatDialogMessage").textContent=message;
      }
      // VANLUC CONNECT: señalización y medios en tiempo real mediante WebRTC + Supabase.
      let vanlucCallChannel = null;
      let vanlucCallChannelStarting = false;
      let vanlucCall = null;
      let vanlucPendingCandidates = [];
      let vanlucEarlyIceSignals = new Map();
      let vanlucOutgoingCandidates = [];
      let vanlucIceReady = false;
      let vanlucCallBusy = false;
      let vanlucCallEnding = false;
      let vanlucIncomingOfferId = null;
      let vanlucRingAudioContext = null;
      let vanlucRingTimer = null;

      function vanlucStopRingback() {
        if (vanlucRingTimer) { clearInterval(vanlucRingTimer); vanlucRingTimer = null; }
        const context = vanlucRingAudioContext;
        vanlucRingAudioContext = null;
        if (context && context.state !== "closed") context.close().catch(function () {});
      }
      function vanlucStartRingback() {
        vanlucStopRingback();
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) return;
          const context = new AudioContextClass();
          vanlucRingAudioContext = context;
          const beep = function () {
            if (vanlucRingAudioContext !== context || context.state === "closed") return;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            const now = context.currentTime;
            oscillator.type = "sine";
            oscillator.frequency.setValueAtTime(425, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(0.075, now + 0.045);
            gain.gain.setValueAtTime(0.075, now + 0.72);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.start(now);
            oscillator.stop(now + 0.84);
          };
          context.resume().then(function () {
            if (vanlucRingAudioContext !== context) return;
            beep();
            vanlucRingTimer = setInterval(beep, 3000);
          }).catch(function () { vanlucStopRingback(); });
        } catch (error) {
          console.warn("No se pudo iniciar el tono de llamada:", error);
          vanlucStopRingback();
        }
      }

      function vanlucCallStatus(message) {
        const node = document.getElementById("vanlucCallStatus");
        if (node) node.textContent = message || "";
      }
      function vanlucCallOverlay() {
        let root=document.getElementById("vanlucCallOverlay");
        if(root)return root;
        root=document.createElement("div");root.id="vanlucCallOverlay";root.className="vanluc-call-overlay";
        root.innerHTML='<div class="vanluc-call-top"><b>YOOTUSHII <span>CONNECT</span></b><span id="vanlucCallMode">'+chatTranslate("calls.call_label","LLAMADA")+'</span><div class="vanluc-call-top-actions"><button id="vanlucCallMuteTop" type="button" aria-label="Silenciar micrófono" title="Micrófono">🎙</button><button id="vanlucCallCameraTop" type="button" aria-label="Apagar cámara" title="Cámara">▣</button><button id="vanlucCallSwitchTop" type="button" aria-label="Cambiar cámara" title="Cambiar cámara"><span aria-hidden="true">↻</span><small>CAMBIAR</small></button><button id="vanlucCallSpeakerTop" type="button" aria-label="Altavoz" title="Audio">🔊</button><button id="vanlucCallHangupTop" type="button" aria-label="Colgar" title="Colgar">✕</button></div></div><div class="vanluc-call-stage"><h2 id="vanlucCallName">Usuario Yootushii</h2><p id="vanlucCallStatus">Conectando…</p><div id="vanlucCallVideos" class="vanluc-call-videos"><div id="vanlucRemotePlaceholder" class="vanluc-call-remote-placeholder"><div id="vanlucRemoteAvatar"></div><strong id="vanlucRemotePlaceholderName">Contacto</strong></div><video id="vanlucRemoteVideo" autoplay playsinline></video><video id="vanlucLocalVideo" autoplay muted playsinline></video></div></div><div id="vanlucCallIncomingActions" class="vanluc-call-incoming"><button id="vanlucCallAccept" type="button">✓ '+chatTranslate("calls.accept","ACEPTAR")+'</button><button id="vanlucCallReject" type="button">✕ '+chatTranslate("calls.reject","RECHAZAR")+'</button></div>';
        document.body.appendChild(root);
        root.querySelector("#vanlucCallHangupTop").addEventListener("click",()=>vanlucEndCall(true));
        root.querySelector("#vanlucCallMuteTop").addEventListener("click",function(){if(!vanlucCall||!vanlucCall.localStream)return;const tracks=vanlucCall.localStream.getAudioTracks();if(!tracks.length)return;const enabled=!tracks[0].enabled;tracks.forEach(t=>t.enabled=enabled);this.classList.toggle("is-off",!enabled);});
        root.querySelector("#vanlucCallCameraTop").addEventListener("click",function(){if(!vanlucCall||!vanlucCall.localStream)return;const tracks=vanlucCall.localStream.getVideoTracks();if(!tracks.length)return;const enabled=!tracks[0].enabled;tracks.forEach(t=>t.enabled=enabled);this.classList.toggle("is-off",!enabled);});
        root.querySelector("#vanlucCallSwitchTop").addEventListener("click",vanlucSwitchCamera);
        root.querySelector("#vanlucCallSpeakerTop").addEventListener("click",function(){const audio=document.getElementById("vanlucRemoteAudio");const video=document.getElementById("vanlucRemoteVideo");const media=audio&&audio.srcObject?audio:video;if(!media)return;media.muted=!media.muted;this.classList.toggle("is-off",media.muted);this.setAttribute("aria-pressed",String(media.muted));this.setAttribute("aria-label",media.muted?"Activar audio remoto":"Silenciar audio remoto");});

        root.querySelector("#vanlucCallAccept").addEventListener("click",vanlucAcceptIncoming);
        root.querySelector("#vanlucCallReject").addEventListener("click",vanlucRejectIncoming);
        const stage=root.querySelector("#vanlucCallVideos");
        root.querySelector("#vanlucLocalVideo").addEventListener("click",function(){stage.classList.toggle("local-large");});
        root.querySelector("#vanlucRemoteVideo").addEventListener("click",function(){stage.classList.remove("local-large");});
        return root;
      }
      function vanlucSwapVideoViews(){const stage=document.getElementById("vanlucCallVideos");if(stage)stage.classList.toggle("local-large");}
      function vanlucApplyLocalMirror(){const local=document.getElementById("vanlucLocalVideo");if(local)local.classList.toggle("is-mirrored",!!vanlucCall&&(vanlucCall.cameraFacing||"user")==="user");}
      async function vanlucSwitchCamera(){
        const call=vanlucCall;
        if(!call||!call.localStream||call.mode!=="video"||call.cameraSwitching)return;
        const oldTrack=call.localStream.getVideoTracks()[0];if(!oldTrack)return;
        const oldFacing=call.cameraFacing||"user";
        const nextFacing=oldFacing==="user"?"environment":"user";
        const sender=call.pc&&call.pc.getSenders().find(item=>item.track&&item.track.kind==="video");
        const local=document.getElementById("vanlucLocalVideo");
        call.cameraSwitching=true;
        // Android browsers often cannot open the second camera while the first is still active.
        // Release the current hardware track before requesting the opposite-facing camera.
        call.localStream.removeTrack(oldTrack);
        oldTrack.stop();
        try{
          let fresh;
          try{
            fresh=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:nextFacing},width:{ideal:1280},height:{ideal:720}},audio:false});
          }catch(firstError){
            // If the new camera cannot start, restore the previous facing mode so the call keeps its preview.
            let restored;
            try{
              restored=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:oldFacing},width:{ideal:1280},height:{ideal:720}},audio:false});
            }catch(restoreError){
              throw new Error(firstError.message+"; tampoco se pudo recuperar la cámara anterior: "+restoreError.message);
            }
            const restoredTrack=restored.getVideoTracks()[0];
            if(!restoredTrack){restored.getTracks().forEach(track=>track.stop());throw firstError;}
            call.localStream.addTrack(restoredTrack);
            if(sender)await sender.replaceTrack(restoredTrack);
            call.cameraFacing=oldFacing;
            if(local){local.srcObject=call.localStream;local.play().catch(()=>{});}vanlucApplyLocalMirror();
            throw new Error(firstError.message+" (se recuperó la cámara anterior).");
          }
          const nextTrack=fresh.getVideoTracks()[0];
          if(!nextTrack){fresh.getTracks().forEach(track=>track.stop());throw new Error("El dispositivo no entregó una pista de video.");}
          if(sender)await sender.replaceTrack(nextTrack);
          call.localStream.addTrack(nextTrack);
          call.cameraFacing=nextFacing;
          if(local){local.srcObject=call.localStream;local.play().catch(()=>{});}vanlucApplyLocalMirror();
        }catch(error){
          vanlucCallStatus(chatTranslate("calls.camera_switch_failed","No se pudo cambiar la cámara: ")+error.message);
        }finally{
          call.cameraSwitching=false;
        }
      }
      async function vanlucGetPeerProfile(userId){
        try{
          const result=await supabaseClient.from("profiles").select("display_name,avatar_url").eq("user_id",userId).maybeSingle();
          if(result.error)throw result.error;
          return result.data||{};
        }catch(error){console.warn("No se pudo cargar el perfil del contacto:",error);return {};}
      }
      function vanlucCallShow(name,mode,status,incoming,avatarUrl){
        const root=vanlucCallOverlay();root.style.position="fixed";root.style.inset="0";root.style.width="100vw";root.style.height="100vh";root.style.height="100dvh";root.style.minHeight="100dvh";root.style.maxHeight="none";root.style.zIndex="2147483647";root.style.display="flex";root.dataset.callMode=mode;root.classList.toggle("video-call",mode==="video");root.classList.toggle("audio-only",mode!=="video");
        root.querySelector("#vanlucCallName").textContent=name||chatTranslate("calls.default_contact","Usuario Yootushii");
        root.querySelector("#vanlucCallMode").textContent=mode==="video"?chatTranslate("calls.video_call","VIDEOLLAMADA"):chatTranslate("calls.audio_call","LLAMADA DE VOZ");
        const placeholder=root.querySelector("#vanlucRemotePlaceholder");
        const avatar=root.querySelector("#vanlucRemoteAvatar");
        root.querySelector("#vanlucRemotePlaceholderName").textContent=name||chatTranslate("calls.default_contact","Usuario Yootushii");
        avatar.replaceChildren();
        if(avatarUrl){const photo=document.createElement("img");photo.src=avatarUrl;photo.alt=chatTranslate("calls.profile_photo","Foto de perfil");photo.onerror=function(){photo.remove();avatar.textContent=(name||"V").trim().charAt(0).toUpperCase();};avatar.appendChild(photo);}
        else avatar.textContent=(name||"V").trim().charAt(0).toUpperCase();
        placeholder.style.display=mode==="video"?"flex":"none";
        root.querySelector("#vanlucCallVideos").style.display=mode==="video"?"block":"none";
        root.querySelector("#vanlucCallIncomingActions").style.display=incoming?"flex":"none";
        root.querySelector("#vanlucCallHangupTop").style.display=incoming?"none":"grid";
        root.querySelector("#vanlucCallMuteTop").style.display=incoming?"none":"grid";
        root.querySelector("#vanlucCallCameraTop").style.display=mode==="video"&&!incoming?"grid":"none";
        root.querySelector("#vanlucCallSwitchTop").style.display=mode==="video"&&!incoming?"grid":"none";
      }
      function vanlucCallHide() {
        const root=document.getElementById("vanlucCallOverlay");
        if(root)root.remove();
      }
      async function vanlucSendSignal(type, payload) {
        if(!vanlucCall || !currentSession) throw new Error(chatTranslate("calls.no_active_call","No hay una llamada activa."));
        const result=await supabaseClient.from("vanluc_call_signals").insert({
          call_id:vanlucCall.id,conversation_id:vanlucCall.conversationId,
          sender_id:currentSession.user.id,recipient_id:vanlucCall.peerId,
          signal_type:type,payload:payload||{}
        });
        if(result.error)throw result.error;
      }
      async function vanlucCreatePeerConnection() {
        const pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun.cloudflare.com:3478"}]});
        vanlucCall.pc=pc;
        pc.onicecandidate=function(event){
          if(!event.candidate || !vanlucCall)return;
          const candidate=event.candidate.toJSON();
          if(!vanlucIceReady){vanlucOutgoingCandidates.push(candidate);return;}
          vanlucSendSignal("ice",candidate).catch(function(error){vanlucCallStatus("No se pudo enviar la conexión: "+error.message);});
        };
        const remoteAudioStream=new MediaStream();
        const remoteVideoStream=new MediaStream();
        pc.ontrack=function(event){
          const track=event.track;
          if(!track)return;
          const targetStream=track.kind==="audio"?remoteAudioStream:remoteVideoStream;
          if(!targetStream.getTracks().some(item=>item.id===track.id))targetStream.addTrack(track);
          if(track.kind==="audio"){
            let audio=document.getElementById("vanlucRemoteAudio");
            if(!audio){audio=document.createElement("audio");audio.id="vanlucRemoteAudio";audio.autoplay=true;audio.playsInline=true;audio.setAttribute("playsinline","");document.body.appendChild(audio);}
            audio.srcObject=remoteAudioStream;
            audio.muted=false;
            audio.play().catch(function(error){console.warn("El navegador requiere interacción para reproducir el audio remoto:",error);vanlucCallStatus("Toca la pantalla para activar el audio de la llamada.");});
          }else if(vanlucCall && vanlucCall.mode==="video"){
            const remoteVideo=document.getElementById("vanlucRemoteVideo");
            if(remoteVideo){
              remoteVideo.muted=true;
              remoteVideo.srcObject=remoteVideoStream;
              remoteVideo.play().catch(function(){});
              const placeholder=document.getElementById("vanlucRemotePlaceholder");
              if(placeholder)placeholder.style.display="none";
              track.addEventListener("unmute",function(){const p=document.getElementById("vanlucRemotePlaceholder");if(p)p.style.display="none";});
              track.addEventListener("mute",function(){const p=document.getElementById("vanlucRemotePlaceholder");if(p)p.style.display="flex";});
            }
          }
          vanlucStopRingback();
        };
        pc.onconnectionstatechange=function(){
          if(!vanlucCall)return;
          if(pc.connectionState==="connected"){vanlucStopRingback();vanlucCallStatus(chatTranslate("calls.connected","Conexión establecida. Disfruta la llamada."));}
          if(pc.connectionState==="failed")vanlucCallStatus(chatTranslate("calls.connection_failed","No se pudo conectar. La red puede necesitar un servidor TURN."));
          if(pc.connectionState==="disconnected")vanlucCallStatus(chatTranslate("calls.connection_interrupted","Conexión interrumpida. Intentando recuperar…"));
        };
        if(vanlucCall && vanlucCall.localStream)vanlucCall.localStream.getTracks().forEach(function(track){pc.addTrack(track,vanlucCall.localStream);});
        return pc;
      }
      async function vanlucApplyQueuedCandidates() {
        if(!vanlucCall || !vanlucCall.pc || !vanlucCall.pc.remoteDescription)return;
        const queued=vanlucPendingCandidates.splice(0);
        for(const candidate of queued){try{await vanlucCall.pc.addIceCandidate(new RTCIceCandidate(candidate));}catch(error){console.warn("ICE pendiente:",error);}}
      }
      async function vanlucFlushOutgoingCandidates() {
        vanlucIceReady=true;
        const queued=vanlucOutgoingCandidates.splice(0);
        for(const candidate of queued){if(vanlucCall)await vanlucSendSignal("ice",candidate);}
      }
      async function vanlucHandleSignal(signal) {
        if(!signal || !currentSession || signal.recipient_id!==currentSession.user.id)return;
        // ICE can arrive while the offer handler is still awaiting the peer/profile.
        // Keep those candidates by call id instead of dropping them before vanlucCall exists.
        if(signal.signal_type==="ice" && (!vanlucCall || signal.call_id!==vanlucCall.id)){
          const early=vanlucEarlyIceSignals.get(signal.call_id)||[];
          if(early.length<64)early.push(signal.payload);
          vanlucEarlyIceSignals.set(signal.call_id,early);
          while(vanlucEarlyIceSignals.size>8)vanlucEarlyIceSignals.delete(vanlucEarlyIceSignals.keys().next().value);
          return;
        }
        if(signal.signal_type==="offer"){
          if(vanlucCallBusy || vanlucCall){
            if(vanlucCallBusy && vanlucIncomingOfferId===signal.call_id)return;
            const busyResult=await supabaseClient.from("vanluc_call_signals").insert({
              call_id:signal.call_id,conversation_id:signal.conversation_id,
              sender_id:currentSession.user.id,recipient_id:signal.sender_id,
              signal_type:"busy",payload:{}
            });
            if(busyResult.error)throw busyResult.error;
            return;
          }
          // Reserve the incoming-call slot before any network/profile await so duplicate
          // offers cannot race and open two incoming-call screens.
          vanlucCallBusy=true;
          vanlucIncomingOfferId=signal.call_id;
          vanlucStartRingback();
          try{
            const peer=await supabaseClient.rpc("vanluc_get_chat_peer",{p_conversation_id:signal.conversation_id});
            if(peer.error || peer.data!==signal.sender_id){vanlucIncomingOfferId=null;vanlucCallBusy=false;return;}
            const profile=await vanlucGetPeerProfile(signal.sender_id);
            const incomingName=profile.display_name||"Contacto Yootushii";
            if(document.getElementById("chatSection")?.hidden){document.getElementById("chatTabButton")?.click();}
            await chatOpenConversation(signal.conversation_id,incomingName);
            vanlucCall={id:signal.call_id,conversationId:signal.conversation_id,peerId:signal.sender_id,peerName:incomingName,peerAvatarUrl:profile.avatar_url||"",mode:(signal.payload&&signal.payload.mode)==="video"?"video":"audio",incomingOffer:signal.payload&&signal.payload.description};
            vanlucPendingCandidates=vanlucEarlyIceSignals.get(signal.call_id)||[];
            vanlucEarlyIceSignals.delete(signal.call_id);
            vanlucCallShow(vanlucCall.peerName,vanlucCall.mode,chatTranslate("calls.incoming","Te están llamando por YootushiiApp."),true,vanlucCall.peerAvatarUrl);
          }catch(error){
            vanlucIncomingOfferId=null;
            vanlucCallBusy=false;
            throw error;
          }
          return;
        }
        if(!vanlucCall || signal.call_id!==vanlucCall.id || signal.sender_id!==vanlucCall.peerId)return;
        if(signal.signal_type==="reject" || signal.signal_type==="busy"){
          vanlucStopRingback();
          vanlucCallStatus(signal.signal_type==="busy"?chatTranslate("calls.peer_busy","La persona está ocupada."):chatTranslate("calls.rejected","La llamada fue rechazada."));
          setTimeout(function(){vanlucEndCall(false);},1300);return;
        }
        if(signal.signal_type==="hangup"){
          vanlucStopRingback();vanlucCallStatus(chatTranslate("calls.peer_ended","La otra persona terminó la llamada."));setTimeout(function(){vanlucEndCall(false);},900);return;}
        if(signal.signal_type==="answer" && vanlucCall.pc){
          vanlucStopRingback();
          await vanlucCall.pc.setRemoteDescription(new RTCSessionDescription(signal.payload.description));
          await vanlucApplyQueuedCandidates();
        }
        if(signal.signal_type==="ice"){
          if(vanlucCall.pc && vanlucCall.pc.remoteDescription){
            try{await vanlucCall.pc.addIceCandidate(new RTCIceCandidate(signal.payload));}catch(error){console.warn("No se pudo añadir ICE:",error);}
          }else vanlucPendingCandidates.push(signal.payload);
        }
      }
      function vanlucStartCallSignalListener() {
        if(!supabaseClient || !currentSession || !currentSession.user || vanlucCallChannelStarting)return;
        vanlucCallChannelStarting=true;
        const previous=vanlucCallChannel;
        vanlucCallChannel=null;
        const uid=currentSession.user.id;
        const start=function(){
          vanlucCallChannel=supabaseClient.channel("vanluc-call-signals-"+uid)
            .on("postgres_changes",{event:"INSERT",schema:"public",table:"vanluc_call_signals",filter:"recipient_id=eq."+uid},function(payload){
              vanlucHandleSignal(payload.new).catch(function(error){console.error("Señal de llamada:",error);chatShowActionDialog(chatTranslate("calls.dialog_title","YOOTUSHII · LLAMADAS"),error.message||chatTranslate("calls.process_failed","No se pudo procesar la llamada."));});
            }).subscribe(function(status){
              if(status==="SUBSCRIBED")console.info("Yootushii: señalización de llamadas conectada.");
              if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Yootushii: señalización de llamadas interrumpida ("+status+"). Se intentará recuperar al volver la conexión.");
            });
          vanlucCallChannelStarting=false;
        };
        if(previous)supabaseClient.removeChannel(previous).then(start).catch(function(error){console.warn("No se pudo reemplazar el canal de llamadas:",error);start();});
        else start();
      }
      window.addEventListener("online",function(){
        if(currentSession && currentSession.user){
          console.info("Yootushii: conexión recuperada; reactivando señalización de llamadas.");
          vanlucStartCallSignalListener();
        }
      });
      async function vanlucBeginCall(mode) {
        if(!chatRequireSession())return;
        if(!activeChatId){chatShowActionDialog(chatTranslate("calls.open_chat_title","Abre una conversación"),chatTranslate("calls.open_chat_message","Para llamar, primero entra al chat de la persona."));return;}
        if(vanlucCallBusy || vanlucCall){chatShowActionDialog(chatTranslate("calls.in_progress_title","Llamada en curso"),chatTranslate("calls.in_progress_message","Ya existe una llamada activa en este dispositivo."));return;}
        if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection){
          chatShowActionDialog(chatTranslate("calls.unsupported_title","Dispositivo no compatible"),chatTranslate("calls.unsupported_message","Este navegador no permite acceder a cámara/micrófono o no admite WebRTC. Abre YootushiiApp desde Chrome actualizado y mediante HTTPS."));return;
        }
        vanlucCallBusy=true;
        vanlucStartRingback();
        try{
          const peer=await supabaseClient.rpc("vanluc_get_chat_peer",{p_conversation_id:activeChatId});
          if(peer.error)throw peer.error;
          const profile=await vanlucGetPeerProfile(peer.data);
          vanlucCall={id:crypto.randomUUID(),conversationId:activeChatId,peerId:peer.data,peerName:profile.display_name||activeChatTitle||"Contacto Yootushii",peerAvatarUrl:profile.avatar_url||"",mode:mode,cameraFacing:"user",localStream:null,pc:null};
          vanlucCallShow(vanlucCall.peerName,mode,chatTranslate("calls.permission_prefix","Solicitando permiso de ")+(mode==="video"?chatTranslate("calls.camera_and_microphone","cámara y micrófono…"):chatTranslate("calls.microphone","micrófono…")),false,vanlucCall.peerAvatarUrl);
          vanlucCall.localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:mode==="video"?{facingMode:{ideal:"user"},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}:false});
          if(mode==="video"){
            const local=document.getElementById("vanlucLocalVideo");
            if(local){local.srcObject=vanlucCall.localStream;local.play().catch(function(){});}vanlucApplyLocalMirror();
          }
          const pc=await vanlucCreatePeerConnection();
          const offer=await pc.createOffer();
          await pc.setLocalDescription(offer);
          await vanlucSendSignal("offer",{mode:mode,description:pc.localDescription.toJSON()});
          await vanlucFlushOutgoingCandidates();
          vanlucCallStatus(chatTranslate("calls.calling_prefix","Llamando a ")+activeChatTitle+chatTranslate("calls.calling_suffix","… Esperando respuesta."));
        }catch(error){
          vanlucStopRingback();
          await vanlucEndCall(false);
          chatShowActionDialog(chatTranslate("calls.start_failed_title","No se pudo iniciar la llamada"),error.message||chatTranslate("calls.permission_help","Revisa los permisos de cámara y micrófono."));
        }
      }
      async function vanlucAcceptIncoming() {
        if(!vanlucCall || !vanlucCall.incomingOffer)return;
        vanlucStopRingback();
        const call=vanlucCall;
        try{
          vanlucCallBusy=true;
          vanlucCallShow(call.peerName||chatTranslate("calls.connecting","Conectando…"),call.mode,chatTranslate("calls.permission_prefix","Solicitando permiso de ")+(call.mode==="video"?chatTranslate("calls.camera_and_microphone","cámara y micrófono…"):chatTranslate("calls.microphone","micrófono…")),false,call.peerAvatarUrl);
          call.localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:call.mode==="video"?{facingMode:{ideal:"user"},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}:false});
          call.cameraFacing="user";
          if(call.mode==="video"){
            const local=document.getElementById("vanlucLocalVideo");
            if(local){local.srcObject=call.localStream;local.play().catch(function(){});}vanlucApplyLocalMirror();
          }
          const pc=await vanlucCreatePeerConnection();
          await pc.setRemoteDescription(new RTCSessionDescription(call.incomingOffer));
          await vanlucApplyQueuedCandidates();
          const answer=await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await vanlucSendSignal("answer",{description:pc.localDescription.toJSON()});
          await vanlucFlushOutgoingCandidates();
          vanlucCallStatus(chatTranslate("calls.connecting_peer","Conectando con la otra persona…"));
        }catch(error){
          chatShowActionDialog(chatTranslate("calls.accept_failed_title","No se pudo aceptar"),error.message||chatTranslate("calls.device_permission_help","Revisa los permisos del dispositivo."));
          await vanlucEndCall(true);
        }
      }
      async function vanlucRejectIncoming() {
        if(!vanlucCall)return;
        vanlucStopRingback();
        try{await vanlucSendSignal("reject",{});}catch(error){console.warn(error);}
        await vanlucEndCall(false);
      }
      async function vanlucEndCall(notifyPeer) {
        if(vanlucCallEnding)return;
        vanlucCallEnding=true;
        vanlucCallBusy=true;
        vanlucStopRingback();
        const call=vanlucCall;
        vanlucPendingCandidates=[];vanlucEarlyIceSignals.clear();vanlucOutgoingCandidates=[];vanlucIceReady=false;
        try{
          if(call && notifyPeer && currentSession){
            const result=await supabaseClient.from("vanluc_call_signals").insert({
              call_id:call.id,conversation_id:call.conversationId,
              sender_id:currentSession.user.id,recipient_id:call.peerId,
              signal_type:"hangup",payload:{}
            });
            if(result.error)throw result.error;
          }
        }catch(error){console.warn("No se pudo notificar el fin de la llamada:",error);}
        finally{
          if(call && call.pc){call.pc.onicecandidate=null;call.pc.ontrack=null;call.pc.close();}
          if(call && call.localStream)call.localStream.getTracks().forEach(function(track){track.stop();});
          const audio=document.getElementById("vanlucRemoteAudio");if(audio){audio.pause();audio.srcObject=null;audio.remove();}
          if(vanlucCall===call)vanlucCall=null;
          vanlucCallBusy=false;
          vanlucIncomingOfferId=null;
          vanlucCallEnding=false;
          vanlucCallHide();
        }
      }

      if (chatAudioCallButton) chatAudioCallButton.addEventListener("click", function(){vanlucBeginCall("audio");});
      if (chatVideoCallButton) chatVideoCallButton.addEventListener("click", function(){vanlucBeginCall("video");});
      window.YootushiiGetActiveCallTarget = function () {
        return activeChatId ? (activeChatTitle || (chatActiveName && chatActiveName.textContent) || "Contacto Yootushii") : "";
      };
      window.YootushiiStartCall = function (mode) {
        if (mode !== "audio" && mode !== "video") return;
        return vanlucBeginCall(mode);
      };
      // Receptor permanente de llamadas entrantes mientras la sesión esté autenticada.
      vanlucStartCallSignalListener();


      function chatRoomPreferences(){try{return JSON.parse(localStorage.getItem("yootushiiChatRoomPreferences")||"{}");}catch(e){return {};}}
      function chatApplyRoomSettings(){
        const p=chatRoomPreferences(),font=p.font||"Arial, Helvetica, sans-serif",size=p.size||"15",bg=p.background||"#0b1d2c",accent=p.accent||"#F2A900",wall=p.wallpaper||"guajira";
        chatMessages.style.setProperty("--vanluc-chat-font",font);chatMessages.style.setProperty("--vanluc-chat-size",size+"px");chatMessages.style.setProperty("--vanluc-chat-bg",bg);chatMessages.style.setProperty("--vanluc-chat-accent",accent);chatMessages.dataset.wallpaper=wall;
        const conversation=document.querySelector("#chatSection .chat-conversation");if(conversation)conversation.style.background=bg;
      }
      function chatShowRoomSettings(){
        const tr=(key,fallback)=>window.YootushiiI18n?.t(key)||fallback;
        let modal=document.getElementById("vanlucRoomSettings");if(modal){modal.remove();return;}
        const p=chatRoomPreferences();modal=document.createElement("div");modal.id="vanlucRoomSettings";
        modal.style.cssText="position:fixed;inset:0;z-index:800;display:flex;align-items:center;justify-content:center;padding:14px;background:#000c;backdrop-filter:blur(10px);overflow:auto";
        modal.innerHTML=`<div style="width:min(100%,390px);max-height:92dvh;overflow:auto;padding:18px;border:1px solid #287ac0;border-radius:18px;background:linear-gradient(145deg,#122943,#07111f);color:#fff;box-shadow:0 18px 50px #000b">
        <h3 style="margin:0 0 5px;color:#F2A900">${tr("room.title","ESTILO DE TU CHAT")}</h3><p style="margin:0 0 14px;color:#a9c9e9;font-size:12px">${tr("room.description","Personaliza tu sala con los colores de YootushiiApp.")}</p>
        <label style="display:block;margin:12px 0 7px;font-weight:800">${tr("room.wallpaper_label","DISEÑO DEL FONDO")}</label>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px" id="vanlucWallpaperChoices"><button type="button" data-wall="signature" class="vl-wall-choice">${tr("room.wall_terracotta","✦ Terracota")}</button><button type="button" data-wall="soundwave" class="vl-wall-choice">${tr("room.wall_dunes","〰 Dunas")}</button><button type="button" data-wall="aurora" class="vl-wall-choice">${tr("room.wall_sun","☀ Sol guajiro")}</button><button type="button" data-wall="guajira" class="vl-wall-choice">${tr("room.wall_guajira","🌵 Paisaje de La Guajira")}</button><button type="button" data-wall="orbit" class="vl-wall-choice">${tr("room.wall_caribbean","≈ Mar Caribe")}</button></div>
        <label style="display:block;margin:14px 0 7px;font-weight:800">${tr("room.color_label","COLOR DEL DISEÑO")}</label>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px" id="vanlucRoomColors">
        <button type="button" class="vl-room-color" data-bg="#0b1d2c" data-accent="#F2A900" aria-label="${tr("room.color_black_yellow","Negro y amarillo")}" style="background:linear-gradient(135deg,#0b1d2c 50%,#F2A900 50%)"></button><button type="button" class="vl-room-color" data-bg="#10243a" data-accent="#0F4C81" aria-label="${tr("room.color_blue","Azul eléctrico")}" style="background:linear-gradient(135deg,#10243a 50%,#0F4C81 50%)"></button><button type="button" class="vl-room-color" data-bg="#24152f" data-accent="#c69aff" aria-label="${tr("room.color_violet","Violeta")}" style="background:linear-gradient(135deg,#24152f 50%,#c69aff 50%)"></button><button type="button" class="vl-room-color" data-bg="#202020" data-accent="#f4f4f4" aria-label="${tr("room.color_graphite","Grafito")}" style="background:linear-gradient(135deg,#202020 50%,#f4f4f4 50%)"></button><button type="button" class="vl-room-color" data-bg="#183027" data-accent="#71d6a2" aria-label="${tr("room.color_green","Verde profundo")}" style="background:linear-gradient(135deg,#183027 50%,#71d6a2 50%)"></button><button type="button" class="vl-room-color" data-bg="#321b19" data-accent="#D94E34" aria-label="${tr("room.color_copper","Cobre")}" style="background:linear-gradient(135deg,#321b19 50%,#D94E34 50%)"></button><button type="button" class="vl-room-color" data-bg="#20213b" data-accent="#9daaff" aria-label="${tr("room.color_indigo","Índigo")}" style="background:linear-gradient(135deg,#20213b 50%,#9daaff 50%)"></button><button type="button" class="vl-room-color" data-bg="#30251a" data-accent="#f3c77b" aria-label="${tr("room.color_amber","Ámbar")}" style="background:linear-gradient(135deg,#30251a 50%,#f3c77b 50%)"></div>
        <label style="display:block;margin:14px 0 7px;font-weight:800">${tr("room.font_label","TIPOGRAFÍA")}</label><select id="vanlucRoomFont" style="width:100%;padding:12px;border-radius:10px;background:#0a1728;color:#fff;border:1px solid #287ac0"><option value="Arial, Helvetica, sans-serif">${tr("room.font_arial","Arial · Limpia")}</option><option value="system-ui, sans-serif">${tr("room.font_system","Sistema · Moderna")}</option><option value="Verdana, Geneva, sans-serif">${tr("room.font_verdana","Verdana · Amplia")}</option><option value="Tahoma, Geneva, sans-serif">${tr("room.font_tahoma","Tahoma · Compacta")}</option><option value="Trebuchet MS, sans-serif">${tr("room.font_trebuchet","Trebuchet · Suave")}</option><option value="Georgia, serif">${tr("room.font_georgia","Georgia · Elegante")}</option><option value="Palatino Linotype, Book Antiqua, serif">${tr("room.font_palatino","Palatino · Editorial")}</option><option value="Times New Roman, serif">${tr("room.font_times","Times · Clásica")}</option><option value="Courier New, monospace">${tr("room.font_courier","Courier · Técnica")}</option><option value="Lucida Console, monospace">${tr("room.font_lucida","Lucida · Digital")}</option><option value="cursive">${tr("room.font_handwriting","Manuscrita · Sistema")}</option></select>
        <label style="display:block;margin:14px 0 7px;font-weight:800">${tr("room.size_label","TAMAÑO DE LETRA")}</label><select id="vanlucRoomSize" style="width:100%;padding:12px;border-radius:10px;background:#0a1728;color:#fff;border:1px solid #287ac0"><option value="11">11 px</option><option value="12">12 px</option><option value="13">13 px</option><option value="14">14 px</option><option value="15">${tr("room.size_normal","15 px · Normal")}</option><option value="16">16 px</option><option value="18">18 px</option><option value="20">20 px</option><option value="22">22 px</option><option value="24">24 px</option></select>
        <div class="vl-room-preview" id="vanlucRoomPreview"><div style="font-weight:900;color:#F2A900;letter-spacing:3px">YOOTUSHII</div><div id="vanlucRoomPreviewText" style="margin-top:6px">${tr("room.preview","Nuestra palabra nos conecta.")}</div></div>
        <div style="display:flex;gap:8px;margin-top:16px"><button id="vanlucRoomSave" type="button" style="flex:1;padding:13px;border:0;border-radius:10px;background:#F2A900;color:#080b10;font-weight:900">${tr("common.save_changes","GUARDAR CAMBIOS")}</button><button id="vanlucRoomCancel" type="button" style="padding:13px;border:1px solid #4a83b5;border-radius:10px;background:transparent;color:#fff">${tr("common.close","CERRAR")}</button></div></div>`;
        document.body.appendChild(modal);
        const font=modal.querySelector("#vanlucRoomFont"),size=modal.querySelector("#vanlucRoomSize"),preview=modal.querySelector("#vanlucRoomPreviewText"),previewBox=modal.querySelector("#vanlucRoomPreview");
        let background=p.background||"#0b1d2c",accent=p.accent||"#F2A900",wallpaper=p.wallpaper||"signature";
        font.value=p.font||"Arial, Helvetica, sans-serif";size.value=p.size||"15";
        const updatePreview=()=>{preview.style.fontFamily=font.value;preview.style.fontSize=size.value+"px";previewBox.style.background=background;previewBox.style.borderColor=accent;previewBox.style.boxShadow="0 0 22px "+accent+"22";};
        modal.querySelectorAll("[data-wall]").forEach(btn=>{btn.classList.toggle("selected",btn.dataset.wall===wallpaper);btn.addEventListener("click",()=>{wallpaper=btn.dataset.wall;modal.querySelectorAll("[data-wall]").forEach(b=>b.classList.toggle("selected",b===btn));});});
        modal.querySelectorAll("[data-bg]").forEach(btn=>{btn.setAttribute("aria-pressed",String(btn.dataset.bg===background));btn.addEventListener("click",()=>{background=btn.dataset.bg;accent=btn.dataset.accent;modal.querySelectorAll("[data-bg]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));updatePreview();});});
        font.addEventListener("change",updatePreview);size.addEventListener("change",updatePreview);updatePreview();
        modal.querySelector("#vanlucRoomSave").addEventListener("click",()=>{localStorage.setItem("yootushiiChatRoomPreferences",JSON.stringify({font:font.value,size:size.value,background,accent,wallpaper}));chatApplyRoomSettings();modal.remove();});
        modal.querySelector("#vanlucRoomCancel").addEventListener("click",()=>modal.remove());modal.addEventListener("click",e=>{if(e.target===modal)modal.remove();});
      }
      if (chatMoreButton) chatMoreButton.addEventListener("click", function () {
        let menu = document.getElementById("vanlucChatMoreMenu");
        if (menu) { if(menu.__dismissHandler)document.removeEventListener("click",menu.__dismissHandler,true); if(menu.__escapeHandler)document.removeEventListener("keydown",menu.__escapeHandler); menu.remove(); chatMoreButton.setAttribute("aria-expanded","false"); return; }
        menu = document.createElement("section");
        menu.id = "vanlucChatMoreMenu";
        menu.setAttribute("role","dialog");
        const tr=(key,fallback)=>window.YootushiiI18n?.t(key)||fallback;
        menu.setAttribute("aria-label",tr("menu.accessibility_label","Opciones de YootushiiApp"));
        menu.style.cssText = "position:fixed;z-index:950;top:calc(66px + env(safe-area-inset-top));right:10px;width:min(340px, calc(100vw - 20px));max-height:calc(100dvh - 92px);overflow:auto;padding:14px;border:1px solid rgba(242,169,0,.42);border-radius:20px;background:linear-gradient(155deg,#12314B,#071827 78%);box-shadow:0 18px 54px #000c;color:#FAF3E3";
        const style=document.createElement("style");
        style.textContent="#vanlucChatMoreMenu .yoo-menu-eyebrow{display:block;color:#F2A900;font-size:10px;font-weight:900;letter-spacing:2px;margin:2px 0 8px}#vanlucChatMoreMenu .yoo-menu-title{font-size:18px;font-weight:900;margin:0 0 12px}#vanlucChatMoreMenu .yoo-menu-list{display:grid;gap:7px}#vanlucChatMoreMenu .yoo-menu-icon svg{width:16px;height:16px;display:block;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}#vanlucChatMoreMenu button{width:100%;display:flex;align-items:center;gap:10px;text-align:left;padding:12px;border:1px solid #ffffff12;border-radius:12px;background:#ffffff09;color:#FAF3E3;font:inherit;font-size:13px;font-weight:750}#vanlucChatMoreMenu button:active{background:#D94E3433}#vanlucChatMoreMenu button .yoo-menu-icon{width:30px;height:30px;flex:0 0 30px;display:grid;place-items:center;border-radius:50%;background:#F2A90018;color:#F2A900}#vanlucChatMoreMenu button .yoo-menu-copy{display:grid;gap:2px}#vanlucChatMoreMenu button small{font-size:10px;font-weight:500;color:#a9c0cf}#vanlucChatMoreMenu .yoo-menu-back{margin-bottom:12px;border-color:#F2A90035;color:#F2A900}#vanlucChatMoreMenu .yoo-menu-foot{margin:12px 2px 0;color:#8fa9b9;font-size:10px;line-height:1.5}";
        menu.appendChild(style);
        const menuIconPaths={
          "☰":'<path d="M4 5.5h16v11H9l-5 3z"/><path d="M8 9h8M8 13h5"/>',
          "◈":'<path d="M12 3 20 7v5c0 4.5-3.2 7.7-8 9-4.8-1.3-8-4.5-8-9V7z"/><path d="m9 12 2 2 4-4"/>',
          "◎":'<circle cx="12" cy="8" r="3.2"/><path d="M5 20c.5-3.2 2.8-5 7-5s6.5 1.8 7 5"/>',
          "♧":'<path d="M18 9a6 6 0 0 0-12 0c0 7-2 7-2 8h16c0-1-2-1-2-8"/><path d="M10 21h4"/>',
          "文":'<circle cx="12" cy="12" r="9"/><path d="M3.5 9h17M3.5 15h17M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
          "✦":'<path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
          "⌕":'<circle cx="10.8" cy="10.8" r="6.5"/><path d="m16 16 4.5 4.5"/>',
          "↓":'<path d="M12 3v13M7 11l5 5 5-5M4 21h16"/>',
          "⊘":'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
          "◷":'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
          "＠":'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M15.5 12v2a2 2 0 0 0 4 0v-2"/>',
          "⌑":'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
          "☎":'<path d="M7 3.8 10 7l-2 2.2a14 14 0 0 0 6.8 6.8l2.2-2 3.2 3c.4.4.4 1 0 1.4l-1.7 1.7c-.7.7-1.7 1-2.7.7A18.5 18.5 0 0 1 3.2 9.1c-.3-1 0-2 .7-2.7l1.7-1.7c.4-.4 1-.4 1.4 0Z"/>',
          "⌘":'<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/><path d="M10 7h4M7 10v4M17 10v4M10 17h4"/>',
          "盾":'<path d="M12 3 20 6v6c0 4.2-3.1 7.3-8 9-4.9-1.7-8-4.8-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
          "↪":'<path d="M10 7 15 12l-5 5"/><path d="M15 12H4"/><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/>',
          "default":'<circle cx="12" cy="12" r="7"/>'
        };
        const menuIconSvg=(key)=>'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(menuIconPaths[key]||menuIconPaths.default)+'</svg>';
        const renderHome=()=>{
          menu.querySelector(".yoo-menu-content")?.remove();
          const content=document.createElement("div");content.className="yoo-menu-content";
          content.innerHTML='<span class="yoo-menu-eyebrow">YOOTUSHIIAPP · AJUSTES</span><h3 class="yoo-menu-title">'+tr("menu.home_title","¿Qué quieres hacer?")+'</h3><div class="yoo-menu-list"><button data-page="chat"><span class="yoo-menu-icon">☰</span><span class="yoo-menu-copy">'+tr("menu.chats","Chats y conversación")+'<small>'+tr("menu.chats_hint","Buscar mensajes y personalizar la sala")+'</small></span></button><button data-page="privacy"><span class="yoo-menu-icon">◈</span><span class="yoo-menu-copy">'+tr("menu.privacy","Privacidad")+'<small>'+tr("menu.privacy_hint","Controles de seguridad y mensajes")+'</small></span></button><button data-page="account"><span class="yoo-menu-icon">◎</span><span class="yoo-menu-copy">'+tr("menu.account","Cuenta")+'<small>'+tr("menu.account_hint","Identidad, acceso y sesión")+'</small></span></button><button data-page="notifications"><span class="yoo-menu-icon">♧</span><span class="yoo-menu-copy">'+tr("settings.notifications","Notificaciones")+'<small>'+tr("menu.notifications_hint","Avisos de mensajes y llamadas")+'</small></span></button><button data-page="language"><span class="yoo-menu-icon">文</span><span class="yoo-menu-copy">'+tr("settings.language","Idioma")+'<small>'+tr("menu.language_hint","Elige el idioma de la aplicación")+'</small></span></button><button data-page="updates"><span class="yoo-menu-icon">✦</span><span class="yoo-menu-copy">'+tr("menu.updates","Actualizaciones")+'<small>'+tr("menu.updates_hint","Novedades de YootushiiApp")+'</small></span></button></div><p class="yoo-menu-foot">'+tr("menu.language_note","Wayuunaiki está en revisión comunitaria; lo no traducido aparece en español.")+'</p>';
          content.querySelectorAll(".yoo-menu-icon").forEach(node=>{const key=node.textContent.trim();node.innerHTML=menuIconSvg(key);});
          menu.appendChild(content);
        };
        const renderPage=(page)=>{
          menu.querySelector(".yoo-menu-content")?.remove();
          const content=document.createElement("div");content.className="yoo-menu-content";
          const pages={
            chat:{title:tr("menu.chat_title","Chats y conversación"),items:[["customize","✦",tr("menu.customize","Personalizar sala"),tr("menu.customize_hint","Ajustar la apariencia de esta conversación")],["search","⌕",tr("menu.search_chat","Buscar en conversación"),tr("menu.search_chat_hint","Encontrar una palabra entre los mensajes cargados")],["latest","↓",tr("menu.latest","Ir al último mensaje"),tr("menu.latest_hint","Volver al final del chat")],["clear-chat","⊘","Vaciar chat","Ocultar los mensajes de esta conversación solo en este dispositivo"]]},
            privacy:{title:tr("menu.privacy_title","Privacidad"),items:[["blocked","⊘",tr("menu.blocked","Contactos bloqueados"),tr("menu.blocked_hint","Control de bloqueo: todavía no conectado")],["temporary","◷",tr("menu.temporary","Mensajes temporales"),tr("menu.temporary_hint","Duración automática: todavía no conectada")]]},
            account:{title:tr("menu.account_title","Cuenta"),items:[["username","＠",tr("menu.username","Nombre de usuario"),tr("menu.username_hint","Editar tu identificador @")],["password","⌑",tr("menu.password","Contraseña"),tr("menu.password_hint","Abrir el acceso seguro de la cuenta")],["phone","☎",tr("menu.phone","Cambiar número"),tr("menu.phone_hint","Cambio seguro de número: en preparación")],["passkey","⌘",tr("menu.passkey","Clave de acceso"),tr("menu.passkey_hint","Inicio con passkey: en preparación")],["security","盾",tr("menu.security","Notificaciones de seguridad"),tr("menu.security_hint","Avisos de seguridad: en preparación")],["logout","↪",tr("menu.logout","Cerrar sesión"),tr("menu.logout_hint","Salir de esta cuenta en este dispositivo")]]},
            notifications:{title:tr("menu.notifications_title","Notificaciones"),items:[["enable-notifications","♧",tr("menu.enable_notifications","Activar notificaciones"),tr("menu.enable_notifications_hint","Permitir avisos mientras YootushiiApp esté abierto")]]},
            updates:{title:tr("menu.updates_title","Actualizaciones"),items:[["updates-info","✦",tr("menu.updates_info","Novedades de la aplicación"),tr("menu.updates_info_hint","Consulta el estado de las funciones y mejoras")]]},
            language:{title:tr("settings.language","Idioma"),items:[]}
          };
          const data=pages[page];if(!data)return;
          const back=document.createElement("button");back.type="button";back.className="yoo-menu-back";back.textContent="‹  Volver a opciones";back.addEventListener("click",renderHome);content.appendChild(back);
          const eyebrow=document.createElement("span");eyebrow.className="yoo-menu-eyebrow";eyebrow.textContent=tr("menu.brand_label","YOOTUSHIIAPP");content.appendChild(eyebrow);
          const title=document.createElement("h3");title.className="yoo-menu-title";title.textContent=data.title;content.appendChild(title);
          if(page==="language"){
            const label=document.createElement("label");label.textContent=tr("menu.select_language","Selecciona el idioma");label.style.cssText="display:block;margin:8px 0;color:#FAF3E3;font-size:13px;font-weight:800";
            const select=document.createElement("select");select.id="yooLanguageSelect";select.style.cssText="width:100%;padding:13px;border:1px solid #F2A90066;border-radius:12px;background:#0b2235;color:#FAF3E3;font:inherit";
            (window.YootushiiI18n?.getLanguages()||[{code:"es",label:"Español"},{code:"en",label:"English"},{code:"guc",label:"Wayuunaiki"}]).forEach(item=>{const option=document.createElement("option");option.value=item.code;option.textContent=item.label;select.appendChild(option);});
            select.value=window.YootushiiI18n?.getLanguage()||"es";
            select.addEventListener("change",async()=>{await window.YootushiiI18n?.setLanguage(select.value);renderPage("language");});
            label.appendChild(select);content.appendChild(label);
            const note=document.createElement("p");note.className="yoo-menu-foot";note.textContent=tr("menu.language_note","Wayuunaiki está en revisión comunitaria; lo no traducido aparece en español.");content.appendChild(note);
            menu.appendChild(content);return;
          }
          const list=document.createElement("div");list.className="yoo-menu-list";
          data.items.forEach(([action,icon,label,description])=>{
            const button=document.createElement("button");button.type="button";button.dataset.action=action;
            const glyph=document.createElement("span");glyph.className="yoo-menu-icon";glyph.innerHTML=menuIconSvg(icon);
            const copy=document.createElement("span");copy.className="yoo-menu-copy";
            const name=document.createElement("span");name.textContent=label;
            const hint=document.createElement("small");hint.textContent=description;
            copy.append(name,hint);button.append(glyph,copy);list.appendChild(button);
          });
          content.appendChild(list);menu.appendChild(content);
        };
        renderHome();document.body.appendChild(menu);chatMoreButton.setAttribute("aria-expanded","true");
        menu.setAttribute("aria-modal","true");
        menu.addEventListener("click",function(event){
          const page=event.target.closest("[data-page]")?.dataset.page;
          if(page){renderPage(page);return;}
          const action=event.target.closest("[data-action]")?.dataset.action;if(!action)return;
          menu.remove();if(menu.__dismissHandler)document.removeEventListener("click",menu.__dismissHandler,true);if(menu.__escapeHandler)document.removeEventListener("keydown",menu.__escapeHandler);chatMoreButton.setAttribute("aria-expanded","false");
          if(action==="customize"){chatShowRoomSettings();return;}
          if(action==="clear-chat"){chatClearConversationForDevice();return;}
          if(action==="latest"){chatMessages.scrollTo({top:chatMessages.scrollHeight,behavior:"smooth"});return;}
          if(action==="search"){
            const term=window.prompt(chatTranslate("dialogs.search_prompt","¿Qué palabra quieres buscar en esta conversación?"));
            if(term){const needle=term.toLocaleLowerCase();const found=[...chatMessages.querySelectorAll(".chat-bubble")].find(el=>el.textContent.toLocaleLowerCase().includes(needle));if(found){found.scrollIntoView({behavior:"smooth",block:"center"});found.style.outline="2px solid #F2A900";setTimeout(()=>found.style.outline="",1800);}else chatShowActionDialog(chatTranslate("dialogs.no_results_title","Sin resultados"),chatTranslate("dialogs.no_results_message","No encontré esa palabra entre los mensajes que están cargados en esta conversación."));}
            return;
          }
          if(action==="username"){
            const field=document.getElementById("chatHandleInput");field?.scrollIntoView({behavior:"smooth",block:"center"});field?.focus();chatShowActionDialog(chatTranslate("dialogs.identity_title","Tu identidad Yootushii"),chatTranslate("dialogs.identity_message","Puedes editar tu identificador @ en la sección Tu identidad Yootushii. Guarda los cambios para aplicarlos."));return;
          }
          if(action==="password"){window.location.href="auth.html";return;}
          if(action==="logout"){document.getElementById("exitChat")?.click();return;}
          if(action==="enable-notifications"){document.getElementById("chatEnableNotifications")?.click();return;}
          const messages={
            blocked:[chatTranslate("dialogs.blocked_title","Contactos bloqueados"),chatTranslate("dialogs.blocked_message","La pantalla de bloqueo todavía no está conectada. No hemos cambiado ni creado permisos o tablas.")],
            temporary:[chatTranslate("dialogs.temporary_title","Mensajes temporales"),chatTranslate("dialogs.temporary_message","La configuración de duración automática aún no está conectada. Tus mensajes actuales no se modificarán.")],
            phone:[chatTranslate("dialogs.phone_title","Cambiar número"),chatTranslate("dialogs.phone_message","El cambio seguro de número requiere un flujo de verificación y recuperación. Aún no está habilitado; no cambies tu número desde aquí.")],
            passkey:[chatTranslate("dialogs.passkey_title","Clave de acceso"),chatTranslate("dialogs.passkey_message","El inicio de sesión con clave de acceso todavía no está implementado.")],
            security:[chatTranslate("dialogs.security_title","Notificaciones de seguridad"),chatTranslate("dialogs.security_message","Los avisos de seguridad de cuenta todavía no están conectados.")],
            "updates-info":[chatTranslate("dialogs.updates_title","Actualizaciones YootushiiApp"),chatTranslate("dialogs.updates_message","Esta sección está preparada en el menú. El centro de novedades se conectará cuando la pantalla de actualizaciones esté implementada.")]
          };
          const message=messages[action];if(message)chatShowActionDialog(message[0],message[1]);
        });
        const dismiss=function(event){
          const eventPath=typeof event.composedPath==="function"?event.composedPath():[];
          const clickedInsideMenu=menu.contains(event.target)||eventPath.includes(menu);
          if(!clickedInsideMenu&&event.target!==chatMoreButton){
            menu.remove();document.removeEventListener("click",dismiss,true);document.removeEventListener("keydown",closeOnEscape);
            chatMoreButton.setAttribute("aria-expanded","false");
          }
        };
        const closeOnEscape=function(event){if(event.key==="Escape"){menu.remove();document.removeEventListener("click",dismiss,true);document.removeEventListener("keydown",closeOnEscape);chatMoreButton.setAttribute("aria-expanded","false");chatMoreButton.focus();}};
        menu.__dismissHandler=dismiss;menu.__escapeHandler=closeOnEscape;
        document.addEventListener("keydown",closeOnEscape);
        menu.querySelector("button")?.focus();
        // Capture phase checks the original target before a page click replaces its parent node.
        setTimeout(()=>document.addEventListener("click",dismiss,true),0);
      });
      async function chatOpenConversation(conversationId, title) {
        if (!chatRequireSession()) return;
        activeChatId = conversationId;
        activeChatTitle = title || "Conversación";
        try { const alias=localStorage.getItem("yootushii.chat.alias."+currentSession.user.id+"."+conversationId); if(alias) activeChatTitle=alias; } catch(e) {}
        activeChatPeerId = null; activeChatPeerProfile = null;
        chatMessages.style.filter = "";
        if (chatActiveName) chatActiveName.textContent = activeChatTitle;
        chatSectionElement.classList.add("chat-in-conversation");
        document.querySelector("#chatSection .chat-conversation")?.removeAttribute("hidden");
        const peerAvatar = document.getElementById("chatPeerAvatar");
        const peerFallback = document.getElementById("chatPeerAvatarFallback");
        if (peerAvatar) { peerAvatar.hidden = true; peerAvatar.removeAttribute("src"); }
        if (peerFallback) { peerFallback.hidden = false; peerFallback.textContent = (activeChatTitle.trim().charAt(0) || "V").toUpperCase(); }
        try {
          const peerResult = await supabaseClient.rpc("vanluc_get_chat_peer", {p_conversation_id: conversationId});
          if (!peerResult.error && peerResult.data) {
            activeChatPeerId = peerResult.data;
            const peerProfile = await vanlucGetPeerProfile(peerResult.data);
            activeChatPeerProfile = peerProfile || null;
            if (peerAvatar && peerProfile.avatar_url) {
              peerAvatar.src = peerProfile.avatar_url;
              peerAvatar.hidden = false;
              if (peerFallback) peerFallback.hidden = true;
              peerAvatar.onerror = function(){peerAvatar.hidden=true;if(peerFallback)peerFallback.hidden=false;};
            }
            if (peerProfile.display_name && chatActiveName) chatActiveName.textContent = peerProfile.display_name;
          }
        } catch (error) { console.warn("No se pudo mostrar la foto del contacto:", error); }
        chatApplyRoomSettings();
        chatComposeInput.disabled = false; chatSendButton.disabled = false;
        [chatAttachButton, chatEmojiButton].forEach(function(button){ if(button) button.disabled = false; });
        chatSetStatus("");
        if (activeChatChannel) { await supabaseClient.removeChannel(activeChatChannel); activeChatChannel = null; }
        await chatLoadMessages(conversationId);
        activeChatChannel = supabaseClient.channel("vanluc-chat-" + conversationId)
          .on("postgres_changes", {event:"INSERT", schema:"public", table:"vanluc_messages", filter:"conversation_id=eq." + conversationId}, function(payload) {
            if (!payload.new || payload.new.sender_id === currentSession.user.id || new Date(payload.new.created_at||0).getTime()<=chatGetClearBefore(conversationId)) return;
            if (!chatMessages.querySelector('[data-message-id="' + payload.new.id + '"]')) {
              chatRenderMessage(payload.new);
              chatMessages.scrollTop = chatMessages.scrollHeight;
            }
          }).subscribe();
      }
      function chatShowPeerProfile(){
        if(!activeChatId||!activeChatPeerId){chatShowActionDialog("Perfil del contacto","No se pudo identificar este contacto. Cierra y vuelve a abrir la conversación.");return;}
        document.getElementById("vanlucPeerProfileBackdrop")?.remove();
        const backdrop=document.createElement("div");backdrop.id="vanlucPeerProfileBackdrop";backdrop.className="vanluc-peer-profile-backdrop";
        const panel=document.createElement("section");panel.className="vanluc-peer-profile";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Perfil del contacto");
        const head=document.createElement("header");head.className="vanluc-peer-profile-head";
        const close=document.createElement("button");close.type="button";close.className="vanluc-peer-profile-close";close.textContent="×";close.setAttribute("aria-label","Cerrar perfil");close.onclick=()=>backdrop.remove();
        const photo=document.createElement("img");photo.className="vanluc-peer-profile-photo";photo.alt="Foto de perfil";photo.src=activeChatPeerProfile?.avatar_url||"";photo.hidden=!photo.src;photo.onerror=()=>photo.hidden=true;
        const name=document.createElement("h2");name.textContent=activeChatPeerProfile?.display_name||activeChatTitle||"Contacto";
        const handle=document.createElement("p");handle.textContent=activeChatPeerProfile?.handle?"@"+activeChatPeerProfile.handle:"Contacto de Yootushii";head.append(close,photo,name,handle);panel.append(head);
        const filesSection=document.createElement("section");filesSection.className="vanluc-peer-profile-section";const filesTitle=document.createElement("h3");filesTitle.textContent="ARCHIVOS MULTIMEDIA, ENLACES Y DOCUMENTOS";const files=document.createElement("div");files.className="vanluc-peer-files";const loading=document.createElement("p");loading.textContent="Cargando archivos…";files.append(loading);filesSection.append(filesTitle,files);panel.append(filesSection);
        const options=document.createElement("section");options.className="vanluc-peer-profile-section";const optionsTitle=document.createElement("h3");optionsTitle.textContent="AJUSTES DEL CONTACTO";options.append(optionsTitle);
        const addOption=(icon,title,detail,fn,danger)=>{const b=document.createElement("button");b.type="button";b.className="vanluc-peer-profile-row"+(danger?" danger":"");const mark=document.createElement("span");mark.className="profile-icon";mark.textContent=icon;const copy=document.createElement("span");const strong=document.createElement("b");strong.textContent=title;const small=document.createElement("small");small.textContent=detail;copy.append(strong,small);b.append(mark,copy);b.addEventListener("click",fn);options.append(b);return b;};
        const storage=addOption("▣","Administrar almacenamiento","Calculando…",()=>{});
        addOption("♧","Notificaciones","Activar avisos de mensajes en este dispositivo",async()=>{if(!("Notification" in window)){chatShowActionDialog("Notificaciones","Este navegador no admite notificaciones.");return;}const p=Notification.permission==="default"?await Notification.requestPermission():Notification.permission;if(p==="granted"){chatStartNotificationListener();chatShowActionDialog("Notificaciones activas","Los avisos de mensajes se mostrarán mientras YootushiiApp esté abierto o el navegador permita ejecutar la página en segundo plano.");}else chatShowActionDialog("Notificaciones","No se concedió el permiso. Puedes habilitarlo en los ajustes del sitio.");});
        addOption("◉","Restringir y ocultar este chat en el dispositivo","Ocultar el contenido en esta pantalla",()=>{if(!confirm("¿Ocultar el contenido de este chat en este dispositivo? No bloquea al contacto ni borra mensajes."))return;chatMessages.style.filter="blur(12px)";backdrop.remove();chatShowActionDialog("Chat oculto","El contenido quedó difuminado en esta pantalla. Al volver a abrir el chat se mostrará normalmente.");});
        addOption("⊘","Bloquear este contacto","Pendiente de conectar el bloqueo seguro",()=>chatShowActionDialog("Bloqueo pendiente","El bloqueo real aún no está conectado al servicio. No se ha bloqueado a nadie."),true);
        addOption("⌫","Vaciar chat","Solo en este dispositivo",()=>{backdrop.remove();chatClearConversationForDevice();});
        addOption("↗","Compartir este chat","Compartir texto de los mensajes cargados",async()=>{const text=[...chatMessages.querySelectorAll(".chat-bubble")].map(x=>x.innerText).join("\n");if(!text){chatShowActionDialog("Chat vacío","No hay mensajes cargados.");return;}try{if(navigator.share)await navigator.share({title:"Conversación · YootushiiApp",text});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);chatShowActionDialog("Copiado","Se copiaron los mensajes cargados.");}else chatShowActionDialog("No disponible","Este navegador no permite compartir ni copiar.");}catch(e){if(e.name!=="AbortError")chatShowActionDialog("No se pudo compartir",e.message);}});
        addOption("✎","Editar este chat","Cambiar el nombre visible en este dispositivo",()=>{const next=prompt("Nombre personalizado:",activeChatTitle);if(!next||!next.trim())return;activeChatTitle=next.trim().slice(0,60);chatActiveName.textContent=activeChatTitle;try{localStorage.setItem("yootushii.chat.alias."+currentSession.user.id+"."+activeChatId,activeChatTitle);}catch(e){}name.textContent=activeChatTitle;});
        panel.append(options);backdrop.append(panel);document.body.append(backdrop);backdrop.addEventListener("click",e=>{if(e.target===backdrop)backdrop.remove();});
        supabaseClient.from("vanluc_messages").select("body,created_at").eq("conversation_id",activeChatId).order("created_at",{ascending:false}).limit(300).then(async result=>{
          if(result.error){loading.textContent="No se pudieron cargar los archivos.";return;}
          files.replaceChildren();
          const filters=document.createElement("div");filters.className="vanluc-peer-file-filters";filters.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px";
          const list=document.createElement("div");list.className="vanluc-peer-files-list";
          const entries=[];let count=0,bytes=0,links=0;
          for(const row of (result.data||[])){
            const body=row.body||"";
            if(body.startsWith("VANLUC_MEDIA:")){
              let item;try{item=JSON.parse(body.slice(13));}catch(e){}
              if(!item?.path)continue;count++;bytes+=Number(item.size)||0;
              const kind=["image","video","audio","document"].includes(item.kind)?item.kind:"document";
              entries.push({kind,label:item.name||"Archivo",path:item.path});
            }else{
              for(const url of (body.match(/https?:\\/\\/[^\\s]+/g)||[])){links++;entries.push({kind:"link",label:url,url});}
            }
          }
          const labels={all:"Todo",image:"Fotos",video:"Vídeos",audio:"Audios",document:"Documentos",link:"Enlaces"};
          Object.entries(labels).forEach(([kind,label])=>{
            if(kind!=="all"&&!entries.some(item=>item.kind===kind))return;
            const chip=document.createElement("button");chip.type="button";chip.textContent=label;chip.setAttribute("aria-pressed",String(kind==="all"));
            chip.style.cssText="padding:7px 10px;border:1px solid #f2a90035;border-radius:20px;background:"+(kind==="all"?"#f2a90022":"#ffffff08")+";color:#f5dfb4;font-size:10px";
            chip.addEventListener("click",()=>{filters.querySelectorAll("button").forEach(b=>{const active=b===chip;b.setAttribute("aria-pressed",String(active));b.style.background=active?"#f2a90022":"#ffffff08";});[...list.children].forEach(node=>node.hidden=kind!=="all"&&node.dataset.kind!==kind);});
            filters.append(chip);
          });
          entries.forEach(item=>{
            const a=document.createElement(item.kind==="link"?"a":"button");a.className="vanluc-peer-file";a.dataset.kind=item.kind;
            if(item.kind==="link"){a.href=item.url;a.target="_blank";a.rel="noopener";}
            else{a.type="button";a.addEventListener("click",async()=>{const signed=await supabaseClient.storage.from("vanluc-chat-media").createSignedUrl(item.path,3600);if(signed.error){chatShowActionDialog("Archivo no disponible",signed.error.message);return;}window.open(signed.data.signedUrl,"_blank","noopener");});}
            a.textContent=({image:"▧ ",video:"▷ ",audio:"♫ ",document:"▤ ",link:"↗ "}[item.kind]||"• ")+item.label;
            list.append(a);
          });
          storage.querySelector("small").textContent=count+" archivos · "+(bytes/1048576).toFixed(2)+" MB";
          if(!entries.length){const empty=document.createElement("p");empty.textContent="Todavía no hay archivos, enlaces ni documentos compartidos.";empty.style.cssText="color:#9db1bf;font-size:11px";list.append(empty);}
          files.append(filters,list);
          const summary=document.createElement("small");summary.textContent=count+" archivos · "+links+" enlaces";summary.style.cssText="display:block;margin-top:8px;color:#9db1bf;font-size:10px";files.append(summary);
        }).catch(()=>{loading.textContent="No se pudieron consultar los archivos.";});     const chatTranslate = (key, fallback) => window.YootushiiI18n?.t(key) || fallback;
      const chatSearchForm = document.getElementById("chatSearchForm");
      const chatSearchInput = document.getElementById("chatSearchInput");
      const chatSearchResults = document.getElementById("chatSearchResults");
      const chatHandleForm = document.getElementById("chatHandleForm");
      const chatHandleInput = document.getElementById("chatHandleInput");
      const chatHandleStatus = document.getElementById("chatHandleStatus");
      const chatContactRequests = document.getElementById("chatContactRequests");
      const chatContactsList = document.getElementById("chatContactsList");
      const chatConversationList = document.getElementById("chatConversationList");
      const chatMessages = document.getElementById("chatMessages");
      const chatActiveTitle = document.getElementById("chatActiveTitle");
      const chatStatus = document.getElementById("chatStatus");
      const chatComposeForm = document.getElementById("chatComposeForm");
      const chatComposeInput = document.getElementById("chatComposeInput");
      const chatSendButton = document.getElementById("chatSendButton");
      let activeChatId = null;
      let activeChatChannel = null;
      let activeChatTitle = "";
      let activeChatPeerId = null;
      let activeChatPeerProfile = null;
      let chatLoadToken = 0;
      let chatNotificationChannel = null;
      const chatEnableNotifications = document.getElementById("chatEnableNotifications");
      const chatNotificationStatus = document.getElementById("chatNotificationStatus");

      function chatUpdateNotificationStatus(message) {
        if (chatNotificationStatus) chatNotificationStatus.textContent = message || "";
      }
      async function chatRequestNotifications() {
        if (!("Notification" in window)) {
          chatUpdateNotificationStatus(chatTranslate("chat_runtime.notifications_unsupported","Este navegador no admite notificaciones. Prueba con Chrome actualizado."));
          return;
        }
        if (!currentSession || !currentSession.user) {
          chatUpdateNotificationStatus(chatTranslate("chat_runtime.sign_in_for_notifications","Inicia sesión antes de activar las notificaciones."));
          return;
        }
        try {
          const permission = await Notification.requestPermission();
          if (permission === "granted") {
            if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
              throw new Error(chatTranslate("chat_runtime.push_unsupported","Este navegador no admite notificaciones push. Actualiza Chrome."));
            }
            // Reutiliza el trabajador único registrado al iniciar la aplicación.
            await navigator.serviceWorker.ready;
            chatUpdateNotificationStatus(chatTranslate("chat_runtime.notifications_ready","Permiso concedido y receptor de notificaciones instalado. Estamos conectando los avisos de llamadas."));
            if (chatEnableNotifications) chatEnableNotifications.textContent = chatTranslate("chat_runtime.notifications_activated","NOTIFICACIONES ACTIVADAS");
            chatStartNotificationListener();
            new Notification("YootushiiApp", {body:chatTranslate("chat_runtime.notifications_preparing","Permiso concedido. Estamos preparando los avisos de llamadas y mensajes.")});
          } else {
            chatUpdateNotificationStatus(chatTranslate("chat_runtime.notifications_denied","No se concedió permiso. Actívalo desde los ajustes del sitio en Chrome."));
          }
        } catch (error) {
          chatUpdateNotificationStatus("No se pudo activar: " + (error.message || "revisa los permisos del navegador."));
        }
      }
      function chatStartNotificationListener() {
        if (!supabaseClient || !currentSession || !currentSession.user || !("Notification" in window) || Notification.permission !== "granted") return;
        if (chatNotificationChannel) supabaseClient.removeChannel(chatNotificationChannel);
        const myUserId = currentSession.user.id;
        chatNotificationChannel = supabaseClient.channel("vanluc-notifications-" + myUserId)
          .on("postgres_changes", {event:"INSERT", schema:"public", table:"vanluc_messages"}, function(payload) {
            const message = payload.new;
            if (!message || message.sender_id === myUserId) return;
            const isViewingThisChat = activeChatId === message.conversation_id && !document.hidden;
            const isMedia = (message.body || "").startsWith("VANLUC_MEDIA:");
            const preview = isMedia ? "Te enviaron un archivo o una nota de voz." : (message.body || "Tienes un mensaje nuevo.").slice(0, 110);
            if (!document.hidden) {
              const oldToast = document.getElementById("vanlucIncomingToast"); if (oldToast) oldToast.remove();
              const toast = document.createElement("div"); toast.id = "vanlucIncomingToast"; toast.className = "chat-incoming-toast";
              const mark = document.createElement("strong"); mark.textContent = "YOOTUSHII";
              const copy = document.createElement("span"); copy.textContent = "Nuevo mensaje: " + preview;
              toast.append(mark, copy); document.body.appendChild(toast);
              window.setTimeout(function () { toast.remove(); }, 5500);
            } else if ("Notification" in window && Notification.permission === "granted") {
              try { new Notification("Nuevo mensaje · YootushiiApp", {body:preview,tag:"yootushii-" + message.conversation_id,icon:"./favicon.ico"}); }
              catch (error) { console.warn("No se pudo mostrar la notificación:", error); }
            }
            if (typeof chatLoadConversations === "function") chatLoadConversations();
          }).subscribe(function(status) {
            if (status === "SUBSCRIBED") chatUpdateNotificationStatus(chatTranslate("chat_runtime.notifications_active","Avisos activos en este dispositivo mientras YootushiiApp esté abierto."));
          });
      }
      if (chatEnableNotifications) chatEnableNotifications.addEventListener("click", chatRequestNotifications);

      function chatSetStatus(message) { if (chatStatus) chatStatus.textContent = message || ""; }
      function chatRequireSession() {
        if (!supabaseClient || !currentSession || !currentSession.user) {
          chatSetStatus(chatTranslate("chat_runtime.sign_in_required","Inicia sesión para usar YootushiiApp."));
          openAuth();
          return false;
        }
        return true;
      }
      function chatRenderMessage(message) {
        const bubble = document.createElement("div");
        bubble.className = "chat-bubble" + (message.sender_id === currentSession.user.id ? " mine" : "");
        bubble.dataset.messageId = message.id || "";
        const raw = message.body || "";
        const time = document.createElement("time");
        time.textContent = message.created_at ? new Date(message.created_at).toLocaleString("es-CO", {hour:"2-digit", minute:"2-digit", day:"2-digit", month:"short"}) : "";
        if (raw.startsWith("VANLUC_MEDIA:")) {
          let media = null;
          try { media = JSON.parse(raw.slice(13)); } catch (error) {}
          if (!media || !media.path || !["audio","image","video","document"].includes(media.kind)) {
            const fallback = document.createElement("div"); fallback.textContent = chatTranslate("chat_runtime.media_unavailable","Archivo multimedia no disponible."); bubble.append(fallback);
          } else {
            const loading = document.createElement("div"); loading.textContent = media.name || "Contenido multimedia"; bubble.append(loading);
            supabaseClient.storage.from("vanluc-chat-media").createSignedUrl(media.path, 3600).then(function(result) {
              if (result.error || !result.data || !result.data.signedUrl) { loading.textContent = chatTranslate("chat_runtime.media_load_failed","No se pudo cargar este archivo. Vuelve a abrir la conversación."); return; }
              loading.remove();
              let element;
              if (media.kind === "image") { element = document.createElement("img"); element.alt = media.name || "Fotografía compartida"; element.src = result.data.signedUrl; }
              else if (media.kind === "video") { element = document.createElement("video"); element.src = result.data.signedUrl; element.controls = true; element.playsInline = true; }
              else if (media.kind === "document") { element = document.createElement("a"); element.href = result.data.signedUrl; element.target = "_blank"; element.rel = "noopener"; element.download = media.name || "documento"; element.textContent = "▤  " + (media.name || "Abrir documento"); element.className = "chat-attachment-name"; }
              else {
                const card = document.createElement("div"); card.className = "chat-audio-card";
                element = document.createElement("audio"); element.src = result.data.signedUrl; element.preload = "metadata";
                const play = document.createElement("button"); play.type = "button"; play.className = "chat-audio-play"; play.textContent = "▶"; play.setAttribute("aria-label", chatTranslate("chat_runtime.play_voice_note","Reproducir nota de voz"));
                const meta = document.createElement("div"); meta.className = "chat-audio-meta";
                const name = document.createElement("span"); name.textContent = media.name || "Nota de voz";
                const state = document.createElement("small"); state.textContent = chatTranslate("chat_runtime.tap_to_play","Toca ▶ para escuchar");
                meta.append(name, state);
                const menu = document.createElement("details"); menu.className = "chat-audio-menu";
                const summary = document.createElement("summary"); summary.textContent = "⋮"; summary.setAttribute("aria-label", chatTranslate("chat_runtime.audio_more_options","Más opciones de audio"));
                const panel = document.createElement("div"); panel.className = "chat-audio-menu-panel";
                const download = document.createElement("a"); download.href = result.data.signedUrl; download.download = media.name || "nota-de-voz"; download.textContent = chatTranslate("chat_runtime.download_audio","Descargar audio");
                const open = document.createElement("a"); open.href = result.data.signedUrl; open.target = "_blank"; open.rel = "noopener"; open.textContent = chatTranslate("chat_runtime.open_audio","Abrir audio");
                panel.append(download, open); menu.append(summary, panel);
                play.addEventListener("click", async function () {
                  if (element.paused) {
                    document.querySelectorAll(".chat-bubble audio").forEach(function (other) { if (other !== element) other.pause(); });
                    try { await element.play(); } catch (error) { state.textContent = chatTranslate("chat_runtime.playback_failed","No se pudo reproducir. Intenta de nuevo."); }
                  } else element.pause();
                });
                element.addEventListener("play", function () { play.textContent = "Ⅱ"; play.setAttribute("aria-label", chatTranslate("chat_runtime.pause_voice_note","Pausar nota de voz")); state.textContent = chatTranslate("chat_runtime.playing","Reproduciendo…"); });
                element.addEventListener("pause", function () { play.textContent = "▶"; play.setAttribute("aria-label", chatTranslate("chat_runtime.play_voice_note","Reproducir nota de voz")); if (!element.ended) state.textContent = chatTranslate("chat_runtime.paused","Pausada"); });
                element.addEventListener("ended", function () { play.textContent = "▶"; state.textContent = chatTranslate("chat_runtime.voice_note_finished","Nota de voz finalizada"); });
                element.addEventListener("loadedmetadata", function () { const seconds = Math.floor(element.duration || 0); if (seconds) state.textContent = chatTranslate("chat_runtime.voice_note_label","Nota de voz") + " · " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"); });
                card.append(play, meta, menu, element); bubble.insertBefore(card, time);
              }
            }).catch(function() { loading.textContent = chatTranslate("chat_runtime.media_load_failed_generic","No se pudo cargar el archivo multimedia."); });
          }
        } else if(raw.startsWith("VANLUC_LOCATION:")||raw.startsWith("VANLUC_CONTACT:")||raw.startsWith("VANLUC_POLL:")||raw.startsWith("VANLUC_EVENT:")){
          let data={};try{data=JSON.parse(raw.slice(raw.indexOf(":")+1));}catch(e){}
          const card=document.createElement("div");card.className="chat-rich-card";
          if(raw.startsWith("VANLUC_LOCATION:")){const a=document.createElement("a");a.href=data.maps||"#";a.target="_blank";a.rel="noopener";a.textContent="⌖  Ver ubicación compartida en el mapa";card.append(a);}
          else if(raw.startsWith("VANLUC_CONTACT:")){const strong=document.createElement("strong");strong.textContent="♙  "+(data.name||"Contacto");card.append(strong);if(data.phone){const p=document.createElement("div");p.textContent="Teléfono: "+data.phone;card.append(p);}if(data.email){const p=document.createElement("div");p.textContent="Correo: "+data.email;card.append(p);}}
          else if(raw.startsWith("VANLUC_POLL:")){const strong=document.createElement("strong");strong.textContent="☷  "+(data.question||"Encuesta");card.append(strong);(data.options||[]).forEach(function(option){const p=document.createElement("div");p.textContent="• "+option;card.append(p);});const note=document.createElement("small");note.textContent="Encuesta compartida · votaciones aún no habilitadas";card.append(note);}
          else {const strong=document.createElement("strong");strong.textContent="▦  "+(data.title||"Evento");card.append(strong);[data.date,data.place].filter(Boolean).forEach(function(v){const p=document.createElement("div");p.textContent=v;card.append(p);});}
          bubble.append(card);
        } else {
          const body = document.createElement("div"); body.textContent = raw; bubble.append(body);
        }
        bubble.append(time);
        chatMessages.appendChild(bubble);
      }
      function chatClearStorageKey(conversationId){return "yootushii.chat.clearedAt."+currentSession.user.id+"."+conversationId;}
      function chatGetClearBefore(conversationId){
        try{return Number(localStorage.getItem(chatClearStorageKey(conversationId))||0)||0;}
        catch(error){console.warn("No se pudo leer el estado local del chat:",error);return 0;}
      }
      function chatShowEmptyState(message){
        const empty=document.createElement("p");empty.className="chat-empty";empty.textContent=message;chatMessages.appendChild(empty);
      }
      function chatClearConversationForDevice(){
        if(!activeChatId||!currentSession?.user){chatShowActionDialog("Abre una conversación","Selecciona primero el chat que quieres vaciar.");return;}
        const confirmed=window.confirm("¿Vaciar esta conversación en este dispositivo? Los mensajes dejarán de mostrarse aquí, pero no se borrarán de la cuenta ni del teléfono de la otra persona. Los mensajes nuevos seguirán apareciendo.");
        if(!confirmed)return;
        try{
          localStorage.setItem(chatClearStorageKey(activeChatId),String(Date.now()));
          chatMessages.replaceChildren();
          chatShowEmptyState("Has vaciado esta conversación en este dispositivo. Los mensajes nuevos aparecerán aquí.");
          chatMessages.scrollTop=chatMessages.scrollHeight;
          chatSetStatus("Chat vaciado solo en este dispositivo.");
        }catch(error){chatShowActionDialog("No se pudo vaciar el chat","El navegador no permitió guardar este cambio local. Revisa el espacio y los permisos del sitio.");}
      }
      async function chatLoadMessages(conversationId) {
        const token = ++chatLoadToken;
        const result = await supabaseClient.from("vanluc_messages").select("id,conversation_id,sender_id,body,created_at").eq("conversation_id", conversationId).order("created_at", {ascending:true}).limit(100);
        if (token !== chatLoadToken || activeChatId !== conversationId) return;
        if (result.error) { chatSetStatus(chatTranslate("chat_runtime.messages_load_failed","No se pudieron cargar los mensajes: ")+result.error.message); return; }
        const clearBefore=chatGetClearBefore(conversationId);
        const visibleMessages=(result.data||[]).filter(message=>new Date(message.created_at||0).getTime()>clearBefore);
        chatMessages.replaceChildren();
        if (!visibleMessages.length) {
          chatShowEmptyState(clearBefore?"Has vaciado esta conversación en este dispositivo. Los mensajes nuevos aparecerán aquí.":chatTranslate("chat_runtime.first_message_prompt","Esta conversación está lista. ¡Envía el primer mensaje!"));
        } else visibleMessages.forEach(chatRenderMessage);
        chatMessages.scrollTop = chatMessages.scrollHeight;
      }
      const chatSectionElement = document.getElementById("chatSection");
      const chatBackButton = document.getElementById("chatBackButton");
      const chatAudioCallButton = document.getElementById("chatAudioCallButton");
      const chatVideoCallButton = document.getElementById("chatVideoCallButton");
      const chatMoreButton = document.getElementById("chatMoreButton");
      const chatActiveName = document.getElementById("chatActiveName");
      if (chatBackButton) chatBackButton.addEventListener("click", async function () {
        chatSectionElement.classList.remove("chat-in-conversation");
        document.querySelector("#chatSection .chat-conversation")?.setAttribute("hidden","");
        if (activeChatChannel) { await supabaseClient.removeChannel(activeChatChannel); activeChatChannel = null; }
        activeChatId = null;
        chatComposeInput.disabled = true; chatSendButton.disabled = true;
        [chatAttachButton, chatEmojiButton].forEach(function(button){if(button)button.disabled=true;});
        await chatLoadConversations();
      });
      function chatShowActionDialog(title, message) {
        let modal = document.getElementById("vanlucChatActionDialog");
        if (!modal) {
          modal = document.createElement("div");
          modal.id = "vanlucChatActionDialog";
          modal.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,5,14,.78);backdrop-filter:blur(10px)";
          modal.innerHTML = '<div style="width:min(100%,360px);padding:22px;border:1px solid #287ac0;border-radius:20px;background:linear-gradient(145deg,#122b48,#07111f);box-shadow:0 18px 60px #000b;color:#fff"><div style="color:#F2A900;font-size:11px;letter-spacing:2px;margin-bottom:10px">YOOTUSHII CONNECT</div><h3 id="vanlucChatDialogTitle" style="margin:0 0 10px;font-size:18px"></h3><p id="vanlucChatDialogMessage" style="margin:0 0 20px;color:#b8cce0;font-size:13px;line-height:1.6"></p><button id="vanlucChatDialogClose" type="button" style="width:100%;padding:13px;border:0;border-radius:12px;background:#F2A900;color:#080b10;font-weight:800">'+chatTranslate("dialogs.understood","ENTENDIDO")+'</button></div>' ;
          document.body.appendChild(modal);
          modal.addEventListener("click", function(e){ if(e.target===modal) modal.remove(); });
          modal.querySelector("#vanlucChatDialogClose").addEventListener("click", function(){modal.remove();});
        }
        modal.querySelector("#vanlucChatDialogTitle").textContent=title;
        modal.querySelector("#vanlucChatDialogMessage").textContent=message;
      }
      // VANLUC CONNECT: señalización y medios en tiempo real mediante WebRTC + Supabase.
      let vanlucCallChannel = null;
      let vanlucCallChannelStarting = false;
      let vanlucCall = null;
      let vanlucPendingCandidates = [];
      let vanlucEarlyIceSignals = new Map();
      let vanlucOutgoingCandidates = [];
      let vanlucIceReady = false;
      let vanlucCallBusy = false;
      let vanlucCallEnding = false;
      let vanlucIncomingOfferId = null;
      let vanlucRingAudioContext = null;
      let vanlucRingTimer = null;

      function vanlucStopRingback() {
        if (vanlucRingTimer) { clearInterval(vanlucRingTimer); vanlucRingTimer = null; }
        const context = vanlucRingAudioContext;
        vanlucRingAudioContext = null;
        if (context && context.state !== "closed") context.close().catch(function () {});
      }
      function vanlucStartRingback() {
        vanlucStopRingback();
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) return;
          const context = new AudioContextClass();
          vanlucRingAudioContext = context;
          const beep = function () {
            if (vanlucRingAudioContext !== context || context.state === "closed") return;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            const now = context.currentTime;
            oscillator.type = "sine";
            oscillator.frequency.setValueAtTime(425, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(0.075, now + 0.045);
            gain.gain.setValueAtTime(0.075, now + 0.72);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82);
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.start(now);
            oscillator.stop(now + 0.84);
          };
          context.resume().then(function () {
            if (vanlucRingAudioContext !== context) return;
            beep();
            vanlucRingTimer = setInterval(beep, 3000);
          }).catch(function () { vanlucStopRingback(); });
        } catch (error) {
          console.warn("No se pudo iniciar el tono de llamada:", error);
          vanlucStopRingback();
        }
      }

      function vanlucCallStatus(message) {
        const node = document.getElementById("vanlucCallStatus");
        if (node) node.textContent = message || "";
      }
      function vanlucCallOverlay() {
        let root=document.getElementById("vanlucCallOverlay");
        if(root)return root;
        root=document.createElement("div");root.id="vanlucCallOverlay";root.className="vanluc-call-overlay";
        root.innerHTML='<div class="vanluc-call-top"><b>YOOTUSHII <span>CONNECT</span></b><span id="vanlucCallMode">'+chatTranslate("calls.call_label","LLAMADA")+'</span><div class="vanluc-call-top-actions"><button id="vanlucCallMuteTop" type="button" aria-label="Silenciar micrófono" title="Micrófono">🎙</button><button id="vanlucCallCameraTop" type="button" aria-label="Apagar cámara" title="Cámara">▣</button><button id="vanlucCallSwitchTop" type="button" aria-label="Cambiar cámara" title="Cambiar cámara"><span aria-hidden="true">↻</span><small>CAMBIAR</small></button><button id="vanlucCallSpeakerTop" type="button" aria-label="Altavoz" title="Audio">🔊</button><button id="vanlucCallHangupTop" type="button" aria-label="Colgar" title="Colgar">✕</button></div></div><div class="vanluc-call-stage"><h2 id="vanlucCallName">Usuario Yootushii</h2><p id="vanlucCallStatus">Conectando…</p><div id="vanlucCallVideos" class="vanluc-call-videos"><div id="vanlucRemotePlaceholder" class="vanluc-call-remote-placeholder"><div id="vanlucRemoteAvatar"></div><strong id="vanlucRemotePlaceholderName">Contacto</strong></div><video id="vanlucRemoteVideo" autoplay playsinline></video><video id="vanlucLocalVideo" autoplay muted playsinline></video></div></div><div id="vanlucCallIncomingActions" class="vanluc-call-incoming"><button id="vanlucCallAccept" type="button">✓ '+chatTranslate("calls.accept","ACEPTAR")+'</button><button id="vanlucCallReject" type="button">✕ '+chatTranslate("calls.reject","RECHAZAR")+'</button></div>';
        document.body.appendChild(root);
        root.querySelector("#vanlucCallHangupTop").addEventListener("click",()=>vanlucEndCall(true));
        root.querySelector("#vanlucCallMuteTop").addEventListener("click",function(){if(!vanlucCall||!vanlucCall.localStream)return;const tracks=vanlucCall.localStream.getAudioTracks();if(!tracks.length)return;const enabled=!tracks[0].enabled;tracks.forEach(t=>t.enabled=enabled);this.classList.toggle("is-off",!enabled);});
        root.querySelector("#vanlucCallCameraTop").addEventListener("click",function(){if(!vanlucCall||!vanlucCall.localStream)return;const tracks=vanlucCall.localStream.getVideoTracks();if(!tracks.length)return;const enabled=!tracks[0].enabled;tracks.forEach(t=>t.enabled=enabled);this.classList.toggle("is-off",!enabled);});
        root.querySelector("#vanlucCallSwitchTop").addEventListener("click",vanlucSwitchCamera);
        root.querySelector("#vanlucCallSpeakerTop").addEventListener("click",function(){const audio=document.getElementById("vanlucRemoteAudio");const video=document.getElementById("vanlucRemoteVideo");const media=audio&&audio.srcObject?audio:video;if(!media)return;media.muted=!media.muted;this.classList.toggle("is-off",media.muted);this.setAttribute("aria-pressed",String(media.muted));this.setAttribute("aria-label",media.muted?"Activar audio remoto":"Silenciar audio remoto");});

        root.querySelector("#vanlucCallAccept").addEventListener("click",vanlucAcceptIncoming);
        root.querySelector("#vanlucCallReject").addEventListener("click",vanlucRejectIncoming);
        const stage=root.querySelector("#vanlucCallVideos");
        root.querySelector("#vanlucLocalVideo").addEventListener("click",function(){stage.classList.toggle("local-large");});
        root.querySelector("#vanlucRemoteVideo").addEventListener("click",function(){stage.classList.remove("local-large");});
        return root;
      }
      function vanlucSwapVideoViews(){const stage=document.getElementById("vanlucCallVideos");if(stage)stage.classList.toggle("local-large");}
      function vanlucApplyLocalMirror(){const local=document.getElementById("vanlucLocalVideo");if(local)local.classList.toggle("is-mirrored",!!vanlucCall&&(vanlucCall.cameraFacing||"user")==="user");}
      async function vanlucSwitchCamera(){
        const call=vanlucCall;
        if(!call||!call.localStream||call.mode!=="video"||call.cameraSwitching)return;
        const oldTrack=call.localStream.getVideoTracks()[0];if(!oldTrack)return;
        const oldFacing=call.cameraFacing||"user";
        const nextFacing=oldFacing==="user"?"environment":"user";
        const sender=call.pc&&call.pc.getSenders().find(item=>item.track&&item.track.kind==="video");
        const local=document.getElementById("vanlucLocalVideo");
        call.cameraSwitching=true;
        // Android browsers often cannot open the second camera while the first is still active.
        // Release the current hardware track before requesting the opposite-facing camera.
        call.localStream.removeTrack(oldTrack);
        oldTrack.stop();
        try{
          let fresh;
          try{
            fresh=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:nextFacing},width:{ideal:1280},height:{ideal:720}},audio:false});
          }catch(firstError){
            // If the new camera cannot start, restore the previous facing mode so the call keeps its preview.
            let restored;
            try{
              restored=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:oldFacing},width:{ideal:1280},height:{ideal:720}},audio:false});
            }catch(restoreError){
              throw new Error(firstError.message+"; tampoco se pudo recuperar la cámara anterior: "+restoreError.message);
            }
            const restoredTrack=restored.getVideoTracks()[0];
            if(!restoredTrack){restored.getTracks().forEach(track=>track.stop());throw firstError;}
            call.localStream.addTrack(restoredTrack);
            if(sender)await sender.replaceTrack(restoredTrack);
            call.cameraFacing=oldFacing;
            if(local){local.srcObject=call.localStream;local.play().catch(()=>{});}vanlucApplyLocalMirror();
            throw new Error(firstError.message+" (se recuperó la cámara anterior).");
          }
          const nextTrack=fresh.getVideoTracks()[0];
          if(!nextTrack){fresh.getTracks().forEach(track=>track.stop());throw new Error("El dispositivo no entregó una pista de video.");}
          if(sender)await sender.replaceTrack(nextTrack);
          call.localStream.addTrack(nextTrack);
          call.cameraFacing=nextFacing;
          if(local){local.srcObject=call.localStream;local.play().catch(()=>{});}vanlucApplyLocalMirror();
        }catch(error){
          vanlucCallStatus(chatTranslate("calls.camera_switch_failed","No se pudo cambiar la cámara: ")+error.message);
        }finally{
          call.cameraSwitching=false;
        }
      }
      async function vanlucGetPeerProfile(userId){
        try{
          const result=await supabaseClient.from("profiles").select("display_name,avatar_url").eq("user_id",userId).maybeSingle();
          if(result.error)throw result.error;
          return result.data||{};
        }catch(error){console.warn("No se pudo cargar el perfil del contacto:",error);return {};}
      }
      function vanlucCallShow(name,mode,status,incoming,avatarUrl){
        const root=vanlucCallOverlay();root.style.position="fixed";root.style.inset="0";root.style.width="100vw";root.style.height="100vh";root.style.height="100dvh";root.style.minHeight="100dvh";root.style.maxHeight="none";root.style.zIndex="2147483647";root.style.display="flex";root.dataset.callMode=mode;root.classList.toggle("video-call",mode==="video");root.classList.toggle("audio-only",mode!=="video");
        root.querySelector("#vanlucCallName").textContent=name||chatTranslate("calls.default_contact","Usuario Yootushii");
        root.querySelector("#vanlucCallMode").textContent=mode==="video"?chatTranslate("calls.video_call","VIDEOLLAMADA"):chatTranslate("calls.audio_call","LLAMADA DE VOZ");
        const placeholder=root.querySelector("#vanlucRemotePlaceholder");
        const avatar=root.querySelector("#vanlucRemoteAvatar");
        root.querySelector("#vanlucRemotePlaceholderName").textContent=name||chatTranslate("calls.default_contact","Usuario Yootushii");
        avatar.replaceChildren();
        if(avatarUrl){const photo=document.createElement("img");photo.src=avatarUrl;photo.alt=chatTranslate("calls.profile_photo","Foto de perfil");photo.onerror=function(){photo.remove();avatar.textContent=(name||"V").trim().charAt(0).toUpperCase();};avatar.appendChild(photo);}
        else avatar.textContent=(name||"V").trim().charAt(0).toUpperCase();
        placeholder.style.display=mode==="video"?"flex":"none";
        root.querySelector("#vanlucCallVideos").style.display=mode==="video"?"block":"none";
        root.querySelector("#vanlucCallIncomingActions").style.display=incoming?"flex":"none";
        root.querySelector("#vanlucCallHangupTop").style.display=incoming?"none":"grid";
        root.querySelector("#vanlucCallMuteTop").style.display=incoming?"none":"grid";
        root.querySelector("#vanlucCallCameraTop").style.display=mode==="video"&&!incoming?"grid":"none";
        root.querySelector("#vanlucCallSwitchTop").style.display=mode==="video"&&!incoming?"grid":"none";
      }
      function vanlucCallHide() {
        const root=document.getElementById("vanlucCallOverlay");
        if(root)root.remove();
      }
      async function vanlucSendSignal(type, payload) {
        if(!vanlucCall || !currentSession) throw new Error(chatTranslate("calls.no_active_call","No hay una llamada activa."));
        const result=await supabaseClient.from("vanluc_call_signals").insert({
          call_id:vanlucCall.id,conversation_id:vanlucCall.conversationId,
          sender_id:currentSession.user.id,recipient_id:vanlucCall.peerId,
          signal_type:type,payload:payload||{}
        });
        if(result.error)throw result.error;
      }
      async function vanlucCreatePeerConnection() {
        const pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun.cloudflare.com:3478"}]});
        vanlucCall.pc=pc;
        pc.onicecandidate=function(event){
          if(!event.candidate || !vanlucCall)return;
          const candidate=event.candidate.toJSON();
          if(!vanlucIceReady){vanlucOutgoingCandidates.push(candidate);return;}
          vanlucSendSignal("ice",candidate).catch(function(error){vanlucCallStatus("No se pudo enviar la conexión: "+error.message);});
        };
        const remoteAudioStream=new MediaStream();
        const remoteVideoStream=new MediaStream();
        pc.ontrack=function(event){
          const track=event.track;
          if(!track)return;
          const targetStream=track.kind==="audio"?remoteAudioStream:remoteVideoStream;
          if(!targetStream.getTracks().some(item=>item.id===track.id))targetStream.addTrack(track);
          if(track.kind==="audio"){
            let audio=document.getElementById("vanlucRemoteAudio");
            if(!audio){audio=document.createElement("audio");audio.id="vanlucRemoteAudio";audio.autoplay=true;audio.playsInline=true;audio.setAttribute("playsinline","");document.body.appendChild(audio);}
            audio.srcObject=remoteAudioStream;
            audio.muted=false;
            audio.play().catch(function(error){console.warn("El navegador requiere interacción para reproducir el audio remoto:",error);vanlucCallStatus("Toca la pantalla para activar el audio de la llamada.");});
          }else if(vanlucCall && vanlucCall.mode==="video"){
            const remoteVideo=document.getElementById("vanlucRemoteVideo");
            if(remoteVideo){
              remoteVideo.muted=true;
              remoteVideo.srcObject=remoteVideoStream;
              remoteVideo.play().catch(function(){});
              const placeholder=document.getElementById("vanlucRemotePlaceholder");
              if(placeholder)placeholder.style.display="none";
              track.addEventListener("unmute",function(){const p=document.getElementById("vanlucRemotePlaceholder");if(p)p.style.display="none";});
              track.addEventListener("mute",function(){const p=document.getElementById("vanlucRemotePlaceholder");if(p)p.style.display="flex";});
            }
          }
          vanlucStopRingback();
        };
        pc.onconnectionstatechange=function(){
          if(!vanlucCall)return;
          if(pc.connectionState==="connected"){vanlucStopRingback();vanlucCallStatus(chatTranslate("calls.connected","Conexión establecida. Disfruta la llamada."));}
          if(pc.connectionState==="failed")vanlucCallStatus(chatTranslate("calls.connection_failed","No se pudo conectar. La red puede necesitar un servidor TURN."));
          if(pc.connectionState==="disconnected")vanlucCallStatus(chatTranslate("calls.connection_interrupted","Conexión interrumpida. Intentando recuperar…"));
        };
        if(vanlucCall && vanlucCall.localStream)vanlucCall.localStream.getTracks().forEach(function(track){pc.addTrack(track,vanlucCall.localStream);});
        return pc;
      }
      async function vanlucApplyQueuedCandidates() {
        if(!vanlucCall || !vanlucCall.pc || !vanlucCall.pc.remoteDescription)return;
        const queued=vanlucPendingCandidates.splice(0);
        for(const candidate of queued){try{await vanlucCall.pc.addIceCandidate(new RTCIceCandidate(candidate));}catch(error){console.warn("ICE pendiente:",error);}}
      }
      async function vanlucFlushOutgoingCandidates() {
        vanlucIceReady=true;
        const queued=vanlucOutgoingCandidates.splice(0);
        for(const candidate of queued){if(vanlucCall)await vanlucSendSignal("ice",candidate);}
      }
      async function vanlucHandleSignal(signal) {
        if(!signal || !currentSession || signal.recipient_id!==currentSession.user.id)return;
        // ICE can arrive while the offer handler is still awaiting the peer/profile.
        // Keep those candidates by call id instead of dropping them before vanlucCall exists.
        if(signal.signal_type==="ice" && (!vanlucCall || signal.call_id!==vanlucCall.id)){
          const early=vanlucEarlyIceSignals.get(signal.call_id)||[];
          if(early.length<64)early.push(signal.payload);
          vanlucEarlyIceSignals.set(signal.call_id,early);
          while(vanlucEarlyIceSignals.size>8)vanlucEarlyIceSignals.delete(vanlucEarlyIceSignals.keys().next().value);
          return;
        }
        if(signal.signal_type==="offer"){
          if(vanlucCallBusy || vanlucCall){
            if(vanlucCallBusy && vanlucIncomingOfferId===signal.call_id)return;
            const busyResult=await supabaseClient.from("vanluc_call_signals").insert({
              call_id:signal.call_id,conversation_id:signal.conversation_id,
              sender_id:currentSession.user.id,recipient_id:signal.sender_id,
              signal_type:"busy",payload:{}
            });
            if(busyResult.error)throw busyResult.error;
            return;
          }
          // Reserve the incoming-call slot before any network/profile await so duplicate
          // offers cannot race and open two incoming-call screens.
          vanlucCallBusy=true;
          vanlucIncomingOfferId=signal.call_id;
          vanlucStartRingback();
          try{
            const peer=await supabaseClient.rpc("vanluc_get_chat_peer",{p_conversation_id:signal.conversation_id});
            if(peer.error || peer.data!==signal.sender_id){vanlucIncomingOfferId=null;vanlucCallBusy=false;return;}
            const profile=await vanlucGetPeerProfile(signal.sender_id);
            const incomingName=profile.display_name||"Contacto Yootushii";
            if(document.getElementById("chatSection")?.hidden){document.getElementById("chatTabButton")?.click();}
            await chatOpenConversation(signal.conversation_id,incomingName);
            vanlucCall={id:signal.call_id,conversationId:signal.conversation_id,peerId:signal.sender_id,peerName:incomingName,peerAvatarUrl:profile.avatar_url||"",mode:(signal.payload&&signal.payload.mode)==="video"?"video":"audio",incomingOffer:signal.payload&&signal.payload.description};
            vanlucPendingCandidates=vanlucEarlyIceSignals.get(signal.call_id)||[];
            vanlucEarlyIceSignals.delete(signal.call_id);
            vanlucCallShow(vanlucCall.peerName,vanlucCall.mode,chatTranslate("calls.incoming","Te están llamando por YootushiiApp."),true,vanlucCall.peerAvatarUrl);
          }catch(error){
            vanlucIncomingOfferId=null;
            vanlucCallBusy=false;
            throw error;
          }
          return;
        }
        if(!vanlucCall || signal.call_id!==vanlucCall.id || signal.sender_id!==vanlucCall.peerId)return;
        if(signal.signal_type==="reject" || signal.signal_type==="busy"){
          vanlucStopRingback();
          vanlucCallStatus(signal.signal_type==="busy"?chatTranslate("calls.peer_busy","La persona está ocupada."):chatTranslate("calls.rejected","La llamada fue rechazada."));
          setTimeout(function(){vanlucEndCall(false);},1300);return;
        }
        if(signal.signal_type==="hangup"){
          vanlucStopRingback();vanlucCallStatus(chatTranslate("calls.peer_ended","La otra persona terminó la llamada."));setTimeout(function(){vanlucEndCall(false);},900);return;}
        if(signal.signal_type==="answer" && vanlucCall.pc){
          vanlucStopRingback();
          await vanlucCall.pc.setRemoteDescription(new RTCSessionDescription(signal.payload.description));
          await vanlucApplyQueuedCandidates();
        }
        if(signal.signal_type==="ice"){
          if(vanlucCall.pc && vanlucCall.pc.remoteDescription){
            try{await vanlucCall.pc.addIceCandidate(new RTCIceCandidate(signal.payload));}catch(error){console.warn("No se pudo añadir ICE:",error);}
          }else vanlucPendingCandidates.push(signal.payload);
        }
      }
      function vanlucStartCallSignalListener() {
        if(!supabaseClient || !currentSession || !currentSession.user || vanlucCallChannelStarting)return;
        vanlucCallChannelStarting=true;
        const previous=vanlucCallChannel;
        vanlucCallChannel=null;
        const uid=currentSession.user.id;
        const start=function(){
          vanlucCallChannel=supabaseClient.channel("vanluc-call-signals-"+uid)
            .on("postgres_changes",{event:"INSERT",schema:"public",table:"vanluc_call_signals",filter:"recipient_id=eq."+uid},function(payload){
              vanlucHandleSignal(payload.new).catch(function(error){console.error("Señal de llamada:",error);chatShowActionDialog(chatTranslate("calls.dialog_title","YOOTUSHII · LLAMADAS"),error.message||chatTranslate("calls.process_failed","No se pudo procesar la llamada."));});
            }).subscribe(function(status){
              if(status==="SUBSCRIBED")console.info("Yootushii: señalización de llamadas conectada.");
              if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Yootushii: señalización de llamadas interrumpida ("+status+"). Se intentará recuperar al volver la conexión.");
            });
          vanlucCallChannelStarting=false;
        };
        if(previous)supabaseClient.removeChannel(previous).then(start).catch(function(error){console.warn("No se pudo reemplazar el canal de llamadas:",error);start();});
        else start();
      }
      window.addEventListener("online",function(){
        if(currentSession && currentSession.user){
          console.info("Yootushii: conexión recuperada; reactivando señalización de llamadas.");
          vanlucStartCallSignalListener();
        }
      });
      async function vanlucBeginCall(mode) {
        if(!chatRequireSession())return;
        if(!activeChatId){chatShowActionDialog(chatTranslate("calls.open_chat_title","Abre una conversación"),chatTranslate("calls.open_chat_message","Para llamar, primero entra al chat de la persona."));return;}
        if(vanlucCallBusy || vanlucCall){chatShowActionDialog(chatTranslate("calls.in_progress_title","Llamada en curso"),chatTranslate("calls.in_progress_message","Ya existe una llamada activa en este dispositivo."));return;}
        if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection){
          chatShowActionDialog(chatTranslate("calls.unsupported_title","Dispositivo no compatible"),chatTranslate("calls.unsupported_message","Este navegador no permite acceder a cámara/micrófono o no admite WebRTC. Abre YootushiiApp desde Chrome actualizado y mediante HTTPS."));return;
        }
        vanlucCallBusy=true;
        vanlucStartRingback();
        try{
          const peer=await supabaseClient.rpc("vanluc_get_chat_peer",{p_conversation_id:activeChatId});
          if(peer.error)throw peer.error;
          const profile=await vanlucGetPeerProfile(peer.data);
          vanlucCall={id:crypto.randomUUID(),conversationId:activeChatId,peerId:peer.data,peerName:profile.display_name||activeChatTitle||"Contacto Yootushii",peerAvatarUrl:profile.avatar_url||"",mode:mode,cameraFacing:"user",localStream:null,pc:null};
          vanlucCallShow(vanlucCall.peerName,mode,chatTranslate("calls.permission_prefix","Solicitando permiso de ")+(mode==="video"?chatTranslate("calls.camera_and_microphone","cámara y micrófono…"):chatTranslate("calls.microphone","micrófono…")),false,vanlucCall.peerAvatarUrl);
          vanlucCall.localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:mode==="video"?{facingMode:{ideal:"user"},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}:false});
          if(mode==="video"){
            const local=document.getElementById("vanlucLocalVideo");
            if(local){local.srcObject=vanlucCall.localStream;local.play().catch(function(){});}vanlucApplyLocalMirror();
          }
          const pc=await vanlucCreatePeerConnection();
          const offer=await pc.createOffer();
          await pc.setLocalDescription(offer);
          await vanlucSendSignal("offer",{mode:mode,description:pc.localDescription.toJSON()});
          await vanlucFlushOutgoingCandidates();
          vanlucCallStatus(chatTranslate("calls.calling_prefix","Llamando a ")+activeChatTitle+chatTranslate("calls.calling_suffix","… Esperando respuesta."));
        }catch(error){
          vanlucStopRingback();
          await vanlucEndCall(false);
          chatShowActionDialog(chatTranslate("calls.start_failed_title","No se pudo iniciar la llamada"),error.message||chatTranslate("calls.permission_help","Revisa los permisos de cámara y micrófono."));
        }
      }
      async function vanlucAcceptIncoming() {
        if(!vanlucCall || !vanlucCall.incomingOffer)return;
        vanlucStopRingback();
        const call=vanlucCall;
        try{
          vanlucCallBusy=true;
          vanlucCallShow(call.peerName||chatTranslate("calls.connecting","Conectando…"),call.mode,chatTranslate("calls.permission_prefix","Solicitando permiso de ")+(call.mode==="video"?chatTranslate("calls.camera_and_microphone","cámara y micrófono…"):chatTranslate("calls.microphone","micrófono…")),false,call.peerAvatarUrl);
          call.localStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:call.mode==="video"?{facingMode:{ideal:"user"},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}:false});
          call.cameraFacing="user";
          if(call.mode==="video"){
            const local=document.getElementById("vanlucLocalVideo");
            if(local){local.srcObject=call.localStream;local.play().catch(function(){});}vanlucApplyLocalMirror();
          }
          const pc=await vanlucCreatePeerConnection();
          await pc.setRemoteDescription(new RTCSessionDescription(call.incomingOffer));
          await vanlucApplyQueuedCandidates();
          const answer=await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await vanlucSendSignal("answer",{description:pc.localDescription.toJSON()});
          await vanlucFlushOutgoingCandidates();
          vanlucCallStatus(chatTranslate("calls.connecting_peer","Conectando con la otra persona…"));
        }catch(error){
          chatShowActionDialog(chatTranslate("calls.accept_failed_title","No se pudo aceptar"),error.message||chatTranslate("calls.device_permission_help","Revisa los permisos del dispositivo."));
          await vanlucEndCall(true);
        }
      }
      async function vanlucRejectIncoming() {
        if(!vanlucCall)return;
        vanlucStopRingback();
        try{await vanlucSendSignal("reject",{});}catch(error){console.warn(error);}
        await vanlucEndCall(false);
      }
      async function vanlucEndCall(notifyPeer) {
        if(vanlucCallEnding)return;
        vanlucCallEnding=true;
        vanlucCallBusy=true;
        vanlucStopRingback();
        const call=vanlucCall;
        vanlucPendingCandidates=[];vanlucEarlyIceSignals.clear();vanlucOutgoingCandidates=[];vanlucIceReady=false;
        try{
          if(call && notifyPeer && currentSession){
            const result=await supabaseClient.from("vanluc_call_signals").insert({
              call_id:call.id,conversation_id:call.conversationId,
              sender_id:currentSession.user.id,recipient_id:call.peerId,
              signal_type:"hangup",payload:{}
            });
            if(result.error)throw result.error;
          }
        }catch(error){console.warn("No se pudo notificar el fin de la llamada:",error);}
        finally{
          if(call && call.pc){call.pc.onicecandidate=null;call.pc.ontrack=null;call.pc.close();}
          if(call && call.localStream)call.localStream.getTracks().forEach(function(track){track.stop();});
          const audio=document.getElementById("vanlucRemoteAudio");if(audio){audio.pause();audio.srcObject=null;audio.remove();}
          if(vanlucCall===call)vanlucCall=null;
          vanlucCallBusy=false;
          vanlucIncomingOfferId=null;
          vanlucCallEnding=false;
          vanlucCallHide();
        }
      }

      if (chatAudioCallButton) chatAudioCallButton.addEventListener("click", function(){vanlucBeginCall("audio");});
      if (chatVideoCallButton) chatVideoCallButton.addEventListener("click", function(){vanlucBeginCall("video");});
      window.YootushiiGetActiveCallTarget = function () {
        return activeChatId ? (activeChatTitle || (chatActiveName && chatActiveName.textContent) || "Contacto Yootushii") : "";
      };
      window.YootushiiStartCall = function (mode) {
        if (mode !== "audio" && mode !== "video") return;
        return vanlucBeginCall(mode);
      };
      // Receptor permanente de llamadas entrantes mientras la sesión esté autenticada.
      vanlucStartCallSignalListener();


      function chatRoomPreferences(){try{return JSON.parse(localStorage.getItem("yootushiiChatRoomPreferences")||"{}");}catch(e){return {};}}
      function chatApplyRoomSettings(){
        const p=chatRoomPreferences(),font=p.font||"Arial, Helvetica, sans-serif",size=p.size||"15",bg=p.background||"#0b1d2c",accent=p.accent||"#F2A900",wall=p.wallpaper||"guajira";
        chatMessages.style.setProperty("--vanluc-chat-font",font);chatMessages.style.setProperty("--vanluc-chat-size",size+"px");chatMessages.style.setProperty("--vanluc-chat-bg",bg);chatMessages.style.setProperty("--vanluc-chat-accent",accent);chatMessages.dataset.wallpaper=wall;
        const conversation=document.querySelector("#chatSection .chat-conversation");if(conversation)conversation.style.background=bg;
      }
      function chatShowRoomSettings(){
        const tr=(key,fallback)=>window.YootushiiI18n?.t(key)||fallback;
        let modal=document.getElementById("vanlucRoomSettings");if(modal){modal.remove();return;}
        const p=chatRoomPreferences();modal=document.createElement("div");modal.id="vanlucRoomSettings";
        modal.style.cssText="position:fixed;inset:0;z-index:800;display:flex;align-items:center;justify-content:center;padding:14px;background:#000c;backdrop-filter:blur(10px);overflow:auto";
        modal.innerHTML=`<div style="width:min(100%,390px);max-height:92dvh;overflow:auto;padding:18px;border:1px solid #287ac0;border-radius:18px;background:linear-gradient(145deg,#122943,#07111f);color:#fff;box-shadow:0 18px 50px #000b">
        <h3 style="margin:0 0 5px;color:#F2A900">${tr("room.title","ESTILO DE TU CHAT")}</h3><p style="margin:0 0 14px;color:#a9c9e9;font-size:12px">${tr("room.description","Personaliza tu sala con los colores de YootushiiApp.")}</p>
        <label style="display:block;margin:12px 0 7px;font-weight:800">${tr("room.wallpaper_label","DISEÑO DEL FONDO")}</label>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px" id="vanlucWallpaperChoices"><button type="button" data-wall="signature" class="vl-wall-choice">${tr("room.wall_terracotta","✦ Terracota")}</button><button type="button" data-wall="soundwave" class="vl-wall-choice">${tr("room.wall_dunes","〰 Dunas")}</button><button type="button" data-wall="aurora" class="vl-wall-choice">${tr("room.wall_sun","☀ Sol guajiro")}</button><button type="button" data-wall="guajira" class="vl-wall-choice">${tr("room.wall_guajira","🌵 Paisaje de La Guajira")}</button><button type="button" data-wall="orbit" class="vl-wall-choice">${tr("room.wall_caribbean","≈ Mar Caribe")}</button></div>
        <label style="display:block;margin:14px 0 7px;font-weight:800">${tr("room.color_label","COLOR DEL DISEÑO")}</label>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px" id="vanlucRoomColors">
        <button type="button" class="vl-room-color" data-bg="#0b1d2c" data-accent="#F2A900" aria-label="${tr("room.color_black_yellow","Negro y amarillo")}" style="background:linear-gradient(135deg,#0b1d2c 50%,#F2A900 50%)"></button><button type="button" class="vl-room-color" data-bg="#10243a" data-accent="#0F4C81" aria-label="${tr("room.color_blue","Azul eléctrico")}" style="background:linear-gradient(135deg,#10243a 50%,#0F4C81 50%)"></button><button type="button" class="vl-room-color" data-bg="#24152f" data-accent="#c69aff" aria-label="${tr("room.color_violet","Violeta")}" style="background:linear-gradient(135deg,#24152f 50%,#c69aff 50%)"></button><button type="button" class="vl-room-color" data-bg="#202020" data-accent="#f4f4f4" aria-label="${tr("room.color_graphite","Grafito")}" style="background:linear-gradient(135deg,#202020 50%,#f4f4f4 50%)"></button><button type="button" class="vl-room-color" data-bg="#183027" data-accent="#71d6a2" aria-label="${tr("room.color_green","Verde profundo")}" style="background:linear-gradient(135deg,#183027 50%,#71d6a2 50%)"></button><button type="button" class="vl-room-color" data-bg="#321b19" data-accent="#D94E34" aria-label="${tr("room.color_copper","Cobre")}" style="background:linear-gradient(135deg,#321b19 50%,#D94E34 50%)"></button><button type="button" class="vl-room-color" data-bg="#20213b" data-accent="#9daaff" aria-label="${tr("room.color_indigo","Índigo")}" style="background:linear-gradient(135deg,#20213b 50%,#9daaff 50%)"></button><button type="button" class="vl-room-color" data-bg="#30251a" data-accent="#f3c77b" aria-label="${tr("room.color_amber","Ámbar")}" style="background:linear-gradient(135deg,#30251a 50%,#f3c77b 50%)"></div>
        <label style="display:block;margin:14px 0 7px;font-weight:800">${tr("room.font_label","TIPOGRAFÍA")}</label><select id="vanlucRoomFont" style="width:100%;padding:12px;border-radius:10px;background:#0a1728;color:#fff;border:1px solid #287ac0"><option value="Arial, Helvetica, sans-serif">${tr("room.font_arial","Arial · Limpia")}</option><option value="system-ui, sans-serif">${tr("room.font_system","Sistema · Moderna")}</option><option value="Verdana, Geneva, sans-serif">${tr("room.font_verdana","Verdana · Amplia")}</option><option value="Tahoma, Geneva, sans-serif">${tr("room.font_tahoma","Tahoma · Compacta")}</option><option value="Trebuchet MS, sans-serif">${tr("room.font_trebuchet","Trebuchet · Suave")}</option><option value="Georgia, serif">${tr("room.font_georgia","Georgia · Elegante")}</option><option value="Palatino Linotype, Book Antiqua, serif">${tr("room.font_palatino","Palatino · Editorial")}</option><option value="Times New Roman, serif">${tr("room.font_times","Times · Clásica")}</option><option value="Courier New, monospace">${tr("room.font_courier","Courier · Técnica")}</option><option value="Lucida Console, monospace">${tr("room.font_lucida","Lucida · Digital")}</option><option value="cursive">${tr("room.font_handwriting","Manuscrita · Sistema")}</option></select>
        <label style="display:block;margin:14px 0 7px;font-weight:800">${tr("room.size_label","TAMAÑO DE LETRA")}</label><select id="vanlucRoomSize" style="width:100%;padding:12px;border-radius:10px;background:#0a1728;color:#fff;border:1px solid #287ac0"><option value="11">11 px</option><option value="12">12 px</option><option value="13">13 px</option><option value="14">14 px</option><option value="15">${tr("room.size_normal","15 px · Normal")}</option><option value="16">16 px</option><option value="18">18 px</option><option value="20">20 px</option><option value="22">22 px</option><option value="24">24 px</option></select>
        <div class="vl-room-preview" id="vanlucRoomPreview"><div style="font-weight:900;color:#F2A900;letter-spacing:3px">YOOTUSHII</div><div id="vanlucRoomPreviewText" style="margin-top:6px">${tr("room.preview","Nuestra palabra nos conecta.")}</div></div>
        <div style="display:flex;gap:8px;margin-top:16px"><button id="vanlucRoomSave" type="button" style="flex:1;padding:13px;border:0;border-radius:10px;background:#F2A900;color:#080b10;font-weight:900">${tr("common.save_changes","GUARDAR CAMBIOS")}</button><button id="vanlucRoomCancel" type="button" style="padding:13px;border:1px solid #4a83b5;border-radius:10px;background:transparent;color:#fff">${tr("common.close","CERRAR")}</button></div></div>`;
        document.body.appendChild(modal);
        const font=modal.querySelector("#vanlucRoomFont"),size=modal.querySelector("#vanlucRoomSize"),preview=modal.querySelector("#vanlucRoomPreviewText"),previewBox=modal.querySelector("#vanlucRoomPreview");
        let background=p.background||"#0b1d2c",accent=p.accent||"#F2A900",wallpaper=p.wallpaper||"signature";
        font.value=p.font||"Arial, Helvetica, sans-serif";size.value=p.size||"15";
        const updatePreview=()=>{preview.style.fontFamily=font.value;preview.style.fontSize=size.value+"px";previewBox.style.background=background;previewBox.style.borderColor=accent;previewBox.style.boxShadow="0 0 22px "+accent+"22";};
        modal.querySelectorAll("[data-wall]").forEach(btn=>{btn.classList.toggle("selected",btn.dataset.wall===wallpaper);btn.addEventListener("click",()=>{wallpaper=btn.dataset.wall;modal.querySelectorAll("[data-wall]").forEach(b=>b.classList.toggle("selected",b===btn));});});
        modal.querySelectorAll("[data-bg]").forEach(btn=>{btn.setAttribute("aria-pressed",String(btn.dataset.bg===background));btn.addEventListener("click",()=>{background=btn.dataset.bg;accent=btn.dataset.accent;modal.querySelectorAll("[data-bg]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));updatePreview();});});
        font.addEventListener("change",updatePreview);size.addEventListener("change",updatePreview);updatePreview();
        modal.querySelector("#vanlucRoomSave").addEventListener("click",()=>{localStorage.setItem("yootushiiChatRoomPreferences",JSON.stringify({font:font.value,size:size.value,background,accent,wallpaper}));chatApplyRoomSettings();modal.remove();});
        modal.querySelector("#vanlucRoomCancel").addEventListener("click",()=>modal.remove());modal.addEventListener("click",e=>{if(e.target===modal)modal.remove();});
      }
      if (chatMoreButton) chatMoreButton.addEventListener("click", function () {
        let menu = document.getElementById("vanlucChatMoreMenu");
        if (menu) { if(menu.__dismissHandler)document.removeEventListener("click",menu.__dismissHandler,true); if(menu.__escapeHandler)document.removeEventListener("keydown",menu.__escapeHandler); menu.remove(); chatMoreButton.setAttribute("aria-expanded","false"); return; }
        menu = document.createElement("section");
        menu.id = "vanlucChatMoreMenu";
        menu.setAttribute("role","dialog");
        const tr=(key,fallback)=>window.YootushiiI18n?.t(key)||fallback;
        menu.setAttribute("aria-label",tr("menu.accessibility_label","Opciones de YootushiiApp"));
        menu.style.cssText = "position:fixed;z-index:950;top:calc(66px + env(safe-area-inset-top));right:10px;width:min(340px, calc(100vw - 20px));max-height:calc(100dvh - 92px);overflow:auto;padding:14px;border:1px solid rgba(242,169,0,.42);border-radius:20px;background:linear-gradient(155deg,#12314B,#071827 78%);box-shadow:0 18px 54px #000c;color:#FAF3E3";
        const style=document.createElement("style");
        style.textContent="#vanlucChatMoreMenu .yoo-menu-eyebrow{display:block;color:#F2A900;font-size:10px;font-weight:900;letter-spacing:2px;margin:2px 0 8px}#vanlucChatMoreMenu .yoo-menu-title{font-size:18px;font-weight:900;margin:0 0 12px}#vanlucChatMoreMenu .yoo-menu-list{display:grid;gap:7px}#vanlucChatMoreMenu .yoo-menu-icon svg{width:16px;height:16px;display:block;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}#vanlucChatMoreMenu button{width:100%;display:flex;align-items:center;gap:10px;text-align:left;padding:12px;border:1px solid #ffffff12;border-radius:12px;background:#ffffff09;color:#FAF3E3;font:inherit;font-size:13px;font-weight:750}#vanlucChatMoreMenu button:active{background:#D94E3433}#vanlucChatMoreMenu button .yoo-menu-icon{width:30px;height:30px;flex:0 0 30px;display:grid;place-items:center;border-radius:50%;background:#F2A90018;color:#F2A900}#vanlucChatMoreMenu button .yoo-menu-copy{display:grid;gap:2px}#vanlucChatMoreMenu button small{font-size:10px;font-weight:500;color:#a9c0cf}#vanlucChatMoreMenu .yoo-menu-back{margin-bottom:12px;border-color:#F2A90035;color:#F2A900}#vanlucChatMoreMenu .yoo-menu-foot{margin:12px 2px 0;color:#8fa9b9;font-size:10px;line-height:1.5}";
        menu.appendChild(style);
        const menuIconPaths={
          "☰":'<path d="M4 5.5h16v11H9l-5 3z"/><path d="M8 9h8M8 13h5"/>',
          "◈":'<path d="M12 3 20 7v5c0 4.5-3.2 7.7-8 9-4.8-1.3-8-4.5-8-9V7z"/><path d="m9 12 2 2 4-4"/>',
          "◎":'<circle cx="12" cy="8" r="3.2"/><path d="M5 20c.5-3.2 2.8-5 7-5s6.5 1.8 7 5"/>',
          "♧":'<path d="M18 9a6 6 0 0 0-12 0c0 7-2 7-2 8h16c0-1-2-1-2-8"/><path d="M10 21h4"/>',
          "文":'<circle cx="12" cy="12" r="9"/><path d="M3.5 9h17M3.5 15h17M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
          "✦":'<path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
          "⌕":'<circle cx="10.8" cy="10.8" r="6.5"/><path d="m16 16 4.5 4.5"/>',
          "↓":'<path d="M12 3v13M7 11l5 5 5-5M4 21h16"/>',
          "⊘":'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
          "◷":'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
          "＠":'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M15.5 12v2a2 2 0 0 0 4 0v-2"/>',
          "⌑":'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
          "☎":'<path d="M7 3.8 10 7l-2 2.2a14 14 0 0 0 6.8 6.8l2.2-2 3.2 3c.4.4.4 1 0 1.4l-1.7 1.7c-.7.7-1.7 1-2.7.7A18.5 18.5 0 0 1 3.2 9.1c-.3-1 0-2 .7-2.7l1.7-1.7c.4-.4 1-.4 1.4 0Z"/>',
          "⌘":'<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/><path d="M10 7h4M7 10v4M17 10v4M10 17h4"/>',
          "盾":'<path d="M12 3 20 6v6c0 4.2-3.1 7.3-8 9-4.9-1.7-8-4.8-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
          "↪":'<path d="M10 7 15 12l-5 5"/><path d="M15 12H4"/><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/>',
          "default":'<circle cx="12" cy="12" r="7"/>'
        };
        const menuIconSvg=(key)=>'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(menuIconPaths[key]||menuIconPaths.default)+'</svg>';
        const renderHome=()=>{
          menu.querySelector(".yoo-menu-content")?.remove();
          const content=document.createElement("div");content.className="yoo-menu-content";
          content.innerHTML='<span class="yoo-menu-eyebrow">YOOTUSHIIAPP · AJUSTES</span><h3 class="yoo-menu-title">'+tr("menu.home_title","¿Qué quieres hacer?")+'</h3><div class="yoo-menu-list"><button data-page="chat"><span class="yoo-menu-icon">☰</span><span class="yoo-menu-copy">'+tr("menu.chats","Chats y conversación")+'<small>'+tr("menu.chats_hint","Buscar mensajes y personalizar la sala")+'</small></span></button><button data-page="privacy"><span class="yoo-menu-icon">◈</span><span class="yoo-menu-copy">'+tr("menu.privacy","Privacidad")+'<small>'+tr("menu.privacy_hint","Controles de seguridad y mensajes")+'</small></span></button><button data-page="account"><span class="yoo-menu-icon">◎</span><span class="yoo-menu-copy">'+tr("menu.account","Cuenta")+'<small>'+tr("menu.account_hint","Identidad, acceso y sesión")+'</small></span></button><button data-page="notifications"><span class="yoo-menu-icon">♧</span><span class="yoo-menu-copy">'+tr("settings.notifications","Notificaciones")+'<small>'+tr("menu.notifications_hint","Avisos de mensajes y llamadas")+'</small></span></button><button data-page="language"><span class="yoo-menu-icon">文</span><span class="yoo-menu-copy">'+tr("settings.language","Idioma")+'<small>'+tr("menu.language_hint","Elige el idioma de la aplicación")+'</small></span></button><button data-page="updates"><span class="yoo-menu-icon">✦</span><span class="yoo-menu-copy">'+tr("menu.updates","Actualizaciones")+'<small>'+tr("menu.updates_hint","Novedades de YootushiiApp")+'</small></span></button></div><p class="yoo-menu-foot">'+tr("menu.language_note","Wayuunaiki está en revisión comunitaria; lo no traducido aparece en español.")+'</p>';
          content.querySelectorAll(".yoo-menu-icon").forEach(node=>{const key=node.textContent.trim();node.innerHTML=menuIconSvg(key);});
          menu.appendChild(content);
        };
        const renderPage=(page)=>{
          menu.querySelector(".yoo-menu-content")?.remove();
          const content=document.createElement("div");content.className="yoo-menu-content";
          const pages={
            chat:{title:tr("menu.chat_title","Chats y conversación"),items:[["customize","✦",tr("menu.customize","Personalizar sala"),tr("menu.customize_hint","Ajustar la apariencia de esta conversación")],["search","⌕",tr("menu.search_chat","Buscar en conversación"),tr("menu.search_chat_hint","Encontrar una palabra entre los mensajes cargados")],["latest","↓",tr("menu.latest","Ir al último mensaje"),tr("menu.latest_hint","Volver al final del chat")],["clear-chat","⊘","Vaciar chat","Ocultar los mensajes de esta conversación solo en este dispositivo"]]},
            privacy:{title:tr("menu.privacy_title","Privacidad"),items:[["blocked","⊘",tr("menu.blocked","Contactos bloqueados"),tr("menu.blocked_hint","Control de bloqueo: todavía no conectado")],["temporary","◷",tr("menu.temporary","Mensajes temporales"),tr("menu.temporary_hint","Duración automática: todavía no conectada")]]},
            account:{title:tr("menu.account_title","Cuenta"),items:[["username","＠",tr("menu.username","Nombre de usuario"),tr("menu.username_hint","Editar tu identificador @")],["password","⌑",tr("menu.password","Contraseña"),tr("menu.password_hint","Abrir el acceso seguro de la cuenta")],["phone","☎",tr("menu.phone","Cambiar número"),tr("menu.phone_hint","Cambio seguro de número: en preparación")],["passkey","⌘",tr("menu.passkey","Clave de acceso"),tr("menu.passkey_hint","Inicio con passkey: en preparación")],["security","盾",tr("menu.security","Notificaciones de seguridad"),tr("menu.security_hint","Avisos de seguridad: en preparación")],["logout","↪",tr("menu.logout","Cerrar sesión"),tr("menu.logout_hint","Salir de esta cuenta en este dispositivo")]]},
            notifications:{title:tr("menu.notifications_title","Notificaciones"),items:[["enable-notifications","♧",tr("menu.enable_notifications","Activar notificaciones"),tr("menu.enable_notifications_hint","Permitir avisos mientras YootushiiApp esté abierto")]]},
            updates:{title:tr("menu.updates_title","Actualizaciones"),items:[["updates-info","✦",tr("menu.updates_info","Novedades de la aplicación"),tr("menu.updates_info_hint","Consulta el estado de las funciones y mejoras")]]},
            language:{title:tr("settings.language","Idioma"),items:[]}
          };
          const data=pages[page];if(!data)return;
          const back=document.createElement("button");back.type="button";back.className="yoo-menu-back";back.textContent="‹  Volver a opciones";back.addEventListener("click",renderHome);content.appendChild(back);
          const eyebrow=document.createElement("span");eyebrow.className="yoo-menu-eyebrow";eyebrow.textContent=tr("menu.brand_label","YOOTUSHIIAPP");content.appendChild(eyebrow);
          const title=document.createElement("h3");title.className="yoo-menu-title";title.textContent=data.title;content.appendChild(title);
          if(page==="language"){
            const label=document.createElement("label");label.textContent=tr("menu.select_language","Selecciona el idioma");label.style.cssText="display:block;margin:8px 0;color:#FAF3E3;font-size:13px;font-weight:800";
            const select=document.createElement("select");select.id="yooLanguageSelect";select.style.cssText="width:100%;padding:13px;border:1px solid #F2A90066;border-radius:12px;background:#0b2235;color:#FAF3E3;font:inherit";
            (window.YootushiiI18n?.getLanguages()||[{code:"es",label:"Español"},{code:"en",label:"English"},{code:"guc",label:"Wayuunaiki"}]).forEach(item=>{const option=document.createElement("option");option.value=item.code;option.textContent=item.label;select.appendChild(option);});
            select.value=window.YootushiiI18n?.getLanguage()||"es";
            select.addEventListener("change",async()=>{await window.YootushiiI18n?.setLanguage(select.value);renderPage("language");});
            label.appendChild(select);content.appendChild(label);
            const note=document.createElement("p");note.className="yoo-menu-foot";note.textContent=tr("menu.language_note","Wayuunaiki está en revisión comunitaria; lo no traducido aparece en español.");content.appendChild(note);
            menu.appendChild(content);return;
          }
          const list=document.createElement("div");list.className="yoo-menu-list";
          data.items.forEach(([action,icon,label,description])=>{
            const button=document.createElement("button");button.type="button";button.dataset.action=action;
            const glyph=document.createElement("span");glyph.className="yoo-menu-icon";glyph.innerHTML=menuIconSvg(icon);
            const copy=document.createElement("span");copy.className="yoo-menu-copy";
            const name=document.createElement("span");name.textContent=label;
            const hint=document.createElement("small");hint.textContent=description;
            copy.append(name,hint);button.append(glyph,copy);list.appendChild(button);
          });
          content.appendChild(list);menu.appendChild(content);
        };
        renderHome();document.body.appendChild(menu);chatMoreButton.setAttribute("aria-expanded","true");
        menu.setAttribute("aria-modal","true");
        menu.addEventListener("click",function(event){
          const page=event.target.closest("[data-page]")?.dataset.page;
          if(page){renderPage(page);return;}
          const action=event.target.closest("[data-action]")?.dataset.action;if(!action)return;
          menu.remove();if(menu.__dismissHandler)document.removeEventListener("click",menu.__dismissHandler,true);if(menu.__escapeHandler)document.removeEventListener("keydown",menu.__escapeHandler);chatMoreButton.setAttribute("aria-expanded","false");
          if(action==="customize"){chatShowRoomSettings();return;}
          if(action==="clear-chat"){chatClearConversationForDevice();return;}
          if(action==="latest"){chatMessages.scrollTo({top:chatMessages.scrollHeight,behavior:"smooth"});return;}
          if(action==="search"){
            const term=window.prompt(chatTranslate("dialogs.search_prompt","¿Qué palabra quieres buscar en esta conversación?"));
            if(term){const needle=term.toLocaleLowerCase();const found=[...chatMessages.querySelectorAll(".chat-bubble")].find(el=>el.textContent.toLocaleLowerCase().includes(needle));if(found){found.scrollIntoView({behavior:"smooth",block:"center"});found.style.outline="2px solid #F2A900";setTimeout(()=>found.style.outline="",1800);}else chatShowActionDialog(chatTranslate("dialogs.no_results_title","Sin resultados"),chatTranslate("dialogs.no_results_message","No encontré esa palabra entre los mensajes que están cargados en esta conversación."));}
            return;
          }
          if(action==="username"){
            const field=document.getElementById("chatHandleInput");field?.scrollIntoView({behavior:"smooth",block:"center"});field?.focus();chatShowActionDialog(chatTranslate("dialogs.identity_title","Tu identidad Yootushii"),chatTranslate("dialogs.identity_message","Puedes editar tu identificador @ en la sección Tu identidad Yootushii. Guarda los cambios para aplicarlos."));return;
          }
          if(action==="password"){window.location.href="auth.html";return;}
          if(action==="logout"){document.getElementById("exitChat")?.click();return;}
          if(action==="enable-notifications"){document.getElementById("chatEnableNotifications")?.click();return;}
          const messages={
            blocked:[chatTranslate("dialogs.blocked_title","Contactos bloqueados"),chatTranslate("dialogs.blocked_message","La pantalla de bloqueo todavía no está conectada. No hemos cambiado ni creado permisos o tablas.")],
            temporary:[chatTranslate("dialogs.temporary_title","Mensajes temporales"),chatTranslate("dialogs.temporary_message","La configuración de duración automática aún no está conectada. Tus mensajes actuales no se modificarán.")],
            phone:[chatTranslate("dialogs.phone_title","Cambiar número"),chatTranslate("dialogs.phone_message","El cambio seguro de número requiere un flujo de verificación y recuperación. Aún no está habilitado; no cambies tu número desde aquí.")],
            passkey:[chatTranslate("dialogs.passkey_title","Clave de acceso"),chatTranslate("dialogs.passkey_message","El inicio de sesión con clave de acceso todavía no está implementado.")],
            security:[chatTranslate("dialogs.security_title","Notificaciones de seguridad"),chatTranslate("dialogs.security_message","Los avisos de seguridad de cuenta todavía no están conectados.")],
            "updates-info":[chatTranslate("dialogs.updates_title","Actualizaciones YootushiiApp"),chatTranslate("dialogs.updates_message","Esta sección está preparada en el menú. El centro de novedades se conectará cuando la pantalla de actualizaciones esté implementada.")]
          };
          const message=messages[action];if(message)chatShowActionDialog(message[0],message[1]);
        });
        const dismiss=function(event){
          const eventPath=typeof event.composedPath==="function"?event.composedPath():[];
          const clickedInsideMenu=menu.contains(event.target)||eventPath.includes(menu);
          if(!clickedInsideMenu&&event.target!==chatMoreButton){
            menu.remove();document.removeEventListener("click",dismiss,true);document.removeEventListener("keydown",closeOnEscape);
            chatMoreButton.setAttribute("aria-expanded","false");
          }
        };
        const closeOnEscape=function(event){if(event.key==="Escape"){menu.remove();document.removeEventListener("click",dismiss,true);document.removeEventListener("keydown",closeOnEscape);chatMoreButton.setAttribute("aria-expanded","false");chatMoreButton.focus();}};
        menu.__dismissHandler=dismiss;menu.__escapeHandler=closeOnEscape;
        document.addEventListener("keydown",closeOnEscape);
        menu.querySelector("button")?.focus();
        // Capture phase checks the original target before a page click replaces its parent node.
        setTimeout(()=>document.addEventListener("click",dismiss,true),0);
      });
      async function chatOpenConversation(conversationId, title) {
        if (!chatRequireSession()) return;
        activeChatId = conversationId;
        activeChatTitle = title || "Conversación";
        try { const alias=localStorage.getItem("yootushii.chat.alias."+currentSession.user.id+"."+conversationId); if(alias) activeChatTitle=alias; } catch(e) {}
        activeChatPeerId = null; activeChatPeerProfile = null;
        chatMessages.style.filter = "";
        if (chatActiveName) chatActiveName.textContent = activeChatTitle;
        chatSectionElement.classList.add("chat-in-conversation");
        document.querySelector("#chatSection .chat-conversation")?.removeAttribute("hidden");
        const peerAvatar = document.getElementById("chatPeerAvatar");
        const peerFallback = document.getElementById("chatPeerAvatarFallback");
        if (peerAvatar) { peerAvatar.hidden = true; peerAvatar.removeAttribute("src"); }
        if (peerFallback) { peerFallback.hidden = false; peerFallback.textContent = (activeChatTitle.trim().charAt(0) || "V").toUpperCase(); }
        try {
          const peerResult = await supabaseClient.rpc("vanluc_get_chat_peer", {p_conversation_id: conversationId});
          if (!peerResult.error && peerResult.data) {
            activeChatPeerId = peerResult.data;
            const peerProfile = await vanlucGetPeerProfile(peerResult.data);
            activeChatPeerProfile = peerProfile || null;
            if (peerAvatar && peerProfile.avatar_url) {
              peerAvatar.src = peerProfile.avatar_url;
              peerAvatar.hidden = false;
              if (peerFallback) peerFallback.hidden = true;
              peerAvatar.onerror = function(){peerAvatar.hidden=true;if(peerFallback)peerFallback.hidden=false;};
            }
            if (peerProfile.display_name && chatActiveName) chatActiveName.textContent = peerProfile.display_name;
          }
        } catch (error) { console.warn("No se pudo mostrar la foto del contacto:", error); }
        chatApplyRoomSettings();
        chatComposeInput.disabled = false; chatSendButton.disabled = false;
        [chatAttachButton, chatEmojiButton].forEach(function(button){ if(button) button.disabled = false; });
        chatSetStatus("");
        if (activeChatChannel) { await supabaseClient.removeChannel(activeChatChannel); activeChatChannel = null; }
        await chatLoadMessages(conversationId);
        activeChatChannel = supabaseClient.channel("vanluc-chat-" + conversationId)
          .on("postgres_changes", {event:"INSERT", schema:"public", table:"vanluc_messages", filter:"conversation_id=eq." + conversationId}, function(payload) {
            if (!payload.new || payload.new.sender_id === currentSession.user.id || new Date(payload.new.created_at||0).getTime()<=chatGetClearBefore(conversationId)) return;
            if (!chatMessages.querySelector('[data-message-id="' + payload.new.id + '"]')) {
              chatRenderMessage(payload.new);
              chatMessages.scrollTop = chatMessages.scrollHeight;
            }
          }).subscribe();
      }
      function chatShowPeerProfile(){
        if(!activeChatId||!activeChatPeerId){chatShowActionDialog("Perfil del contacto","No se pudo identificar este contacto. Cierra y vuelve a abrir la conversación.");return;}
        document.getElementById("vanlucPeerProfileBackdrop")?.remove();
        const backdrop=document.createElement("div");backdrop.id="vanlucPeerProfileBackdrop";backdrop.className="vanluc-peer-profile-backdrop";
        const panel=document.createElement("section");panel.className="vanluc-peer-profile";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label","Perfil del contacto");
        const head=document.createElement("header");head.className="vanluc-peer-profile-head";
        const close=document.createElement("button");close.type="button";close.className="vanluc-peer-profile-close";close.textContent="×";close.setAttribute("aria-label","Cerrar perfil");close.onclick=()=>backdrop.remove();
        const photo=document.createElement("img");photo.className="vanluc-peer-profile-photo";photo.alt="Foto de perfil";photo.src=activeChatPeerProfile?.avatar_url||"";photo.hidden=!photo.src;photo.onerror=()=>photo.hidden=true;
        const name=document.createElement("h2");name.textContent=activeChatPeerProfile?.display_name||activeChatTitle||"Contacto";
        const handle=document.createElement("p");handle.textContent=activeChatPeerProfile?.handle?"@"+activeChatPeerProfile.handle:"Contacto de Yootushii";head.append(close,photo,name,handle);panel.append(head);
        const filesSection=document.createElement("section");filesSection.className="vanluc-peer-profile-section";const filesTitle=document.createElement("h3");filesTitle.textContent="ARCHIVOS MULTIMEDIA, ENLACES Y DOCUMENTOS";const files=document.createElement("div");files.className="vanluc-peer-files";const loading=document.createElement("p");loading.textContent="Cargando archivos…";files.append(loading);filesSection.append(filesTitle,files);panel.append(filesSection);
        const options=document.createElement("section");options.className="vanluc-peer-profile-section";const optionsTitle=document.createElement("h3");optionsTitle.textContent="AJUSTES DEL CONTACTO";options.append(optionsTitle);
        const addOption=(icon,title,detail,fn,danger)=>{const b=document.createElement("button");b.type="button";b.className="vanluc-peer-profile-row"+(danger?" danger":"");const mark=document.createElement("span");mark.className="profile-icon";mark.textContent=icon;const copy=document.createElement("span");const strong=document.createElement("b");strong.textContent=title;const small=document.createElement("small");small.textContent=detail;copy.append(strong,small);b.append(mark,copy);b.addEventListener("click",fn);options.append(b);return b;};
        const storage=addOption("▣","Administrar almacenamiento","Calculando…",()=>{});
        addOption("♧","Notificaciones","Activar avisos de mensajes en este dispositivo",async()=>{if(!("Notification" in window)){chatShowActionDialog("Notificaciones","Este navegador no admite notificaciones.");return;}const p=Notification.permission==="default"?await Notification.requestPermission():Notification.permission;if(p==="granted"){chatStartNotificationListener();chatShowActionDialog("Notificaciones activas","Los avisos de mensajes se mostrarán mientras YootushiiApp esté abierto o el navegador permita ejecutar la página en segundo plano.");}else chatShowActionDialog("Notificaciones","No se concedió el permiso. Puedes habilitarlo en los ajustes del sitio.");});
        addOption("◉","Restringir y ocultar este chat en el dispositivo","Ocultar el contenido en esta pantalla",()=>{if(!confirm("¿Ocultar el contenido de este chat en este dispositivo? No bloquea al contacto ni borra mensajes."))return;chatMessages.style.filter="blur(12px)";backdrop.remove();chatShowActionDialog("Chat oculto","El contenido quedó difuminado en esta pantalla. Al volver a abrir el chat se mostrará normalmente.");});
        addOption("⊘","Bloquear este contacto","Pendiente de conectar el bloqueo seguro",()=>chatShowActionDialog("Bloqueo pendiente","El bloqueo real aún no está conectado al servicio. No se ha bloqueado a nadie."),true);
        addOption("⌫","Vaciar chat","Solo en este dispositivo",()=>{backdrop.remove();chatClearConversationForDevice();});
        addOption("↗","Compartir este chat","Compartir texto de los mensajes cargados",async()=>{const text=[...chatMessages.querySelectorAll(".chat-bubble")].map(x=>x.innerText).join("\n");if(!text){chatShowActionDialog("Chat vacío","No hay mensajes cargados.");return;}try{if(navigator.share)await navigator.share({title:"Conversación · YootushiiApp",text});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);chatShowActionDialog("Copiado","Se copiaron los mensajes cargados.");}else chatShowActionDialog("No disponible","Este navegador no permite compartir ni copiar.");}catch(e){if(e.name!=="AbortError")chatShowActionDialog("No se pudo compartir",e.message);}});
        addOption("✎","Editar este chat","Cambiar el nombre visible en este dispositivo",()=>{const next=prompt("Nombre personalizado:",activeChatTitle);if(!next||!next.trim())return;activeChatTitle=next.trim().slice(0,60);chatActiveName.textContent=activeChatTitle;try{localStorage.setItem("yootushii.chat.alias."+currentSession.user.id+"."+activeChatId,activeChatTitle);}catch(e){}name.textContent=activeChatTitle;});
        panel.append(options);backdrop.append(panel);document.body.append(backdrop);backdrop.addEventListener("click",e=>{if(e.target===backdrop)backdrop.remove();});
        supabaseClient.from("vanluc_messages").select("body").eq("conversation_id",activeChatId).order("created_at",{ascending:false}).limit(300).then(async result=>{
          if(result.error){loading.textContent="No se pudieron cargar los archivos.";return;}files.replaceChildren();let count=0,bytes=0,links=0;
          for(const row of (result.data||[])){const body=row.body||"";if(body.startsWith("VANLUC_MEDIA:")){let item;try{item=JSON.parse(body.slice(13));}catch(e){}if(!item?.path)continue;count++;bytes+=Number(item.size)||0;const a=document.createElement("a");a.className="vanluc-peer-file";a.href="#";a.textContent=(item.kind==="image"?"▧ ":item.kind==="video"?"▷ ":item.kind==="audio"?"♫ ":"▤ ")+(item.name||"Archivo");a.onclick=async e=>{e.preventDefault();const signed=await supabaseClient.storage.from("vanluc-chat-media").createSignedUrl(item.path,3600);if(signed.error){chatShowActionDialog("Archivo no disponible",signed.error.message);return;}window.open(signed.data.signedUrl,"_blank","noopener");};files.append(a);}else{for(const url of (body.match(/https?:\/\/[^\s]+/g)||[])){links++;const a=document.createElement("a");a.className="vanluc-peer-file";a.href=url;a.target="_blank";a.rel="noopener";a.textContent="↗ "+url;files.append(a);}}}
          storage.querySelector("small").textContent=count+" archivos · "+(bytes/1048576).toFixed(2)+" MB";if(!files.children.length){const empty=document.createElement("p");empty.textContent="Todavía no hay archivos, enlaces ni documentos.";empty.style.color="#9db1bf";files.append(empty);}const summary=document.createElement("small");summary.textContent=count+" archivos · "+links+" enlaces";files.append(summary);
        }).catch(()=>{loading.textContent="No se pudieron consultar los archivos.";});
      }
      [document.getElementById("chatPeerAvatar"),document.getElementById("chatPeerAvatarFallback"),document.getElementById("chatActiveName")].forEach(node=>{if(!node)return;node.setAttribute("role","button");node.setAttribute("tabindex","0");node.setAttribute("aria-label","Abrir perfil del contacto");node.addEventListener("click",chatShowPeerProfile);node.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();chatShowPeerProfile();}});});
      async function chatLoadConversations() {
        if (!chatRequireSession()) return;
        const result = await supabaseClient.rpc("vanluc_list_my_conversations");
        if (result.error) { chatConversationList.textContent = chatTranslate("chat_runtime.messaging_unavailable","La mensajería todavía no está habilitada para esta cuenta. Contacta con soporte."); chatSetStatus(result.error.message); return; }
        chatConversationList.replaceChildren();
        if (!result.data || !result.data.length) {
          const empty=document.createElement("p"); empty.className="chat-empty"; empty.textContent=chatTranslate("chat_runtime.no_conversations","Todavía no tienes conversaciones. Busca a alguien arriba."); chatConversationList.appendChild(empty); return;
        }
        result.data.forEach(function(item) {
          const button=document.createElement("button"); button.type="button"; button.className="chat-person";
          const avatar=document.createElement("span"); avatar.className="chat-avatar"; avatar.textContent=(item.other_name||"V").trim().charAt(0).toUpperCase();
          const copy=document.createElement("span"); copy.className="chat-person-copy";
          const name=document.createElement("strong"); name.textContent=item.other_name||"Usuario Yootushii";
          const preview=document.createElement("small"); preview.textContent=item.last_message||"Conversación nueva";
          copy.append(name,preview); button.append(avatar,copy);
          button.addEventListener("click",function(){chatOpenConversation(item.conversation_id,item.other_name);});
          chatConversationList.appendChild(button);
        });
      }
      async function chatLoadContacts() {
        if (!chatRequireSession()) return;
        const result = await supabaseClient.rpc("vanluc_list_my_contacts");
        if (result.error) {
          chatContactsList.textContent = chatTranslate("chat_runtime.contacts_load_failed","No se pudieron cargar tus contactos: ") + result.error.message;
          return;
        }
        chatContactsList.replaceChildren();
        // Cargar las fotografías reales de los contactos desde profiles.
        let contactPhotos = {};
        try {
          const contactIds = result.data ? result.data.map(person => person.contact_user_id).filter(Boolean) : [];
          if (contactIds.length) {
            const photoResult = await supabaseClient.from("profiles")
              .select("user_id,avatar_url")
              .in("user_id", contactIds);
            if (!photoResult.error) {
              (photoResult.data || []).forEach(profile => {
                if (profile.avatar_url) contactPhotos[profile.user_id] = profile.avatar_url;
              });
            } else {
              console.warn("No se pudieron cargar las fotos de contactos:", photoResult.error.message);
            }
          }
        } catch (photoError) {
          console.warn("Error al consultar fotos de contactos:", photoError);
        }
        if (!result.data || !result.data.length) {
          const empty = document.createElement("p");
          empty.className = "chat-empty";
          empty.textContent = chatTranslate("chat_runtime.no_contacts","Todavía no tienes contactos aceptados. Busca personas y envía una solicitud.");
          chatContactsList.appendChild(empty);
          return;
        }
        result.data.forEach(function(person) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "chat-person";
          const avatar = document.createElement("span");
          avatar.className = "chat-avatar";
          const contactPhotoUrl = contactPhotos[person.contact_user_id];
          if (contactPhotoUrl) {
            const photo = document.createElement("img");
            photo.src = contactPhotoUrl;
            photo.alt = chatTranslate("contacts.photo_of","Foto de ")+(person.display_name||chatTranslate("contacts.contact","contacto"));
            photo.className = "chat-avatar-photo";
            photo.loading = "lazy";
            photo.onerror = function(){ photo.remove(); avatar.textContent = (person.display_name || "V").trim().charAt(0).toUpperCase(); };
            avatar.appendChild(photo);
          } else {
            avatar.textContent = (person.display_name || "V").trim().charAt(0).toUpperCase();
          }
          const copy = document.createElement("span");
          copy.className = "chat-person-copy";
          const name = document.createElement("strong");
          name.textContent = person.display_name || "Usuario Yootushii";
          const handle = document.createElement("small");
          handle.textContent = person.handle ? "@" + person.handle : "Contacto Yootushii";
          copy.append(name, handle);
          const action = document.createElement("small");
          action.textContent = chatTranslate("contacts.open","ABRIR");
          action.style.cssText = "margin-left:auto;color:var(--yellow);font-weight:900";
          button.append(avatar, copy, action);
          button.addEventListener("click", async function() {
            button.disabled = true;
            const started = await supabaseClient.rpc("vanluc_start_direct_chat", {p_target_user_id:person.contact_user_id});
            button.disabled = false;
            if (started.error) {
              chatSetStatus(chatTranslate("contacts.open_chat_failed","No se pudo abrir el chat: ")+started.error.message);
              return;
            }
            await chatLoadConversations();
            await chatOpenConversation(started.data, person.display_name);
            chatSetStatus("");
          });
          chatContactsList.appendChild(button);
        });
      }

      async function chatLoadMyHandle() {
        if (!chatRequireSession()) return;
        const result = await supabaseClient.rpc("vanluc_get_my_handle");
        if (result.error) { chatHandleStatus.textContent = chatTranslate("chat_runtime.handle_failed","No se pudo activar tu identificador. Inténtalo más tarde."); return; }
        chatHandleInput.value = result.data || "";
        chatHandleStatus.textContent = result.data ? chatTranslate("contacts.public_handle","Tu identificador público es @")+result.data : chatTranslate("contacts.no_handle","Todavía no tienes identificador. Crea uno para que otros puedan encontrarte.");
      }

      chatHandleForm.addEventListener("submit", async function(event) {
        event.preventDefault();
        if (!chatRequireSession()) return;
        const handle = chatHandleInput.value.trim().replace(/^@/,"");
        if (!/^[a-zA-Z0-9_]{3,20}$/.test(handle)) {
          chatHandleStatus.textContent = chatTranslate("chat_runtime.handle_format","Usa de 3 a 20 caracteres: letras, números o guion bajo.");
          return;
        }
        const save = chatHandleForm.querySelector("button");
        save.disabled = true; chatHandleStatus.textContent = chatTranslate("chat_runtime.saving_handle","Guardando identificador...");
        const result = await supabaseClient.rpc("vanluc_set_handle",{p_handle:handle});
        save.disabled = false;
        if (result.error) { chatHandleStatus.textContent = result.error.message; return; }
        chatHandleInput.value = result.data;
        chatHandleStatus.textContent = chatTranslate("contacts.handle_saved","Identificador guardado: @")+result.data;
      });

      async function chatLoadContactRequests() {
        if (!chatRequireSession()) return;
        const result = await supabaseClient.rpc("vanluc_list_contact_requests");
        if (result.error) { chatContactRequests.textContent = chatTranslate("contacts.requests_load_failed","No se pudieron cargar las solicitudes. Ejecuta la configuración de contactos en Supabase."); return; }
        chatContactRequests.replaceChildren();
        if (!result.data || !result.data.length) {
          const empty=document.createElement("p"); empty.className="chat-empty"; empty.textContent=chatTranslate("chat_runtime.no_requests","No tienes solicitudes pendientes."); chatContactRequests.appendChild(empty); return;
        }
        result.data.forEach(function(request) {
          const card=document.createElement("div"); card.className="chat-person";
          const avatar=document.createElement("span"); avatar.className="chat-avatar"; avatar.textContent=(request.sender_name||"V").trim().charAt(0).toUpperCase();
          const copy=document.createElement("span"); copy.className="chat-person-copy";
          const name=document.createElement("strong"); name.textContent=request.sender_name||"Usuario Yootushii";
          const handle=document.createElement("small"); handle.textContent=request.sender_handle ? "@"+request.sender_handle : "Miembro Yootushii";
          copy.append(name,handle);
          const actions=document.createElement("span"); actions.style.cssText="display:flex;gap:5px;flex-wrap:wrap;margin-left:auto";
          const accept=document.createElement("button"); accept.type="button"; accept.textContent=chatTranslate("contacts.accept","ACEPTAR"); accept.className="small-button"; accept.style.cssText="padding:7px;font-size:9px";
          const reject=document.createElement("button"); reject.type="button"; reject.textContent=chatTranslate("contacts.reject","RECHAZAR"); reject.className="small-button"; reject.style.cssText="padding:7px;font-size:9px";
          accept.addEventListener("click",async function(){
            accept.disabled=true;reject.disabled=true;
            const response=await supabaseClient.rpc("vanluc_respond_contact_request",{p_request_id:request.request_id,p_accept:true});
            if(response.error){chatSetStatus(chatTranslate("contacts.accept_failed","No se pudo aceptar: ")+response.error.message);accept.disabled=false;reject.disabled=false;return;}
            chatSetStatus(chatTranslate("contacts.accepted","Contacto aceptado. Ya pueden escribirse y llamarse cuando las llamadas estén activadas."));
            await chatLoadContactRequests(); await chatLoadContacts(); await chatLoadConversations();
            if(chatSearchInput.value.trim().length>=2) chatSearchForm.requestSubmit();
          });
          reject.addEventListener("click",async function(){
            accept.disabled=true;reject.disabled=true;
            const response=await supabaseClient.rpc("vanluc_respond_contact_request",{p_request_id:request.request_id,p_accept:false});
            if(response.error){chatSetStatus(chatTranslate("contacts.reject_failed","No se pudo rechazar: ")+response.error.message);accept.disabled=false;reject.disabled=false;return;}
            chatSetStatus(chatTranslate("contacts.rejected","Solicitud rechazada.")); await chatLoadContactRequests();
          });
          actions.append(accept,reject);card.append(avatar,copy,actions);chatContactRequests.appendChild(card);
        });
      }

      chatSearchForm.addEventListener("submit", async function(event) {
        event.preventDefault();
        if (!chatRequireSession()) return;
        const query=chatSearchInput.value.trim();
        if(query.length<2){chatSetStatus(chatTranslate("contacts.search_min_chars","Escribe al menos 2 caracteres para buscar."));return;}
        chatSearchResults.replaceChildren();
        const loading=document.createElement("p");loading.className="chat-empty";loading.textContent=chatTranslate("chat_runtime.searching_members","Buscando miembros...");chatSearchResults.appendChild(loading);
        const result=await supabaseClient.rpc("vanluc_find_people",{p_query:query});
        if(result.error){chatSearchResults.textContent=chatTranslate("contacts.search_failed","No se pudo buscar: ")+result.error.message;return;}
        chatSearchResults.replaceChildren();
        if(!result.data || !result.data.length){const empty=document.createElement("p");empty.className="chat-empty";empty.textContent=chatTranslate("chat_runtime.no_search_results","No encontramos miembros con ese nombre o identificador.");chatSearchResults.appendChild(empty);return;}
        result.data.forEach(function(person){
          const card=document.createElement("div");card.className="chat-person";
          const avatar=document.createElement("span");avatar.className="chat-avatar";avatar.textContent=(person.display_name||"V").trim().charAt(0).toUpperCase();
          const copy=document.createElement("span");copy.className="chat-person-copy";
          const name=document.createElement("strong");name.textContent=person.display_name||"Usuario Yootushii";
          const handle=document.createElement("small");handle.textContent=person.handle ? "@"+person.handle : "Sin identificador personalizado";
          copy.append(name,handle);
          const action=document.createElement("button");action.type="button";action.className="small-button";action.style.cssText="padding:8px;font-size:9px;margin-left:auto;white-space:nowrap";
          if(person.relationship_status==="contact"){
            action.textContent=chatTranslate("contacts.open_chat","ABRIR CHAT");
            action.addEventListener("click",async function(){
              action.disabled=true;
              const started=await supabaseClient.rpc("vanluc_start_direct_chat",{p_target_user_id:person.user_id});
              action.disabled=false;
              if(started.error){chatSetStatus("No se pudo abrir el chat: "+started.error.message);return;}
              await chatLoadConversations();await chatOpenConversation(started.data,person.display_name);chatSetStatus("");
            });
          } else if(person.relationship_status==="outgoing_pending"){
            action.textContent=chatTranslate("contacts.request_sent_label","SOLICITUD ENVIADA");action.disabled=true;
          } else if(person.relationship_status==="incoming_pending"){
            action.textContent=chatTranslate("contacts.view_request","VER SOLICITUD");
            action.addEventListener("click",function(){chatLoadContactRequests();chatSetStatus("Acepta o rechaza la solicitud en SOLICITUDES RECIBIDAS.");});
          } else {
            action.textContent=chatTranslate("contacts.request","SOLICITAR");
            action.addEventListener("click",async function(){
              action.disabled=true;action.textContent=chatTranslate("contacts.sending","ENVIANDO...");
              const sent=await supabaseClient.rpc("vanluc_send_contact_request",{p_target_user_id:person.user_id});
              if(sent.error){action.disabled=false;action.textContent="SOLICITAR";chatSetStatus(sent.error.message);return;}
              action.textContent="SOLICITUD ENVIADA";chatSetStatus(chatTranslate("contacts.request_sent","Solicitud enviada. Podrás conversar cuando la otra persona la acepte."));
            });
          }
          card.append(avatar,copy,action);chatSearchResults.appendChild(card);
        });
      });
      // Multimedia privada: los archivos se guardan en Storage y el mensaje solo conserva su referencia.
      const chatAttachButton = document.getElementById("chatAttachButton");
      const chatCameraButton = null;
      const chatAttachmentInput = document.getElementById("chatAttachmentInput");
      const chatPhotoInput = document.getElementById("chatPhotoInput");
      const chatVideoInput = document.getElementById("chatVideoInput");
      const chatCameraPhotoInput=document.getElementById("chatCameraPhotoInput");
       let chatRecorder = null;
      let chatRecorderStream = null;
      let chatVoiceChunks = [];
       let chatRecordingClock = null;
       let chatRecordingStartedAt = 0;
       let chatDiscardVoiceRecording = false;
       const chatRecordingTime = document.getElementById("chatRecordingTime");
       const chatDiscardRecordingButton = document.getElementById("chatDiscardRecordingButton");
       const chatVoicePreview = document.getElementById("chatVoicePreview");
       const chatVoicePreviewPlayer = document.getElementById("chatVoicePreviewPlayer");
       const chatSendVoicePreviewButton = document.getElementById("chatSendVoicePreviewButton");
       const chatCancelVoicePreviewButton = document.getElementById("chatCancelVoicePreviewButton");
       let chatPendingVoiceFile = null, chatPendingVoiceUrl = null, chatPendingVoiceConversationId = null, chatRecordingConversationId = null;
       function chatClearVoicePreview(){
         if(chatPendingVoiceUrl)URL.revokeObjectURL(chatPendingVoiceUrl);
         chatPendingVoiceUrl=null;chatPendingVoiceFile=null;chatPendingVoiceConversationId=null;
         if(chatVoicePreviewPlayer){chatVoicePreviewPlayer.pause();chatVoicePreviewPlayer.removeAttribute("src");chatVoicePreviewPlayer.load();}
         if(chatVoicePreview)chatVoicePreview.hidden=true;
         if(chatSendVoicePreviewButton)chatSendVoicePreviewButton.disabled=false;
       }

      async function chatUploadMedia(file, kind, forcedName) {
        if (!chatRequireSession() || !activeChatId) { chatSetStatus(chatTranslate("chat_runtime.open_chat_to_share","Abre una conversación antes de compartir archivos.")); return false; }
        const maxBytes = kind === "video" ? 25 * 1024 * 1024 : kind === "document" ? 15 * 1024 * 1024 : 15 * 1024 * 1024;
        if (!file || file.size > maxBytes) { chatSetStatus(kind === "video" ? chatTranslate("chat_runtime.video_too_large","El video supera el límite de 25 MB.") : chatTranslate("chat_runtime.file_too_large","El archivo supera el límite de 15 MB.")); return false; }
        if (!file.type || !(kind === "audio" ? file.type.startsWith("audio/") : kind === "image" ? file.type.startsWith("image/") : kind === "video" ? file.type.startsWith("video/") : kind === "document" ? (file.type === "application/pdf" || file.type.startsWith("application/") || file.type.startsWith("text/") || file.type === "application/zip") : false)) {
          chatSetStatus(chatTranslate("chat_runtime.file_type_unsupported","El formato del archivo no es compatible.")); return false;
        }
        const ext = (file.name && file.name.includes(".") ? file.name.split(".").pop() : file.type.split("/").pop()).replace(/[^a-zA-Z0-9]/g,"").slice(0,8) || "bin";
        const path = currentSession.user.id + "/" + activeChatId + "/" + crypto.randomUUID() + "." + ext;
        chatSetStatus(chatTranslate("chat_runtime.uploading_prefix","Subiendo ")+(kind === "image" ? chatTranslate("chat_runtime.photo","fotografía") : kind === "video" ? chatTranslate("chat_runtime.video","video") : kind === "document" ? chatTranslate("chat_runtime.document","documento") : chatTranslate("chat_runtime.audio","audio"))+"...");
        [chatAttachButton, chatCameraButton].forEach(function(button){if(button)button.disabled=true;});
        try {
          const safeMime = file.type.split(";")[0].trim();
          const upload = await supabaseClient.storage.from("vanluc-chat-media").upload(path, file, {contentType:safeMime, upsert:false});
          if (upload.error) throw upload.error;
          const payload = {kind:kind,path:path,name:forcedName || file.name || (kind === "audio" ? "Nota de voz" : "Archivo Yootushii"),mime:safeMime,size:file.size};
          const result = await supabaseClient.from("vanluc_messages").insert({conversation_id:activeChatId,sender_id:currentSession.user.id,body:"VANLUC_MEDIA:" + JSON.stringify(payload)}).select("id,conversation_id,sender_id,body,created_at").single();
          if (result.error) { await supabaseClient.storage.from("vanluc-chat-media").remove([path]); throw result.error; }
          const empty = chatMessages.querySelector(".chat-empty"); if(empty) empty.remove();
          chatRenderMessage(result.data); chatMessages.scrollTop=chatMessages.scrollHeight;
          chatLoadConversations(); chatSetStatus(chatTranslate("chat_runtime.content_sent","Contenido enviado.")); return true;
        } catch(error) {
          console.error("VANLUC multimedia:",error);
          chatSetStatus(chatTranslate("chat_runtime.file_send_failed","No se pudo enviar el archivo: ")+(error.message||chatTranslate("chat_runtime.check_connection_storage","comprueba la conexión y los permisos de almacenamiento."))); return false;
        } finally {
          [chatAttachButton, chatEmojiButton].forEach(function(button){if(button)button.disabled=!activeChatId;});
        }
      }

      const chatEmojiButton=document.getElementById("chatEmojiButton");
      function chatCloseComposePopups(){document.getElementById("vanlucAttachSheet")?.remove();document.getElementById("vanlucEmojiSheet")?.remove();}
      function chatOpenAttachSheet(){
        chatCloseComposePopups();
        const sheet=document.createElement("div");sheet.id="vanlucAttachSheet";sheet.className="vanluc-compose-backdrop";
        sheet.innerHTML='<div class="vanluc-compose-sheet"><div class="vanluc-sheet-handle"></div><div class="vanluc-sheet-title">'+chatTranslate("composer.share_title","Compartir en Yootushii")+'</div><div class="vanluc-attach-grid"><button data-pick="gallery"><b>▧</b><span>'+chatTranslate("composer.gallery","Galería")+'</span></button><button data-pick="camera"><b>▣</b><span>'+chatTranslate("composer.camera","Cámara")+'</span></button><button data-pick="audio"><b>♫</b><span>'+chatTranslate("composer.audio","Audio")+'</span></button><button data-pick="document"><b>▤</b><span>'+chatTranslate("composer.document","Documento")+'</span></button><button data-pick="location"><b>⌖</b><span>'+chatTranslate("composer.location","Ubicación")+'</span></button><button data-pick="contact"><b>♙</b><span>'+chatTranslate("composer.contact","Contacto")+'</span></button><button data-pick="poll"><b>☷</b><span>'+chatTranslate("composer.poll","Encuesta")+'</span></button><button data-pick="event"><b>▦</b><span>'+chatTranslate("composer.event","Evento")+'</span></button><button data-pick="ai"><b>✧</b><span>'+chatTranslate("composer.ai_images","Imágenes de IA")+'</span></button></div></div>';
        document.body.appendChild(sheet);
        sheet.addEventListener("click",function(e){
          if(e.target===sheet){sheet.remove();return;}
          const action=e.target.closest("[data-pick]")?.dataset.pick;if(!action)return;sheet.remove();
          if(action==="gallery")chatPhotoInput.click();
          else if(action==="camera")chatOpenCameraModes();
          else if(action==="audio")chatAttachmentInput.click();
          else if(action==="document")document.getElementById("chatDocumentInput").click();
          else if(action==="location")chatShareLocation();
          else if(action==="contact")chatShareContact();
          else if(action==="poll")chatCreatePoll();
          else if(action==="event")chatCreateEvent();
          else if(action==="ai")chatOpenAIImagePrompt();
        });
      }
      const chatDocumentInput=document.getElementById("chatDocumentInput");
      if(chatDocumentInput)chatDocumentInput.addEventListener("change",function(){const file=chatDocumentInput.files&&chatDocumentInput.files[0];if(file)chatUploadMedia(file,"document");chatDocumentInput.value="";});
      async function chatSendRichMessage(text){
        if(!chatRequireSession()||!activeChatId){chatSetStatus(chatTranslate("composer.open_chat_first","Abre una conversación antes de compartir."));return false;}
        const result=await supabaseClient.from("vanluc_messages").insert({conversation_id:activeChatId,sender_id:currentSession.user.id,body:text}).select("id,conversation_id,sender_id,body,created_at").single();
        if(result.error){chatSetStatus(chatTranslate("chat_runtime.send_failed","No se pudo enviar: ")+result.error.message);return false;}
        const empty=chatMessages.querySelector(".chat-empty");if(empty)empty.remove();chatRenderMessage(result.data);chatMessages.scrollTop=chatMessages.scrollHeight;chatLoadConversations();chatSetStatus(chatTranslate("composer.shared_in_chat","Compartido en la conversación."));return true;
      }
      async function chatShareLocation(){
        if(!navigator.geolocation){chatSetStatus(chatTranslate("composer.location_unsupported","Este navegador no permite compartir ubicación."));return;}
        if(!chatRequireSession()||!activeChatId)return;
        chatSetStatus(chatTranslate("composer.location_request","Solicitando permiso de ubicación…"));
        navigator.geolocation.getCurrentPosition(async function(pos){
          const lat=pos.coords.latitude,lon=pos.coords.longitude;
          await chatSendRichMessage("VANLUC_LOCATION:"+JSON.stringify({lat:lat,lon:lon,maps:"https://www.google.com/maps?q="+lat+","+lon}));
        },function(err){chatSetStatus(err.code===1?chatTranslate("composer.location_denied","No autorizaste el acceso a la ubicación."):chatTranslate("composer.location_failed","No se pudo obtener la ubicación. Activa el GPS e inténtalo de nuevo."));},{enableHighAccuracy:true,timeout:12000,maximumAge:60000});
      }
      async function chatShareContact(){
        if(!chatRequireSession()||!activeChatId)return;
        let name=prompt(chatTranslate("composer.contact_name_prompt","Nombre del contacto que quieres compartir:"));if(!name||!name.trim())return;
        let phone=prompt(chatTranslate("composer.contact_phone_prompt","Número de teléfono (opcional):"))||"";
        let email=prompt(chatTranslate("composer.contact_email_prompt","Correo electrónico (opcional):"))||"";
        await chatSendRichMessage("VANLUC_CONTACT:"+JSON.stringify({name:name.trim(),phone:phone.trim(),email:email.trim()}));
      }
      async function chatCreatePoll(){
        if(!chatRequireSession()||!activeChatId)return;
        const question=prompt(chatTranslate("composer.poll_question_prompt","¿Cuál es la pregunta de la encuesta?"));if(!question||!question.trim())return;
        const raw=prompt(chatTranslate("composer.poll_options_prompt","Escribe 2 a 5 opciones separadas por coma:"));if(!raw)return;
        const options=raw.split(",").map(x=>x.trim()).filter(Boolean).slice(0,5);
        if(options.length<2){chatSetStatus(chatTranslate("composer.poll_min_options","La encuesta necesita al menos dos opciones."));return;}
        await chatSendRichMessage("VANLUC_POLL:"+JSON.stringify({question:question.trim(),options:options}));
      }
      async function chatCreateEvent(){
        if(!chatRequireSession()||!activeChatId)return;
        const title=prompt(chatTranslate("composer.event_title_prompt","Nombre del evento:"));if(!title||!title.trim())return;
        const date=prompt(chatTranslate("composer.event_date_prompt","Fecha y hora (ej. 20/12/2026 18:00):"))||"";
        const place=prompt(chatTranslate("composer.event_place_prompt","Lugar o enlace (opcional):"))||"";
        await chatSendRichMessage("VANLUC_EVENT:"+JSON.stringify({title:title.trim(),date:date.trim(),place:place.trim()}));
      }
      function chatOpenAIImagePrompt(){
        const promptText=prompt(chatTranslate("composer.ai_prompt","Describe la imagen que quieres crear con IA:"));
        if(promptText&&promptText.trim())chatSetStatus(chatTranslate("composer.ai_not_connected","Solicitud preparada: la generación de imágenes necesita conectar un servicio de IA seguro. Aún no se enviará como imagen."));
      }
      function chatOpenCameraModes(){
        const sheet=document.createElement("div");sheet.className="vanluc-compose-backdrop";
        sheet.innerHTML='<div class="vanluc-compose-sheet vanluc-camera-sheet"><div class="vanluc-sheet-handle"></div><div class="vanluc-sheet-title">'+chatTranslate("composer.camera","Cámara")+'</div><div class="vanluc-camera-modes"><button data-mode="video">▣<span>'+chatTranslate("composer.video","Vídeo")+'</span></button><button data-mode="photo">◉<span>'+chatTranslate("composer.photo","Foto")+'</span></button><button data-mode="note">▰<span>'+chatTranslate("composer.video_note","Nota de vídeo")+'</span></button></div><button class="vanluc-sheet-cancel" data-mode="cancel">'+chatTranslate("common.cancel","Cancelar")+'</button></div>';
        document.body.appendChild(sheet);
        sheet.addEventListener("click",function(e){if(e.target===sheet){sheet.remove();return;}const mode=e.target.closest("[data-mode]")?.dataset.mode;if(!mode)return;sheet.remove();if(mode==="photo")chatCameraPhotoInput.click();if(mode==="video"||mode==="note")chatVideoInput.click();});
      }
      if(chatAttachButton)chatAttachButton.addEventListener("click",chatOpenAttachSheet);
      if(chatEmojiButton)chatEmojiButton.addEventListener("click",function(){
        chatCloseComposePopups();
        const existing=document.getElementById("vanlucEmojiSheet");
        if(existing){existing.remove();return;}
        const groups=[
          [chatTranslate("composer.emoji_frequent","Frecuentes"),"😀 😃 😄 😁 😆 😅 😂 🙂 🙃 😉 😊 😍 🥰 😘 😎 🤩 🥳 😭 😢 😡 🤔 🫡"],
          [chatTranslate("composer.emoji_gestures","Gestos"),"👋 🤚 🖐️ ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 👍 👎 👏 🙌 🙏 💪"],
          [chatTranslate("composer.emoji_hearts","Corazones"),"❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥 💕 💞 💓 💗 💖 💘 💝"],
          [chatTranslate("composer.emoji_symbols","Símbolos"),"🔥 ✨ ⭐ 🌟 💫 ⚡ 💥 🎉 🎊 🎵 🎶 🎧 🎤 🎸 🖤 💯 🚀"],
          [chatTranslate("composer.emoji_animals","Animales"),"🐶 🐱 🐻 🦁 🐯 🐸 🐵 🦊 🐼 🐨 🐷 🐮 🐔 🦋 🐢 🐬"]
        ];
        const backdrop=document.createElement("div");backdrop.id="vanlucEmojiSheet";backdrop.className="vanluc-emoji-backdrop";
        const sheet=document.createElement("section");sheet.className="vanluc-emoji-sheet";sheet.setAttribute("aria-label",chatTranslate("composer.emoji_selector","Selector de emojis"));
        const head=document.createElement("div");head.className="vanluc-emoji-head";
        const title=document.createElement("span");title.textContent=chatTranslate("composer.emoji_title","EMOJIS · YOOTUSHII");
        const close=document.createElement("button");close.type="button";close.className="vanluc-emoji-close";close.setAttribute("aria-label",chatTranslate("common.close","Cerrar"));close.textContent="×";
        head.append(title,close);sheet.appendChild(head);
        const grid=document.createElement("div");grid.className="vanluc-emoji-native-grid";
        groups.forEach(function(group){
          const label=document.createElement("div");label.className="vanluc-emoji-group-title";label.textContent=group[0];grid.appendChild(label);
          group[1].split(" ").forEach(function(emoji){
            const item=document.createElement("button");item.type="button";item.className="vanluc-emoji-native-item";item.textContent=emoji;item.setAttribute("aria-label",emoji);
            item.addEventListener("click",function(){
              const input=chatComposeInput;const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;
              input.setRangeText(emoji,start,end,"end");input.focus();input.dispatchEvent(new Event("input",{bubbles:true}));backdrop.remove();
            });grid.appendChild(item);
          });
        });
        sheet.appendChild(grid);backdrop.appendChild(sheet);document.body.appendChild(backdrop);
        close.addEventListener("click",function(){backdrop.remove();});
        backdrop.addEventListener("click",function(event){if(event.target===backdrop)backdrop.remove();});
      });

      if (chatAttachmentInput) chatAttachmentInput.addEventListener("change",function(){const file=chatAttachmentInput.files && chatAttachmentInput.files[0];if(file)chatUploadMedia(file,"audio");chatAttachmentInput.value="";});
      if (chatPhotoInput) chatPhotoInput.addEventListener("change",function(){const file=chatPhotoInput.files && chatPhotoInput.files[0];if(file)chatUploadMedia(file,"image");chatPhotoInput.value="";});
      if(chatCameraPhotoInput)chatCameraPhotoInput.addEventListener("change",function(){const file=chatCameraPhotoInput.files&&chatCameraPhotoInput.files[0];if(file)chatUploadMedia(file,"image");chatCameraPhotoInput.value="";});
      if (chatVideoInput) chatVideoInput.addEventListener("change",function(){const file=chatVideoInput.files && chatVideoInput.files[0];if(file)chatUploadMedia(file,"video");chatVideoInput.value="";});
       function chatUpdateSendButton(){
         const recording=!!(chatRecorder&&chatRecorder.state==="recording"),hasText=!!chatComposeInput.value.trim();
         chatSendButton.textContent=recording?"■":hasText?"➤":"🎙";
         chatSendButton.setAttribute("aria-label",recording?chatTranslate("chat_runtime.stop_send_voice","Detener y enviar nota de voz"):hasText?chatTranslate("chat_runtime.send_message","Enviar mensaje"):chatTranslate("chat_runtime.record_voice","Grabar nota de voz"));
         chatSendButton.title=recording?chatTranslate("chat_runtime.stop_recording","Detener grabación"):hasText?chatTranslate("chat_runtime.send_message","Enviar mensaje"):chatTranslate("chat_runtime.record_voice","Grabar nota de voz");
         chatSendButton.classList.toggle("recording",recording);
       }
       function chatStopRecordingClock(){if(chatRecordingClock){clearInterval(chatRecordingClock);chatRecordingClock=null;}}
       async function chatStartVoiceRecording(){
         if(chatPendingVoiceFile){chatSetStatus(chatTranslate("chat_runtime.voice_preview_pending","Envía o cancela la nota pendiente antes de grabar otra."));return;}
         if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder){chatSetStatus(chatTranslate("chat_runtime.voice_unsupported","Este navegador no permite grabar voz. Revisa los permisos de Chrome."));return;}
         try{
           chatRecorderStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
           chatVoiceChunks=[];
           const preferred=MediaRecorder.isTypeSupported("audio/webm;codecs=opus")?"audio/webm;codecs=opus":(MediaRecorder.isTypeSupported("audio/webm")?"audio/webm":"");
           chatRecorder=new MediaRecorder(chatRecorderStream,preferred?{mimeType:preferred}:{});
           chatRecorder.addEventListener("dataavailable",function(event){if(event.data&&event.data.size)chatVoiceChunks.push(event.data);});
           chatRecorder.addEventListener("stop",async function(){
             chatStopRecordingClock();if(chatRecordingTime)chatRecordingTime.hidden=true;
             if(chatDiscardRecordingButton)chatDiscardRecordingButton.hidden=true;
             const discarded=chatDiscardVoiceRecording;chatDiscardVoiceRecording=false;
             const type=chatRecorder.mimeType||"audio/webm",blob=new Blob(chatVoiceChunks,{type:type});
             if(chatRecorderStream)chatRecorderStream.getTracks().forEach(function(track){track.stop();});
             chatRecorderStream=null;chatRecorder=null;chatVoiceChunks=[];chatUpdateSendButton();
             if(discarded){chatSetStatus(chatTranslate("chat_runtime.recording_discarded","Grabación desechada. No se envió."));return;}
             if(blob.size){
               const ext=type.includes("mp4")?"m4a":type.includes("ogg")?"ogg":"webm";
               chatPendingVoiceFile=new File([blob],"Nota-de-voz-"+Date.now()+"."+ext,{type:type});
               chatPendingVoiceConversationId=chatRecordingConversationId;chatRecordingConversationId=null;
               chatPendingVoiceUrl=URL.createObjectURL(blob);
               if(chatVoicePreviewPlayer)chatVoicePreviewPlayer.src=chatPendingVoiceUrl;
               if(chatVoicePreview)chatVoicePreview.hidden=false;
               chatSetStatus(chatTranslate("chat_runtime.voice_preview_ready","Escucha la nota. Puedes enviarla o cancelarla."));
             } else chatSetStatus(chatTranslate("chat_runtime.recording_empty","La grabación quedó vacía. Inténtalo de nuevo."));
           });
           chatRecordingConversationId=activeChatId;chatRecorder.start();chatRecordingStartedAt=Date.now();chatDiscardVoiceRecording=false;
           if(chatRecordingTime){chatRecordingTime.hidden=false;chatRecordingTime.textContent="● 00:00";}
           if(chatDiscardRecordingButton)chatDiscardRecordingButton.hidden=false;
           chatRecordingClock=setInterval(function(){if(!chatRecordingTime)return;const elapsed=Math.floor((Date.now()-chatRecordingStartedAt)/1000);chatRecordingTime.textContent="● "+String(Math.floor(elapsed/60)).padStart(2,"0")+":"+String(elapsed%60).padStart(2,"0");},250);
           chatUpdateSendButton();chatSetStatus(chatTranslate("chat_runtime.recording_now","Grabando nota de voz. Pulsa el mismo botón para terminar y enviar."));
         }catch(error){
           if(chatRecorderStream)chatRecorderStream.getTracks().forEach(function(track){track.stop();});
           chatRecorderStream=null;chatRecorder=null;chatRecordingConversationId=null;chatStopRecordingClock();if(chatRecordingTime)chatRecordingTime.hidden=true;chatUpdateSendButton();
           chatSetStatus(chatTranslate("chat_runtime.microphone_denied","No se pudo acceder al micrófono. Revisa el permiso del navegador."));
         }
       }
       async function chatSendTextMessage(){
         if(!chatRequireSession()||!activeChatId)return;
         const body=chatComposeInput.value.trim();if(!body)return;
         chatSendButton.disabled=true;
         const result=await supabaseClient.from("vanluc_messages").insert({conversation_id:activeChatId,sender_id:currentSession.user.id,body:body}).select("id,conversation_id,sender_id,body,created_at").single();
         chatSendButton.disabled=false;
         if(result.error){chatSetStatus(chatTranslate("chat_runtime.send_failed","No se pudo enviar: ")+result.error.message);return;}
         const empty=chatMessages.querySelector(".chat-empty");if(empty)empty.remove();
         chatRenderMessage(result.data);chatMessages.scrollTop=chatMessages.scrollHeight;chatComposeInput.value="";chatUpdateSendButton();chatLoadConversations();
       }
       chatComposeInput.addEventListener("input",chatUpdateSendButton);
       chatComposeInput.addEventListener("keydown",function(event){if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();chatSendButton.click();}});
       if(chatCancelVoicePreviewButton)chatCancelVoicePreviewButton.addEventListener("click",function(){chatClearVoicePreview();chatSetStatus(chatTranslate("chat_runtime.recording_discarded","Grabación desechada. No se envió."));});
       if(chatSendVoicePreviewButton)chatSendVoicePreviewButton.addEventListener("click",async function(){
          if(!chatPendingVoiceFile||!activeChatId)return;
          if(chatPendingVoiceConversationId!==activeChatId){chatSetStatus(chatTranslate("chat_runtime.voice_preview_wrong_chat","Abre la conversación donde grabaste esta nota para enviarla."));return;}
          chatSendVoicePreviewButton.disabled=true;
          const sent=await chatUploadMedia(chatPendingVoiceFile,"audio","Nota de voz");
          if(sent)chatClearVoicePreview();else chatSendVoicePreviewButton.disabled=false;
        });
       if(chatDiscardRecordingButton)chatDiscardRecordingButton.addEventListener("click",function(){
          if(!chatRecorder||chatRecorder.state!=="recording")return;
          chatDiscardVoiceRecording=true;chatSetStatus(chatTranslate("chat_runtime.discarding_recording","Desechando grabación..."));chatRecorder.stop();chatStopRecordingClock();
          if(chatRecordingTime)chatRecordingTime.hidden=true;chatDiscardRecordingButton.hidden=true;chatUpdateSendButton();
        });
        chatSendButton.addEventListener("click",async function(){
         if(!activeChatId||!chatRequireSession())return;
         if(chatRecorder&&chatRecorder.state==="recording"){chatSetStatus(chatTranslate("chat_runtime.processing_voice","Procesando nota de voz..."));chatRecorder.stop();chatStopRecordingClock();if(chatRecordingTime)chatRecordingTime.hidden=true;chatUpdateSendButton();return;}
         if(chatComposeInput.value.trim()){await chatSendTextMessage();return;}
         await chatStartVoiceRecording();
       });
       document.querySelectorAll('[data-section="chatSection"]').forEach(function(button){
        button.addEventListener("click",function(){
          if(chatRequireSession()){chatLoadConversations();chatLoadMyHandle();chatLoadContactRequests();chatLoadContacts();}
        });
      });

      // Carga inicial: al entrar desde el acceso, no debe depender de un botón
      // de navegación que no existe en esta página independiente.
      if (chatRequireSession()) {
        Promise.allSettled([
          chatLoadConversations(),
          chatLoadMyHandle(),
          chatLoadContactRequests(),
          chatLoadContacts()
        ]);
      }
