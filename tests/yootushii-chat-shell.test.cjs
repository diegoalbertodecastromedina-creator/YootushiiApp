const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync("chat.html", "utf8");
const bootstrap = fs.readFileSync("yootushii-chat-bootstrap.js", "utf8");
const runtime = fs.readFileSync("legacy-extraction/chat-runtime.js", "utf8");
const styles = fs.readFileSync("legacy-extraction/chat-styles.css", "utf8");
const ayatawaa = fs.readFileSync("ayatawaa.js", "utf8");
const ids = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));

test("chat page mounts every required static runtime control", () => {
  const required = [
    "chatSection", "chatInviteContactsButton", "chatSearchForm", "chatSearchInput", "chatSearchResults",
    "chatHandleForm", "chatHandleInput", "chatHandleStatus", "chatContactRequests",
    "chatContactsList", "chatConversationList", "chatMessages", "chatActiveTitle",
    "chatActiveName", "chatStatus", "chatComposeForm", "chatComposeInput",
    "chatSendButton", "chatEnableNotifications", "chatNotificationStatus",
    "chatBackButton", "chatAudioCallButton", "chatVideoCallButton",
    "chatPeerAvatar", "chatPeerAvatarFallback", "chatAttachButton", "chatAttachmentInput",
    "chatPhotoInput", "chatVideoInput", "chatCameraPhotoInput", "chatRecordingTime",
    "chatDiscardRecordingButton", "chatEmojiButton", "chatDocumentInput"
  ];
  for (const id of required) assert.ok(ids.has(id), "Falta el elemento #" + id);
});

test("incoming contact requests are visible in the contacts panel", () => {
  assert.ok(html.includes('<div class="chat-request-section">'));
  assert.ok(!html.includes('<div class="chat-request-section" hidden>'));
  assert.ok(/<h2[^>]*>SOLICITUDES RECIBIDAS<\/h2>/.test(html));
  assert.ok(runtime.includes('vanluc_list_contact_requests'));
});

test("chat remains hidden until a valid session and search controls are visible", () => {
  const page = fs.readFileSync("chat.html", "utf8");
  assert.ok(page.includes("#chatSection[hidden]{display:none!important}"));
  assert.ok(!page.includes('<section id="chatSection" class="hidden">'));
  assert.ok(!page.includes('<div class="chat-legacy-tools" hidden>'));
});

test("chat bootstrap exposes the existing runtime session contract", () => {
  assert.ok(bootstrap.includes("window.supabaseClient = supabase"));
  assert.ok(bootstrap.includes("window.currentSession = data.session"));
  assert.ok(bootstrap.includes("window.openAuth ="));
  assert.ok(bootstrap.includes("auth.getSession()"));
  assert.ok(bootstrap.includes('loadClassicScript("legacy-extraction/chat-runtime.js")'));
});

test("runtime still uses the existing backend object prefixes", () => {
  assert.ok(runtime.includes("vanluc_messages"));
  assert.ok(runtime.includes("vanluc_list_my_conversations"));
  assert.ok(runtime.includes("vanluc_call_signals"));
});

test("chat presentation is branded for Yootushii without changing backend protocols", () => {
  assert.ok(runtime.includes("YootushiiApp"));
  assert.ok(runtime.includes("yootushiiChatRoomPreferences"));
  assert.ok(!runtime.includes("localStorage.getItem(\"vanlucChatRoomPreferences\""));
  for (const marker of ["VANLUC_MEDIA:", "VANLUC_LOCATION:", "VANLUC_CONTACT:", "VANLUC_POLL:", "VANLUC_EVENT:"]) {
    assert.ok(runtime.includes(marker), "Se debe conservar el protocolo existente " + marker);
  }
  assert.ok(runtime.includes("from(\"vanluc_messages\")"));
});

