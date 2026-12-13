const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("chat.html", "utf8");
const bootstrap = fs.readFileSync("yootushii-chat-bootstrap.js", "utf8");
const runtime = fs.readFileSync("legacy-extraction/chat-runtime.js", "utf8");
const ids = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));

test("chat page mounts every required static runtime control", () => {
  const required = [
    "chatSection", "chatSearchForm", "chatSearchInput", "chatSearchResults",
    "chatHandleForm", "chatHandleInput", "chatHandleStatus", "chatContactRequests",
    "chatContactsList", "chatConversationList", "chatMessages", "chatActiveTitle",
    "chatActiveName", "chatStatus", "chatComposeForm", "chatComposeInput",
    "chatSendButton", "chatEnableNotifications", "chatNotificationStatus",
    "chatBackButton", "chatAudioCallButton", "chatVideoCallButton", "chatMoreButton",
    "chatPeerAvatar", "chatPeerAvatarFallback", "chatAttachButton", "chatAttachmentInput",
    "chatPhotoInput", "chatVideoInput", "chatCameraPhotoInput", "chatRecordingTime",
    "chatDiscardRecordingButton", "chatEmojiButton", "chatDocumentInput"
  ];
  for (const id of required) assert.ok(ids.has(id), "Falta el elemento #" + id);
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
