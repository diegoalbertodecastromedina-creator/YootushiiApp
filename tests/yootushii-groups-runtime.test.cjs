const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const runtime = fs.readFileSync("legacy-extraction/groups-runtime.js", "utf8");
const markup = fs.readFileSync("chat.html", "utf8");
const bootstrap = fs.readFileSync("yootushii-chat-bootstrap.js", "utf8");

test("group runtime uses authenticated invitation and membership RPCs", () => {
  for (const name of [
    "vanluc_create_group_invites",
    "vanluc_respond_group_invite",
    "vanluc_list_my_group_invites",
    "vanluc_list_my_groups",
    "vanluc_list_group_members"
  ]) assert.ok(runtime.includes(name), "missing RPC: " + name);
});

test("group chat sends and listens to persisted messages", () => {
  assert.match(runtime, /from\(["']vanluc_messages["']\)/);
  assert.match(runtime, /postgres_changes/);
  assert.match(runtime, /conversation_id/);
});

test("group creation UI is connected and runtime loads after the session", () => {
  assert.match(markup, /id="groupsCreateButton"/);
  assert.match(markup, /id="groupsCreateForm"/);
  assert.match(markup, /id="groupsInvitationsList"/);
  assert.match(bootstrap, /legacy-extraction\/groups-runtime\.js/);
  assert.match(bootstrap, /YootushiiGroupsRuntime\?\.init\(\)/);
});

test("group runtime does not render untrusted message content as HTML", () => {
  assert.doesNotMatch(runtime, /innerHTML\s*=/);
});

test("group invite dialog can open the Android contact picker and resolve selected numbers", () => {
  assert.match(markup, /id="groupsPhonebookButton"/);
  assert.match(markup, /id="groupsPhonebookStatus"/);
  assert.match(runtime, /navigator\.contacts\.select/);
  assert.match(runtime, /vanluc_resolve_phonebook_contacts/);
  assert.match(runtime, /vanluc_send_contact_request/);
  assert.match(runtime, /normalizePhoneDigits/);
});