test("phone sign-in and SMS signup verification are the active account flow", () => {
  const authHtml = fs.readFileSync("auth.html", "utf8");
  const adapter = fs.readFileSync("legacy-extraction/yootushii-auth-adapter.js", "utf8");
  const authBootstrap = fs.readFileSync("auth-bootstrap.js", "utf8");
  assert.ok(authHtml.includes('id="phoneLogin"'));
  assert.ok(authHtml.includes('id="phoneSignup" hidden'));
  assert.ok(authBootstrap.includes("auth.signUpPhone"));
  assert.ok(authBootstrap.includes("auth.verifySignupPhone"));
  assert.ok(authHtml.includes('id="login"'));
  assert.ok(authHtml.includes('id="signup"'));
  assert.ok(authHtml.includes('src="legacy-extraction/yootushii-auth-adapter.js"'));
  assert.ok(adapter.includes("async function signInPhone"));
  assert.ok(adapter.includes("async function signUpPhone"));
  assert.ok(adapter.includes("async function verifySignupPhone"));
  assert.ok(adapter.includes('type: "sms"'));
  assert.ok(authHtml.includes('id="phoneVerify"'));
  assert.ok(authHtml.includes('id="resendOtp"'));
  assert.ok(!authBootstrap.includes("phoneAuth.verifyCode"));
  assert.ok(authBootstrap.includes("signInWithPassword"));
});
test("phone login and signup are active while email forms remain legacy-hidden", () => {
  const authHtml = fs.readFileSync("auth.html", "utf8");
  const authBootstrap = fs.readFileSync("auth-bootstrap.js", "utf8");
  assert.ok(authHtml.includes('id="login"'));
  assert.ok(authHtml.includes('id="signup"'));
  assert.ok(authBootstrap.includes('setMode("login")'));
  assert.ok(authBootstrap.includes('signInWithPassword'));
  assert.ok(authBootstrap.includes('auth.signOut()'));
  assert.ok(authHtml.includes('id="phoneLogin"'));
  assert.ok(authHtml.includes('id="phoneSignup" hidden'));
});
test("invite contacts offers SMS, WhatsApp and a system-share fallback without reading contacts automatically", () => {
  assert.ok(bootstrap.includes('new URL("auth.html", window.location.href)'));
  assert.ok(bootstrap.includes('window.open("https://wa.me/"'));
  assert.ok(bootstrap.includes("navigator.share"));
  assert.ok(bootstrap.includes("navigator.clipboard?.writeText"));
  assert.ok(bootstrap.includes('id="chatInviteContactsStatus"') || html.includes('id="chatInviteContactsStatus"'));
});
test("chat loads conversations, identity, requests and contacts immediately after runtime mount", () => {
  const initialLoad = runtime.slice(runtime.lastIndexOf("// Carga inicial:"));
  assert.ok(initialLoad.includes("if (chatRequireSession())"));
  for (const loader of ["chatLoadConversations()", "chatLoadMyHandle()", "chatLoadContactRequests()", "chatLoadContacts()"]) {
    assert.ok(initialLoad.includes(loader), "Falta la carga inicial de " + loader);
  }
  assert.ok(initialLoad.includes("Promise.allSettled"));
});
test("call and action dialogs display Yootushii branding, not inherited VANLUC labels", () => {
  assert.ok(runtime.includes("YOOTUSHII <span>CONNECT</span>"));
  assert.ok(runtime.includes("Usuario Yootushii"));
  assert.ok(!runtime.includes(">VANLUC CONNECT</div>"));
  assert.ok(!runtime.includes("Usuario VANLUC"));
});
test("home navigation button leaves the standalone chat page for the app home", () => {
  assert.ok(html.includes('data-section="homeSection"'));
  assert.ok(bootstrap.includes('document.querySelector(\'[data-section="homeSection"]\')'));
  assert.ok(bootstrap.includes('window.location.href = "./"'));
});
test("home page presents the original Yootushii logo and real access entry points", () => {
  const home = fs.readFileSync("index.html", "utf8");
  assert.ok(home.includes('<img src="logo.svg"'));
  assert.ok(home.includes('alt="Emblema original de YootushiiApp'));
  assert.ok(home.includes('<img src="logo.svg" alt="Emblema original de YootushiiApp'));
  assert.ok(!home.includes('<div class="brand-name">Yootushii<span>App</span></div>'));
  assert.ok(home.includes('href="auth.html"'));
  assert.ok(home.includes("Nuestra palabra."));
  assert.ok(!home.includes("CONVERSACIÓN DE EJEMPLO"));
});

test("conversation watermark uses the official Yootushii logo without obscuring messages", () => {
  const styles = fs.readFileSync("legacy-extraction/chat-styles.css", "utf8");
  assert.ok(styles.includes('background-image:url("../logo.svg")'));
  assert.ok(styles.includes("opacity:.19"));
  assert.ok(styles.includes(".chat-messages>*{position:relative;z-index:1}"));
  assert.ok(!styles.includes('content:"VANLUC"'));
});
test("access screen carries the same official logo and Yootushii visual system", () => {
  const auth = fs.readFileSync("auth.html", "utf8");
  assert.ok(auth.includes('src="logo.svg"'));
  assert.ok(auth.includes("--terra:#D94E34"));
  assert.ok(auth.includes("--sun:#F2A900"));
  assert.ok(auth.includes("linear-gradient(155deg,rgba(16,51,77,.97)"));
  for (const id of ["phoneLogin", "phoneSignup", "login", "signup", "reset", "update", "notice"]) {
    assert.ok(auth.includes('id="' + id + '"'), "Se conserva el flujo de acceso #" + id);
  }
});
test("official emblem is also the browser tab icon on every main screen", () => {
  for (const file of ["index.html", "auth.html", "chat.html"]) {
    const page = fs.readFileSync(file, "utf8");
    assert.ok(page.includes('<link rel="icon" href="logo.svg" type="image/svg+xml">'), file + " debe usar el emblema oficial como favicon");
  }
});

