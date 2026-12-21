import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const config = window.YootushiiSupabaseConfig;
const gate = document.getElementById("authGate");
const errorPanel = document.getElementById("chatError");
const errorText = document.getElementById("chatErrorText");
const chatTr = key => window.YootushiiI18n?.t(key) || key;
// Register the push worker at the app origin before authentication completes.
const yootushiiWorkerReady = ("serviceWorker" in navigator)
  ? navigator.serviceWorker.register("./service-worker.js", { scope: "./" })
      .then(() => navigator.serviceWorker.ready)
      .catch(error => { console.warn("Yootushii service worker unavailable:", error); return null; })
  : Promise.resolve(null);
const wayuuNotice = document.getElementById("chatWayuuNotice");
function syncChatLanguage(code) {
  if (wayuuNotice) wayuuNotice.hidden = code !== "guc";
}
const chatSection = document.getElementById("chatSection");
const sessionLabel = document.getElementById("sessionLabel");
const exitButton = document.getElementById("exitChat");
const homeButton = document.querySelector('[data-section="homeSection"]');
if (homeButton) homeButton.addEventListener("click", () => { window.location.href = "./"; });
function showError(error) {
  errorText.textContent = error?.message || "Error desconocido al conectar con el servicio.";
  errorPanel.hidden = false;
  chatSection.hidden = true;
}
function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error("No se pudo cargar el módulo de mensajería."));
    document.body.appendChild(script);
  });
}
async function start() {
  const chatLanguage = document.getElementById("chatLanguage");
  if (chatLanguage) {
    window.YootushiiI18n?.subscribe(function (code) {
      if (chatLanguage.value !== code) chatLanguage.value = code;
    });
  }
  if (!config?.url || !config?.publishableKey) throw new Error("Falta la configuración pública de Supabase.");
  const supabase = createClient(config.url, config.publishableKey, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session?.user) {
    gate.hidden = false;
    chatSection.hidden = true;
    sessionLabel.textContent = "Sesión no iniciada";
    return;
  }
  window.supabaseClient = supabase;
  window.currentSession = data.session;
  window.openAuth = () => { window.location.href = "auth.html"; };
  sessionLabel.textContent = "Sesión autenticada";
  if (window.Capacitor?.isNativePlatform?.()) await loadClassicScript("native-push.js");
  await loadClassicScript("legacy-extraction/chat-runtime.js");
  await loadClassicScript("yootushii-notifications.js");
  await loadClassicScript("legacy-extraction/groups-ui.js");
  if (window.Capacitor?.isNativePlatform?.()) await loadClassicScript("native-contacts.js");
  await loadClassicScript("legacy-extraction/groups-runtime.js");
  window.YootushiiGroupsRuntime?.init();
  await loadClassicScript("yootushii-device-access.js");

  // Deliver push events to the authenticated call runtime; fetch the persisted offer
  // when the user opens a call notification, because Realtime may have been offline.
  if (navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener("message", event => {
      if (event.data?.type === "YOOTUSHII_INCOMING_CALL") {
        window.YootushiiHandleIncomingPush?.(event.data.callId, "answer")
          .catch(error => console.warn("No se pudo abrir la llamada push:", error));
      }
    });
  }
  const callParams = new URLSearchParams(window.location.search);
  const pendingCallId = callParams.get("incomingCall");
  if (pendingCallId && window.YootushiiHandleIncomingPush) {
    await window.YootushiiHandleIncomingPush(pendingCallId, callParams.get("callAction") || "answer");
    window.history.replaceState({}, "", window.location.pathname);
  }

  // Cámara superior: abre la cámara del dispositivo para adjuntar una foto al chat activo.
  const topCameraButton = document.getElementById("chatTopCameraButton");
  const cameraInput = document.getElementById("chatCameraPhotoInput");
  if (topCameraButton && cameraInput) topCameraButton.addEventListener("click", () => cameraInput.click());
  const addContactButton = document.getElementById("yooAddContactButton");
  const searchInput = document.getElementById("chatSearchInput");
  const contactsPanel = document.querySelector(".chat-contact-section");
  const requestsPanel = document.querySelector(".chat-request-section");
  if (contactsPanel) contactsPanel.hidden = true;
  if (requestsPanel) requestsPanel.hidden = true;
  if (addContactButton) addContactButton.addEventListener("click", () => {
    const opening = !!contactsPanel?.hidden;
    if (contactsPanel) contactsPanel.hidden = !opening;
    if (requestsPanel) requestsPanel.hidden = !opening;
    addContactButton.setAttribute("aria-expanded", String(opening));
    if (opening && searchInput) { searchInput.focus(); searchInput.scrollIntoView({behavior:"smooth",block:"center"}); }
  });

  // El selector de emojis se gestiona una sola vez desde chat-runtime.js.

  // Navegación independiente entre Chats, Grupos y Llamadas.
  const groupsTabButton = document.getElementById("groupsTabButton");
  const chatTabButton = document.getElementById("chatTabButton");
  const callsTabButton = document.getElementById("callsTabButton");
  const ayatawaaTabButton = document.getElementById("ayatawaaTabButton");
  const textileTopButton = document.getElementById("yooTextileTopButton");
  const groupsScreen = document.getElementById("groupsScreen");
  const callsScreen = document.getElementById("callsScreen");
  const ayatawaaScreen = document.getElementById("ayatawaaScreen");
  const callsTargetName = document.getElementById("callsTargetName");
  const callsTargetHint = document.getElementById("callsTargetHint");
  const callsAudioButton = document.getElementById("callsAudioButton");
  const callsVideoButton = document.getElementById("callsVideoButton");
  const syncCallsTarget = () => {
    const target = window.YootushiiGetActiveCallTarget?.() || "";
    if (callsTargetName) callsTargetName.textContent = target || chatTr("calls_screen.none_selected");
    if (callsTargetHint) callsTargetHint.textContent = target
      ? chatTr("calls_screen.can_call_hint")
      : chatTr("calls_screen.select_contact_hint");
    [callsAudioButton,callsVideoButton].forEach(button => { if (button) button.disabled = !target; });
  };
  window.YootushiiI18n?.subscribe(function (code) { syncChatLanguage(code); syncCallsTarget(); });
  syncChatLanguage(window.YootushiiI18n?.getLanguage() || "es");
  syncCallsTarget();
  const clearTabStates = () => {
    [chatTabButton,groupsTabButton,ayatawaaTabButton].forEach(button => {
      button?.classList.remove("active");
      button?.setAttribute("aria-pressed","false");
    });
  };
  const showChatTab = () => {
    if (groupsScreen) groupsScreen.hidden = true;
    if (callsScreen) callsScreen.hidden = true;
    if (ayatawaaScreen) ayatawaaScreen.hidden = true;
    chatSection.hidden = false;
    clearTabStates();
    chatTabButton?.classList.add("active");
    chatTabButton?.setAttribute("aria-pressed","true");
  };
  const showGroupsTab = () => {
    if (!groupsScreen) return;
    chatSection.hidden = true;
    if (callsScreen) callsScreen.hidden = true;
    if (ayatawaaScreen) ayatawaaScreen.hidden = true;
    groupsScreen.hidden = false;
    clearTabStates();
    groupsTabButton?.classList.add("active");
    groupsTabButton?.setAttribute("aria-pressed","true");
    window.YootushiiGroupsRuntime?.refresh?.();
    window.scrollTo({top:0,behavior:"auto"});
  };
  const showCallsTab = () => {
    chatSection.hidden = true;
    if (groupsScreen) groupsScreen.hidden = true;
    if (ayatawaaScreen) ayatawaaScreen.hidden = true;
    if (callsScreen) callsScreen.hidden = false;
    clearTabStates();
    callsTabButton?.classList.add("active");
    callsTabButton?.setAttribute("aria-pressed","true");
    syncCallsTarget();
    window.scrollTo({top:0,behavior:"auto"});
  };
  const showAyatawaaTab = () => {
    chatSection.hidden = true;
    if (groupsScreen) groupsScreen.hidden = true;
    if (callsScreen) callsScreen.hidden = true;
    if (ayatawaaScreen) ayatawaaScreen.hidden = false;
    clearTabStates();
    ayatawaaTabButton?.classList.add("active");
    ayatawaaTabButton?.setAttribute("aria-pressed","true");
    window.scrollTo({top:0,behavior:"auto"});
  };
  groupsTabButton?.addEventListener("click", showGroupsTab);
  ayatawaaTabButton?.addEventListener("click", showAyatawaaTab);
  textileTopButton?.addEventListener("click", event => { event.preventDefault(); showAyatawaaTab(); });
  callsTabButton?.addEventListener("click", showCallsTab);
  callsAudioButton?.addEventListener("click", () => window.YootushiiStartCall?.("audio"));
  callsVideoButton?.addEventListener("click", () => window.YootushiiStartCall?.("video"));

  // El botón Atrás cierra únicamente la vista grupal local; no consulta ni modifica el backend.
  const groupsBackButton = document.getElementById("groupsBackButton");
  const groupsInfoButton = document.getElementById("groupsParticipantsButton");
  const groupsParticipantsPanel = document.getElementById("groupsParticipantsPanel");
  const groupsUi = window.YootushiiGroupsUI;
  const groupsElements = {
    list: document.getElementById("groupsListScreen"),
    conversation: document.getElementById("groupsConversationScreen")
  };
  groupsBackButton?.addEventListener("click", () => groupsUi?.closeConversation(groupsElements));
  groupsInfoButton?.addEventListener("click", () => {
    if (!groupsParticipantsPanel) return;
    groupsParticipantsPanel.hidden = !groupsParticipantsPanel.hidden;
    groupsInfoButton.setAttribute("aria-expanded", String(!groupsParticipantsPanel.hidden));
  });
  chatTabButton?.addEventListener("click", (event) => { event.preventDefault(); showChatTab(); });

  // Android hardware Back: conversation -> chats/contacts -> app home.
  window.addEventListener("yootushiiNativeBack", function () {
    const conversationOpen = !!chatSection?.classList.contains("chat-in-conversation");
    if (conversationOpen) {
      document.getElementById("chatBackButton")?.click();
      return;
    }
    const chatVisible = !!chatSection && !chatSection.hidden;
    if (!chatVisible) {
      showChatTab();
      return;
    }
    window.location.href = "./";
  });

  // Invitaciones con selección explícita de contacto y canal (SMS o WhatsApp).
  const inviteButton = document.getElementById("chatInviteContactsButton");
  const inviteStatus = document.getElementById("chatInviteContactsStatus");
  if (inviteButton && inviteStatus) {
    const inviterId = window.currentSession?.user?.id || "";
    const inviteTarget = new URL("auth.html", window.location.href);
    if (inviterId) inviteTarget.searchParams.set("ref", inviterId);
    const inviteUrl = inviteTarget.href;
    const inviteText = "¡Únete a YootushiiApp! Mensajería hecha desde La Guajira: " + inviteUrl;
    const chooser = document.createElement("div");
    chooser.id = "yootushiiInviteChooser";
    chooser.hidden = true;
    chooser.style.cssText = "display:grid;gap:9px;margin:10px 0;padding:12px;border:1px solid #D99B48;border-radius:14px;background:#102D43";
    const contactSelect = document.createElement("select");
    contactSelect.setAttribute("aria-label", "Selecciona un contacto");
    contactSelect.style.cssText = "width:100%;min-height:42px;border-radius:10px;padding:8px";
    const firstOption = document.createElement("option");
    firstOption.value = "";
    firstOption.textContent = "Selecciona un contacto del teléfono";
    contactSelect.appendChild(firstOption);
    const actions = document.createElement("div");
    actions.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px";
    const smsButton = document.createElement("button");
    smsButton.type = "button";
    smsButton.textContent = window.YootushiiI18n?.t("invites.sms") || "Invitar por SMS";
    const whatsappButton = document.createElement("button");
    whatsappButton.type = "button";
    whatsappButton.textContent = window.YootushiiI18n?.t("invites.whatsapp") || "Invitar por WhatsApp";
    const shareButton = document.createElement("button");
    shareButton.type = "button";
    shareButton.textContent = "Compartir enlace";
    actions.style.gridTemplateColumns = "repeat(3,minmax(0,1fr))";
    actions.append(smsButton, whatsappButton, shareButton);
    chooser.append(contactSelect, actions);
    inviteStatus.insertAdjacentElement("afterend", chooser);
    let selectedPhone = "";
    contactSelect.addEventListener("change", () => {
      selectedPhone = contactSelect.value;
      smsButton.disabled = whatsappButton.disabled = !selectedPhone;
    });
    smsButton.disabled = whatsappButton.disabled = true;
    function normalizedPhone(value) {
      let digits = String(value || "").replace(/\\D/g, "");
      if (digits.length === 10 && digits.startsWith("3")) digits = "57" + digits;
      return digits;
    }
    smsButton.addEventListener("click", () => {
      if (!selectedPhone) return;
      const phone = selectedPhone.replace(/[^+0-9]/g, "");
      window.location.href = "sms:" + phone + "?body=" + encodeURIComponent(inviteText);
      inviteStatus.textContent = "Abriendo Mensajes para confirmar el envío.";
    });
    whatsappButton.addEventListener("click", () => {
      const phone = normalizedPhone(selectedPhone);
      if (!phone) return;
      window.open("https://wa.me/" + phone + "?text=" + encodeURIComponent(inviteText), "_blank", "noopener");
      inviteStatus.textContent = "Abriendo WhatsApp con la invitación preparada.";
    });
    shareButton.addEventListener("click", async () => {
      try {
        if (navigator.share) {
          await navigator.share({ title: "YootushiiApp", text: inviteText, url: inviteUrl });
          inviteStatus.textContent = "Invitación compartida.";
        } else if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(inviteText);
          inviteStatus.textContent = "Enlace copiado. Ya puedes pegarlo en WhatsApp u otra aplicación.";
        } else {
          inviteStatus.textContent = "No se pudo compartir automáticamente. Copia este enlace: " + inviteUrl;
        }
      } catch (error) {
        if (error?.name !== "AbortError") inviteStatus.textContent = error?.message || "No se pudo compartir el enlace.";
      }
    });
    inviteButton.addEventListener("click", async () => {
      chooser.hidden = !chooser.hidden;
      chooser.style.display = chooser.hidden ? "none" : "grid";
      if (chooser.hidden) return;
      inviteStatus.textContent = "Solicitando permiso para consultar tus contactos…";
      try {
        const contactsApi = window.YootushiiNativeContacts;
        if (contactsApi?.listContacts) {
          const result = await contactsApi.listContacts();
          const contacts = (result?.contacts || []).flatMap(contact =>
            (contact.tel || []).map(phone => ({name: contact.name || "Contacto", phone}))
          );
          contactSelect.querySelectorAll("option:not(:first-child)").forEach(option => option.remove());
          contacts.forEach(contact => {
            const option = document.createElement("option");
            option.value = contact.phone;
            option.textContent = contact.name + " · " + contact.phone;
            contactSelect.appendChild(option);
          });
          inviteStatus.textContent = contacts.length
            ? "Elige una persona y después selecciona SMS o WhatsApp."
            : "No encontramos números en la agenda de este dispositivo.";
          return;
        }
        if (navigator.contacts?.select) {
          const contacts = await navigator.contacts.select(["name", "tel"], {multiple:false});
          const contact = contacts?.[0];
          const phone = contact?.tel?.[0];
          if (phone) {
            const option = document.createElement("option");
            option.value = phone;
            option.textContent = (contact.name?.[0] || "Contacto") + " · " + phone;
            contactSelect.appendChild(option);
            contactSelect.value = phone;
            contactSelect.dispatchEvent(new Event("change"));
            inviteStatus.textContent = "Contacto seleccionado. Elige SMS o WhatsApp.";
          }
          return;
        }
        inviteStatus.textContent = "La agenda del teléfono solo está disponible en la APK. También puedes compartir el enlace desde el menú de compartir.";
      } catch (error) {
        inviteStatus.textContent = error?.message || "No se pudo consultar la agenda. Puedes conceder el permiso e intentarlo de nuevo.";
      }
    });
  }

  supabase.auth.onAuthStateChange((event, session) => {
    window.currentSession = session || null;
    if (event === "SIGNED_OUT" || !session) {
      chatSection.hidden = true;
      gate.hidden = false;
      sessionLabel.textContent = "Sesión cerrada";
    }
  });
}
exitButton.addEventListener("click", async () => {
  if (window.supabaseClient) {
    try { await window.YootushiiUnregisterPushSubscription?.(); }
    catch (error) { console.warn("No se pudo retirar la suscripción push:", error); }
    const { error } = await window.supabaseClient.auth.signOut();
    if (error) showError(error);
  } else window.location.href = "./";
});
start().catch(showError);
