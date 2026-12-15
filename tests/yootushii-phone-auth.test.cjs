const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("legacy-extraction/yootushii-independent-phone-auth.js", "utf8");

function makeClient() {
  const calls = [];
  const session = { user: { id: "same-existing-user-uuid", phone: "+573001234567" }, access_token: "test-token" };
  const auth = {
    async getSession() { calls.push(["getSession"]); return { data: { session }, error: null }; },
    onAuthStateChange(callback) { return { data: { subscription: { unsubscribe() { calls.push(["unsubscribe"]); } } } }; },
    async signInWithOtp(args) { calls.push(["signInWithOtp", args]); return { error: null }; },
    async verifyOtp(args) { calls.push(["verifyOtp", args]); return { data: { session, user: session.user }, error: null }; },
    async updateUser(args) { calls.push(["updateUser", args]); return { data: { user: session.user }, error: null }; },
    async signOut(options) { calls.push(["signOut", options]); return { error: null }; }
  };
  return { calls, auth, functions: { async invoke(name,args) { calls.push(["invoke",name,args]); return {data:{success:true},error:null}; } } };
}

function createAdapter(client) {
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox, { filename: "yootushii-phone-auth.js" });
  return sandbox.window.YootushiiPhoneAuth.create({ supabase: client });
}

test("signup sends SMS OTP with independent Yootushii profile metadata and no legacy RPC", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  const result = await adapter.requestSignupCode({
    phone: "+57 300-123-4567", fullName: "Persona de Prueba", handle: "@Mi_Usuario", clan: "pushaina", territory: "Maicao"
  });
  assert.equal(result.phone, "+573001234567");
  assert.equal(client.calls.some(call => call[0] === "rpc"), false);
  const request = client.calls.find(call => call[0] === "signInWithOtp")[1];
  assert.equal(request.phone, "+573001234567");
  assert.equal(request.options.shouldCreateUser, true);
  assert.equal(request.options.channel, "sms");
  assert.equal(request.options.data.full_name, "Persona de Prueba");
  assert.equal(request.options.data.yootushii_username, "mi_usuario");
  assert.equal(request.options.data.clan, "pushaina");
  assert.equal(request.options.data.territory, "Maicao");
  assert.equal(Object.hasOwn(request.options.data, "email"), false);
});

test("login sends OTP without silently creating a second account", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.requestLoginCode("+573001234567");
  const request = client.calls.find(call => call[0] === "signInWithOtp")[1];
  assert.equal(request.options.shouldCreateUser, false);
});

test("verifies SMS code and retains the existing Supabase user UUID", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.init();
  const result = await adapter.verifyCode("+573001234567", "123456");
  assert.equal(result.session.user.id, "same-existing-user-uuid");
  assert.equal(client.calls.find(call => call[0] === "verifyOtp")[1].type, "sms");
  assert.equal(adapter.getSession().user.id, "same-existing-user-uuid");
});

test("links and verifies a phone on an existing account without changing its UUID", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.init();
  await adapter.requestPhoneLink("+573001234567");
  await adapter.verifyPhoneLink("+573001234567", "654321");
  assert.equal(client.calls.find(call => call[0] === "updateUser")[1].phone, "+573001234567");
  assert.equal(client.calls.find(call => call[0] === "verifyOtp")[1].type, "phone_change");
  assert.equal(adapter.getSession().user.id, "same-existing-user-uuid");
});

test("rejects invalid phone numbers and codes before contacting Supabase", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await assert.rejects(adapter.requestLoginCode("3001234567"), /código internacional/);
  await assert.rejects(adapter.verifyCode("+573001234567", "abc"), /código de verificación/);
  assert.equal(client.calls.length, 0);
});

test("account deletion requests a fresh phone code before calling the protected function", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.init();
  const request = await adapter.requestDeletionCode();
  assert.equal(request.phone, "+573001234567");
  await adapter.verifyDeletionCode(request.phone, "123456");
  const result = await adapter.deleteAccount("ELIMINAR");
  assert.equal(result.success, true);
  const otp = client.calls.find(call => call[0] === "signInWithOtp")[1];
  assert.equal(otp.options.shouldCreateUser, false);
  assert.equal(client.calls.find(call => call[0] === "verifyOtp")[1].type, "sms");
  const invoke = client.calls.find(call => call[0] === "invoke");
  assert.equal(invoke[1], "delete-yootushii-account");
  assert.equal(invoke[2].body.confirmation, "ELIMINAR");
  assert.equal(adapter.getSession(), null);
});