test("chat includes persistent Spanish, English and Wayuunaiki language selection", () => {
  const page = fs.readFileSync("chat.html", "utf8");
  const manager = fs.readFileSync("languageManager.js", "utf8");
  const es = JSON.parse(fs.readFileSync("locales/es.json", "utf8"));
  const en = JSON.parse(fs.readFileSync("locales/en.json", "utf8"));
  const guc = JSON.parse(fs.readFileSync("locales/guc.json", "utf8"));
  assert.match(page, /src="languageManager\.js(?:\?[^\"]*)?"/);
  assert.ok(page.includes('id="chatLanguage"'));
  assert.ok(manager.includes('select.addEventListener("change", function () { setLanguage(select.value); });'));
  assert.equal(es.chat_screen.type_message, "Escribe un mensaje...");
  assert.equal(en.chat_screen.type_message, "Type a message...");
  assert.equal(guc.tabs.chats, "Yootoo");
  assert.ok(manager.includes('localStorage.setItem("yootushii.language", current)'));
  assert.ok(manager.includes('readPath(catalogs.es || {}, key)'));
});


test("access screen supports persistent Spanish and English language selection without enabling unconfigured SMS OTP", () => {
  const authPage = fs.readFileSync("auth.html", "utf8");
  const authScript = fs.readFileSync("auth-bootstrap.js", "utf8");
  const manager = fs.readFileSync("languageManager.js", "utf8");
  const es = JSON.parse(fs.readFileSync("locales/es.json", "utf8"));
  const en = JSON.parse(fs.readFileSync("locales/en.json", "utf8"));
  assert.ok(authPage.includes('id="authLanguage"'));
  assert.match(authPage, /src="languageManager\.js(?:\?[^"]*)?"/);
  assert.ok(authScript.includes('i18n?.setLanguage(event.target.value)'));
  assert.ok(manager.includes('localStorage.setItem("yootushii.language", current)'));
  assert.equal(es.auth.modes.phoneLogin.title, "Entra a tu comunidad");
  assert.equal(en.auth.modes.phoneLogin.title, "Sign in to your community");
  assert.ok(authPage.includes('id="login"'));
  assert.ok(authPage.includes('id="signup"'));
  assert.ok(!authScript.includes("phoneAuth.verifyCode"));
});
test("chat shell avoids diagonal stripe borders and keeps the approved logo asset", () => {
  assert.ok(html.includes('src="logo.svg"'));
  assert.ok(html.includes('body:before{content:none!important}'));
  assert.ok(!html.includes('border-image:repeating-linear-gradient(45deg'));
});


test("options menu uses consistent inline SVG icons and supports Escape dismissal", () => {
  assert.ok(runtime.includes("const menuIconSvg=(key)=>'<svg viewBox=\"0 0 24 24\""));
  assert.ok(runtime.includes('glyph.innerHTML=menuIconSvg(icon)'));
  assert.ok(runtime.includes('document.addEventListener("keydown",closeOnEscape)'));
  assert.ok(runtime.includes('event.key==="Escape"'));
});


test("menu page navigation is not dismissed when its clicked button is replaced", () => {
  assert.ok(runtime.includes('setTimeout(()=>document.addEventListener("click",dismiss,true),0)'));
  assert.ok(runtime.includes('document.removeEventListener("click",dismiss,true)'));
  assert.ok(runtime.includes('eventPath.includes(menu)'));
});


test("settings menu removes global listeners on every close path", () => {
  assert.ok(runtime.includes('menu.__dismissHandler=dismiss;menu.__escapeHandler=closeOnEscape;'));
  assert.ok(runtime.includes('document.removeEventListener("keydown",menu.__escapeHandler)'));
  assert.ok(runtime.includes('document.removeEventListener("click",menu.__dismissHandler,true)'));
});


test("groups screen is isolated from direct conversations and starts safely disabled for creation", () => {
  const groups = html.match(/<section id="groupsScreen"[\s\S]*?<\/section>/);
  assert.ok(groups, "Debe existir una pantalla independiente de Grupos");
  assert.match(groups[0], /hidden/);
  assert.match(groups[0], /id="groupsTitle"/);
  assert.match(groups[0], /Crear grupo<\/button>/);
  assert.match(groups[0], /id="groupsCreateButton"/);
  assert.ok(html.includes("id=\"groupsCreateForm\""));
  assert.ok(html.includes("id=\"groupsInvitationsList\""));
  assert.ok(html.includes('id="groupsTabButton"'));
  assert.ok(html.includes('aria-controls="groupsScreen"'));
  assert.ok(html.includes('id="chatTabButton"'));
  assert.ok(bootstrap.includes('groupsTabButton?.addEventListener("click", showGroupsTab)'));
  assert.ok(bootstrap.includes('chatTabButton?.addEventListener("click"'));
  assert.ok(bootstrap.includes('chatSection.hidden = true'));
  assert.ok(bootstrap.includes('groupsScreen.hidden = false'));
  assert.ok(bootstrap.includes('groupsScreen.hidden = true'));
  assert.ok(html.includes('id="chatAudioCallButton"'));
  assert.ok(html.includes('id="chatVideoCallButton"'));
  assert.ok(!bootstrap.includes('rpc("vanluc_create_group"'));
  assert.ok(!bootstrap.includes('rpc("vanluc_list_my_groups"'));
});


