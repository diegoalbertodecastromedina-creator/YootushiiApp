const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("chat.html", "utf8");
const bootstrap = fs.readFileSync("yootushii-chat-bootstrap.js", "utf8");
const runtime = fs.readFileSync("legacy-extraction/chat-runtime.js", "utf8");
const ids = new Set([...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(match => match[1]));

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

test("chat bootstrap exposes only the legacy session contract", () => {
  assert.match(bootstrap, /window\\.supabaseClient\\s*=\\s*supabase/);
  assert.match(bootstrap, /window\\.currentSession\\s*=\\s*data\\.session/);
  assert.match(bootstrap, /window\\.openAuth\\s*=/);
  assert.match(bootstrap, /auth\\.getSession\\(\\)/);
  assert.match(bootstrap, /loadClassicScript\\("legacy-extraction\\/chat-runtime\\.js"\\)/);
});

test("runtime still uses the existing backend object prefixes", () => {
  assert.match(runtime, /vanluc_messages/);
  assert.match(runtime, /vanluc_conversations/);
  assert.match(runtime, /vanluc_call_signals/);
});