test("chat and groups navigation updates accessible selected state and uses supported scrolling", () => {
  assert.ok(bootstrap.includes('chatTabButton?.setAttribute("aria-pressed","true")'));
  assert.ok(bootstrap.includes('groupsTabButton?.setAttribute("aria-pressed","true")'));
  assert.ok(bootstrap.includes('[chatTabButton,groupsTabButton,ayatawaaTabButton].forEach(button => {') && bootstrap.includes('button?.setAttribute("aria-pressed","false")'));
  assert.ok(bootstrap.includes('window.scrollTo({top:0,behavior:"auto"})'));
  assert.ok(!bootstrap.includes('behavior:"instant"'));
});


test("group UI helpers render trusted participant identities and escape message text", () => {
  class FakeElement {
    constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.textContent = ""; this.className = ""; }
    appendChild(child) { this.children.push(child); return child; }
    replaceChildren() { this.children = []; }
  }
  const fakeWindow = { location: { href: "https://yootushii.example/chat.html" } };
  const source = fs.readFileSync("legacy-extraction/groups-ui.js", "utf8");
  vm.runInNewContext(source, { window: fakeWindow, URL, Map, Object, Array, Date, Number, String });
  const ui = fakeWindow.YootushiiGroupsUI;
  assert.ok(ui, "El módulo independiente de Grupos debe estar disponible");

  const doc = { createElement: (tag) => new FakeElement(tag) };
  const message = ui.createMessage(
    { id: "m1", sender_id: "user-b", body: "<script>alert(1)</script>", created_at: "2026-12-13T12:00:00Z" },
    { display_name: "<img src=x onerror=alert(1)>", avatar_url: "javascript:alert(1)" },
    "user-a",
    doc
  );
  assert.equal(message.className, "yoo-group-message");
  assert.equal(message.children[0].children[0].textContent, "<img src=x onerror=alert(1)>");
  assert.equal(message.children[0].children.length, 1, "No debe aceptar URLs de avatar con protocolos inseguros");
  assert.equal(message.children[1].textContent, "<script>alert(1)</script>");
  assert.equal(message.innerHTML, undefined, "El renderizado no debe inyectar HTML");

  const own = ui.createMessage({ sender_id: "user-a", body: "Hola" }, null, "user-a", doc);
  assert.equal(own.className, "yoo-group-message is-own");
  assert.equal(own.children.length, 2, "Los mensajes propios no repiten la identidad del remitente");

  const participants = new FakeElement("div");
  ui.renderParticipants(participants, [
    { user_id: "user-a", display_name: "Yo", role: "admin" },
    { user_id: "user-b", display_name: "Amiga", role: "member" }
  ], "user-a", doc);
  assert.equal(participants.children.length, 2);
  assert.equal(participants.children[0].children[0].textContent, "Yo");
  assert.equal(participants.children[0].children[1].textContent, "Tú");
  assert.equal(participants.children[0].children[2].textContent, "Administrador");
});

test("groups UI module loads only after authenticated chat runtime and never opens direct-call APIs", () => {
  assert.ok(bootstrap.indexOf('await loadClassicScript("legacy-extraction/chat-runtime.js")') < bootstrap.indexOf('await loadClassicScript("legacy-extraction/groups-ui.js")'));
  const groupsUi = fs.readFileSync("legacy-extraction/groups-ui.js", "utf8");
  assert.ok(!groupsUi.includes("vanluc_get_chat_peer"));
  assert.ok(!groupsUi.includes("vanluc_create_group"));
  assert.ok(!groupsUi.includes("vanluc_list_my_groups"));
});


test("group conversation shell is separate, has no direct-call controls and keeps sending disabled", () => {
  const start = html.indexOf('<section id="groupsConversationScreen"');
  const end = html.indexOf('<p class="yoo-groups-footnote"', start);
  assert.ok(start >= 0 && end > start, "Debe existir una pantalla independiente de conversación grupal");
  const screen = html.slice(start, end);
  assert.ok(screen.includes('id="groupsMessages"'));
  assert.ok(screen.includes('id="groupsParticipantsList"'));
  assert.ok(screen.includes('id="groupsBackButton"'));
  assert.ok(screen.includes('id="groupsParticipantsButton"'));
  assert.ok(/id="groupsComposeInput"[^>]*disabled/.test(screen));
  assert.ok(/id="groupsSendButton"[^>]*disabled/.test(screen));
  assert.ok(!screen.includes("chatAudioCallButton"));
  assert.ok(!screen.includes("chatVideoCallButton"));
  assert.ok(bootstrap.includes('groupsBackButton?.addEventListener("click"'));
  assert.ok(bootstrap.includes('groupsInfoButton?.addEventListener("click"'));
});

test("group conversation helper opens only with an identified group and closes locally", () => {
  const source = fs.readFileSync("legacy-extraction/groups-ui.js", "utf8");
  const fakeWindow = { location: { href: "https://yootushii.example/chat.html" } };
  vm.runInNewContext(source, { window: fakeWindow, URL, Map, Object, Array, Date, Number, String });
  const ui = fakeWindow.YootushiiGroupsUI;
  const list = { hidden: false };
  const conversation = { hidden: true, dataset: {} };
  const title = { textContent: "" };
  const meta = { textContent: "" };
  const participants = { replaceChildren() {}, appendChild() {} };
  const messages = { replaceChildren() {}, appendChild() {} };
  const elements = { list, conversation, title, meta, participants, messages };
  assert.equal(ui.openConversation(elements, {}, [], [], {}, "me", null), false);
  assert.equal(list.hidden, false);
  assert.equal(ui.openConversation(elements, { id: "group-1", title: "Familia" }, [], [], {}, "me", null), true);
  assert.equal(title.textContent, "Familia");
  assert.equal(conversation.dataset.groupId, "group-1");
  assert.equal(list.hidden, true);
  assert.equal(conversation.hidden, false);
  assert.equal(ui.closeConversation(elements), true);
  assert.equal(list.hidden, false);
  assert.equal(conversation.hidden, true);
});


test("A'yatawaa is opened from the textile shortcut and remains localized", () => {
  assert.ok(html.includes('id="yooTextileTopButton"'));
  assert.ok(!html.includes('id="ayatawaaTabButton"'));
  assert.ok(html.includes('id="ayatawaaScreen"'));
  assert.ok(bootstrap.includes("showAyatawaaTab"));
  assert.ok(bootstrap.includes('textileTopButton?.addEventListener("click", event => { event.preventDefault(); showAyatawaaTab(); })'));
  assert.ok(fs.existsSync("ayatawaa.js"));
  assert.ok(fs.readFileSync("ayatawaa.js","utf8").includes("Molokonoutayaa"));
  for (const locale of ["es","en","ar"]) {
    const catalog=JSON.parse(fs.readFileSync("locales/"+locale+".json","utf8"));
    assert.ok(catalog.tabs.ayatawaa);
    assert.ok(catalog.ayatawaa_screen.review_notice);
  }
});
test("voice recordings require preview confirmation before upload", () => {
  assert.ok(html.includes('id="chatVoicePreviewPlayer"'));
  assert.ok(html.includes('id="chatSendVoicePreviewButton"'));
  assert.ok(html.includes('id="chatCancelVoicePreviewButton"'));
  assert.ok(runtime.includes("chatPendingVoiceFile=new File"));
  assert.ok(runtime.includes("const sent=await chatUploadMedia(chatPendingVoiceFile"));
  assert.ok(!runtime.includes('await chatUploadMedia(file,"audio","Nota de voz");'));
});

test("voice recording stays tied to the conversation where it began", () => {
  assert.ok(runtime.includes("chatRecordingConversationId=activeChatId;chatRecorder.start()"));
  assert.ok(runtime.includes("chatPendingVoiceConversationId=chatRecordingConversationId"));
  assert.ok(runtime.includes("if(chatPendingVoiceFile){chatSetStatus"));
});


test("chat conversation restores the right textile border and keeps message/call controls visible", () => {
  const page = fs.readFileSync("chat.html", "utf8");
  const styles = fs.readFileSync("legacy-extraction/chat-styles.css", "utf8");
  assert.ok(page.includes("#chatSection .chat-conversation::before"));
  assert.ok(page.includes("#chatSection .chat-conversation::after"));
  assert.ok(page.includes("#chatSection .chat-conversation::before,#chatSection .chat-conversation::after{display:block!important"));
  assert.ok(!page.includes(".chat-head-actions{display:none!important}"));
  assert.ok(!styles.includes("#chatSection.chat-in-conversation .chat-media-tools{display:none!important}"));
  for (const id of ["chatEmojiButton","chatAttachButton","chatSendButton","chatAudioCallButton","chatVideoCallButton"]) {
    assert.ok(page.includes('id="' + id + '"'), "Se conserva el control #" + id);
  }
  assert.ok(page.includes("#chatSection.chat-in-conversation .chat-compose .chat-inline-tool{display:grid!important"));
});


test("chat shell stays centered and does not overflow horizontally on narrow screens", () => {
  assert.ok(html.includes(".yoo-main{width:100%;max-width:760px;margin-left:auto!important;margin-right:auto!important}"));
  assert.ok(html.includes("#chatSection.chat-in-conversation .chat-shell{width:100%!important;max-width:760px!important;margin-left:auto!important;margin-right:auto!important}"));
  assert.ok(html.includes("@media(max-width:760px)"));
  assert.ok(html.includes("overflow-x:hidden"));
});

test("auth page does not jump to chat during delayed initial session lookup", () => {
  const authPage = fs.readFileSync("auth.html", "utf8");
  const authBootstrap = fs.readFileSync("auth-bootstrap.js", "utf8");
  assert.ok(authPage.includes("display:flex;align-items:flex-start"));
  assert.ok(authPage.includes('id="continueToChat"'));
  assert.ok(authBootstrap.includes('if(event==="INITIAL_SESSION")'));
  assert.ok(authBootstrap.includes('$("continueToChat").hidden=false'));
  assert.ok(authBootstrap.includes('window.location.replace("chat.html")'));
});


test("voice and video calls mount in a full-screen layer and receive incoming signals", () => {
  assert.ok(runtime.includes('document.body.appendChild(root);'));
  assert.ok(!runtime.includes('(conversationPane||document.body).appendChild(root)'));
  assert.ok(runtime.includes('vanlucStartCallSignalListener();'));
  assert.ok(runtime.includes('chatOpenConversation(signal.conversation_id,profile.display_name||"Contacto Yootushii").catch'));
  assert.ok(runtime.includes('status==="CHANNEL_ERROR"||status==="TIMED_OUT"'));
  assert.ok(html.includes('.vanluc-call-overlay{position:fixed!important;inset:0!important;'));
  assert.ok(html.includes('.chat-head-actions #chatAudioCallButton'));
  assert.ok(html.includes('.chat-head-actions #chatVideoCallButton'));
});


test("incoming calls restore the chat tab when another app section is open", () => {
  assert.ok(runtime.includes('if(document.getElementById("chatSection")?.hidden)document.getElementById("chatTabButton")?.click();'));
  assert.ok(!runtime.includes('if(document.getElementById("callsScreen")&&!document.getElementById("callsScreen").hidden)'));
});


test("active voice and video call UI occupies the full device viewport", () => {
  assert.ok(html.includes(".vanluc-call-overlay{position:fixed!important;inset:0!important;"));
  assert.ok(html.includes("height:100dvh"));
  assert.ok(html.includes("max-height:calc(100dvh - 230px)"));
  assert.ok(runtime.includes("document.body.appendChild(root);"));
  assert.ok(!runtime.includes('(conversationPane||document.body).appendChild(root)'));
});


test("video call stage scales with the visible mobile viewport", () => {
  assert.ok(html.includes("height:clamp(250px,56dvh,560px)"));
  assert.ok(html.includes("env(safe-area-inset-top)"));
  assert.ok(html.includes("env(safe-area-inset-bottom)"));
});


test("video calls adapt to portrait and landscape without requiring fullscreen controls", () => {
  assert.ok(html.includes("@media(orientation:landscape)"));
  assert.ok(html.includes(".vanluc-call-videos.local-large #vanlucLocalVideo"));
  assert.ok(html.includes(".vanluc-call-videos #vanlucLocalVideo"));
  assert.ok(runtime.includes('stage.classList.toggle("local-large")'));
  assert.ok(styles.includes('#vanlucRemoteVideo') && styles.includes('scaleX(-1)'));
  assert.ok(!runtime.includes('id="vanlucCallExpand"'));
});

test("video call uses a small tappable self-view, no bottom toolbar, and contact fallback photo", () => {
  assert.ok(runtime.includes('root.querySelector("#vanlucLocalVideo").addEventListener("click",function(){stage.classList.toggle("local-large");})'));
  assert.ok(runtime.includes('root.querySelector("#vanlucRemoteVideo").addEventListener("click",function(){stage.classList.remove("local-large");})'));
  assert.ok(runtime.includes('id="vanlucRemotePlaceholder"'));
  assert.ok(runtime.includes('root.querySelector("#vanlucRemotePlaceholderName").textContent=name'));
  assert.ok(runtime.includes('root.querySelector("#vanlucCallSpeakerTop")'));
  assert.ok(runtime.includes('remoteVideo.muted=true'));
  assert.ok(runtime.includes('const remoteVideoStream=new MediaStream()'));
  assert.ok(runtime.includes('const remoteAudioStream=new MediaStream()'));
  assert.ok(html.includes(".vanluc-call-controls{display:none!important}"));
  assert.ok(html.includes(".vanluc-call-videos #vanlucLocalVideo"));
  assert.ok(!runtime.includes('id="vanlucCallExpand"'));
  assert.ok(!runtime.includes('id="vanlucCallHangup" class="vanluc-call-end"'));
});

test("Android camera switching releases the active camera and restores it when the new source fails", () => {
  const switcher = runtime.slice(runtime.indexOf("async function vanlucSwitchCamera()"), runtime.indexOf("async function vanlucGetPeerProfile("));
  assert.ok(switcher.indexOf("call.localStream.removeTrack(oldTrack)") < switcher.indexOf("oldTrack.stop()"));
  assert.ok(switcher.indexOf("oldTrack.stop()") < switcher.indexOf("getUserMedia({video:{facingMode:{ideal:nextFacing}"));
  assert.ok(switcher.includes("facingMode:{ideal:oldFacing}"));
  assert.ok(switcher.includes("sender.replaceTrack(restoredTrack)"));
  assert.ok(switcher.includes("call.cameraSwitching=true"));
  assert.ok(switcher.includes("call.cameraSwitching=false"));
  assert.ok(runtime.includes('cameraFacing:"user",localStream:null'));
});

test("video calls use the full visible viewport and expose a clearly labeled camera switch", () => {
  assert.ok(runtime.includes('root.style.position="fixed";root.style.inset="0";root.style.width="100vw";root.style.height="100vh";root.style.height="100dvh"'));
  assert.ok(runtime.includes('root.classList.toggle("video-call",mode==="video")'));
  assert.ok(runtime.includes('id="vanlucCallSwitchTop" type="button" aria-label="Cambiar cámara" title="Cambiar cámara"><span aria-hidden="true">↻</span><small>CAMBIAR</small>'));
  assert.ok(html.includes(".vanluc-call-overlay.video-call .vanluc-call-videos{position:relative;display:block;flex:1 1 auto"));
  assert.ok(html.includes("z-index:2147483647!important"));
});

test("self preview and requested remote camera mirror are explicitly styled", () => {
  assert.ok(runtime.includes("function vanlucApplyLocalMirror()"));
  assert.ok(runtime.includes('local.classList.toggle("is-mirrored",!!vanlucCall&&(vanlucCall.cameraFacing||"user")==="user")'));
  assert.ok(runtime.includes("vanlucApplyLocalMirror();"));
  assert.ok(html.includes("#vanlucLocalVideo.is-mirrored{transform:scaleX(-1)}"));
  assert.ok(!html.includes("#vanlucRemoteVideo.is-mirrored"));
});

test("clear chat hides existing messages only on this device without deleting shared messages", () => {
  assert.ok(runtime.includes('return "yootushii.chat.clearedAt."+currentSession.user.id+"."+conversationId'));
  assert.ok(runtime.includes("window.confirm("));
  assert.ok(runtime.includes("localStorage.setItem(chatClearStorageKey(activeChatId),String(Date.now()))"));
  assert.ok(runtime.includes("new Date(message.created_at||0).getTime()>clearBefore"));
  assert.ok(runtime.includes("getTime()<=chatGetClearBefore(conversationId)"));
  assert.ok(runtime.includes('["clear-chat","⊘","Vaciar chat"'));
  assert.ok(runtime.includes('if(action==="clear-chat"){chatClearConversationForDevice();return;}'));
  assert.ok(!runtime.includes('from("vanluc_messages").delete()'));
});


test("outgoing calls play a gentle ringback and stop it on answer, connection or end", () => {
  assert.ok(runtime.includes("function vanlucStartRingback()"));
  assert.ok(runtime.includes("function vanlucStopRingback()"));
  assert.ok(runtime.includes('yooPlayTone("call",true)'));
  assert.ok(runtime.includes("YOO_TONE_LIBRARY"));
  assert.ok(runtime.includes("vanlucStartRingback();"));
  assert.ok(runtime.includes('if(signal.signal_type==="answer" && vanlucCall.pc){\n          vanlucStopRingback();'));
  assert.ok(runtime.includes('if(pc.connectionState==="connected"){vanlucStopRingback();'));
  assert.ok(runtime.includes("async function vanlucEndCall(notifyPeer) {\n        if(vanlucCallEnding)return;\n        vanlucCallEnding=true;\n        vanlucCallBusy=true;\n        vanlucStopRingback();"));
});


test("La pantalla principal prioriza chats y guarda contactos dentro de Añadir", () => {
  assert.match(html,/chat-contact-section[\s\S]*?hidden/);
  assert.match(html,/id="yooAddContactButton"/);
  assert.match(bootstrap,/contactsPanel\.hidden = !opening/);
});
test("La barra de búsqueda queda sin botón visible y la mochila abre A'yatawaa", () => {
  assert.match(html,/chat-search-submit-visually-hidden/);
  assert.match(html,/id="yooTextileTopButton"/);
  assert.match(bootstrap,/textileTopButton\?\.addEventListener/);
});
test("La navegación inferior no muestra una pestaña independiente de llamadas", () => {
  assert.doesNotMatch(html,/<button[^>]*id="callsTabButton"/);
});
test("Grupos y memoria textil muestran ilustraciones visuales", () => {
  assert.match(html,/yoo-wayuu-pair/);
  assert.match(ayatawaa,/yoo-kanasu-image/);
});

test("chat removes duplicate avatar fallback and keeps the Guajira wallpaper visible behind translucent messages", () => {
  assert.ok(html.includes(".chat-peer-avatar-fallback[hidden],.chat-peer-avatar[hidden]{display:none!important}"));
  assert.ok(html.includes(".chat-messages:before,"));
  assert.ok(html.includes("content:none!important;display:none!important"));
  assert.ok(html.includes("rgba(9,30,43,.46)"));
  assert.ok(html.includes('url("../assets/guajira-wallpaper.svg")'));
});
test("contact profile opens from the avatar or name and exposes real conversation tools", () => {
  assert.ok(runtime.includes("function chatShowPeerProfile()"));
  assert.ok(runtime.includes("activeChatPeerId = peerResult.data"));
  assert.ok(runtime.includes('addOption("▣","Administrar almacenamiento"'));
  assert.ok(runtime.includes('addOption("♧","Notificaciones"'));
  assert.ok(runtime.includes('addOption("◉","Restringir y ocultar este chat en el dispositivo"'));
  assert.ok(runtime.includes('addOption("⊘","Bloquear este contacto"'));
  assert.ok(runtime.includes('addOption("⌫","Vaciar chat"'));
  assert.ok(runtime.includes('addOption("↗","Compartir este chat"'));
  assert.ok(runtime.includes('addOption("✎","Editar este chat"'));
  assert.ok(runtime.includes('createSignedUrl(item.path,3600)'));
});

test("contact profile loads the local alias, activates Web Push, and filters shared files by type", () => {
  assert.ok(runtime.includes('localStorage.getItem("yootushii.chat.alias."+currentSession.user.id+"."+conversationId)'));
  assert.ok(runtime.includes('addOption("♧","Notificaciones","Activar llamadas y mensajes incluso en segundo plano",()=>{backdrop.remove();chatRequestNotifications();});'));
  assert.ok(runtime.includes("chatRegisterPushSubscription();"));
  assert.ok(runtime.includes("chatStartNotificationListener();"));
  assert.ok(runtime.includes('const labels={all:"Todo",image:"Fotos",video:"Vídeos",audio:"Audios",document:"Documentos",link:"Enlaces"}'));
  assert.ok(runtime.includes('a.dataset.kind=item.kind'));
  assert.ok(runtime.includes('createSignedUrl(item.path,3600)'));
});

test("La protección de chat persiste en este dispositivo y puede desactivarse desde una cubierta de revelado", () => {
  assert.ok(runtime.includes('function chatHiddenStorageKey(conversationId)'));
  assert.ok(runtime.includes('localStorage.getItem(chatHiddenStorageKey(conversationId))==="1"'));
  assert.ok(runtime.includes('localStorage.setItem(chatHiddenStorageKey(activeChatId),"1")'));
  assert.ok(runtime.includes('id="yootushiiHiddenChatCover"'));
  assert.ok(runtime.includes('textContent="Mostrar conversación"'));
  assert.ok(runtime.includes('localStorage.removeItem(chatHiddenStorageKey(activeChatId))'));
  assert.ok(runtime.includes('chatApplyHiddenState();\n        activeChatChannel'));
});

test("Wayuunaiki catalog keeps coverage metrics without claiming the approved dictionary is provisional", () => {
  const manager = fs.readFileSync("languageManager.js", "utf8");
  const spanish = JSON.parse(fs.readFileSync("locales/es.json", "utf8"));
  const wayuunaiki = JSON.parse(fs.readFileSync("locales/guc.json", "utf8"));
  const count = value => Object.values(value || {}).reduce((sum, item) => sum + (typeof item === "string" && item.trim() ? 1 : item && typeof item === "object" && !Array.isArray(item) ? count(item) : 0), 0);
  assert.ok(count(wayuunaiki) <= count(spanish));
  assert.ok(manager.includes("function getCoverage(code)"));
  assert.ok(manager.includes("updateWayuunaikiNotice();"));
  assert.ok(manager.includes("No mostrar avisos heredados"));
  assert.ok(!manager.includes("Catálogo provisional"));
  assert.ok(!manager.includes("revisarse con hablantes y la comunidad Wayuu"));
  assert.ok(manager.includes("getCoverage: getCoverage"));
});

test("An active session screen is re-rendered when the selected language changes", () => {
  const auth = fs.readFileSync("auth-bootstrap.js", "utf8");
  const spanish = JSON.parse(fs.readFileSync("locales/es.json", "utf8"));
  const english = JSON.parse(fs.readFileSync("locales/en.json", "utf8"));
  const arabic = JSON.parse(fs.readFileSync("locales/ar.json", "utf8"));
  assert.ok(auth.includes("let sessionScreenActive = false"));
  assert.ok(auth.includes("function renderSessionScreen()"));
  assert.ok(auth.includes("if(sessionScreenActive){renderSessionScreen();}"));
  for (const locale of [spanish, english, arabic]) {
    assert.ok(locale.auth.session.title);
    assert.ok(locale.auth.session.intro);
    assert.ok(locale.auth.session.continue);
    assert.ok(locale.auth.session.logout);
    assert.ok(locale.auth.session.device_open);
  }
});
