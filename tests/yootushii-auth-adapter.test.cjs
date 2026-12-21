const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("legacy-extraction/yootushii-auth-adapter.js", "utf8");

function makeClient() {
  const calls = [];
  const user = { id: "yootushii-user-uuid", phone: "+573001234567", user_metadata: { yootushii_username: "mi_usuario" } };
  const session = { user, access_token: "test-token", refresh_token: "refresh-token" };
  return {
    calls,
    auth: {
      async getSession() { calls.push(["getSession"]); return { data: { session }, error: null }; },
      onAuthStateChange(callback) { calls.push(["onAuthStateChange"]); return { data: { subscription: { unsubscribe() { calls.push(["unsubscribe"]); } } } }; },
      async signInWithPassword(args) { calls.push(["signInWithPassword", args]); return { data: { user, session }, error: null }; },
      async signUp(args) { calls.push(["signUp", args]); return { data: { user, session }, error: null }; },
      async signOut() { calls.push(["signOut"]); return { error: null }; },
      async updateUser(args) { calls.push(["updateUser", args]); return { data: { user }, error: null }; },
      async verifyOtp(args) { calls.push(["verifyOtp", args]); return { data: { user, session }, error: null }; },
      async refreshSession() { calls.push(["refreshSession"]); return { data: { session }, error: null }; }
    },
    functions: {
      async invoke(name, args) { calls.push(["invoke", name, args]); return { data: { success: true, user }, error: null }; }
    }
  };
}

function createAdapter(client) {
  const sandbox = { window: {}, console };
  vm.runInNewContext(source, sandbox, { filename: "yootushii-auth-adapter.js" });
  return sandbox.window.YootushiiAuthAdapter.create({ supabase: client });
}

test("initializes with the dedicated client and keeps the same Supabase UUID", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  const session = await adapter.init();
  assert.equal(session.user.id, "yootushii-user-uuid");
  assert.equal(adapter.getSession().user.id, "yootushii-user-uuid");
  assert.equal(adapter.getSupabaseClient(), client);
  adapter.destroy();
  assert.ok(client.calls.some(call => call[0] === "unsubscribe"));
});

test("registers with phone and password using Yootushii metadata, without SMS or email", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.signUpPhone({
    phone: "+57 300-123-4567",
    password: "ClaveSegura123",
    fullName: "Persona de Prueba",
    username: "@Mi_Usuario",
    clan: "pushaina",
    territory: "Maicao"
  });
  const signup = client.calls.find(call => call[0] === "signUp")[1];
  assert.equal(signup.phone, "+573001234567");
  assert.equal(signup.password, "ClaveSegura123");
  assert.equal(signup.options.data.full_name, "Persona de Prueba");
  assert.equal(signup.options.data.yootushii_username, "mi_usuario");
  assert.equal(signup.options.data.clan, "pushaina");
  assert.equal(signup.options.data.territory, "Maicao");
  assert.equal(Object.hasOwn(signup.options.data, "email"), false);
  assert.equal(client.calls.some(call => call[0] === "signInWithOtp"), false);
});

test("signs in with phone and password", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.signInPhone("+57 300 123 4567", "ClaveSegura123");
  const signIn = client.calls.find(call => call[0] === "signInWithPassword")[1];
  assert.equal(signIn.phone, "+573001234567");
  assert.equal(signIn.password, "ClaveSegura123");
  assert.equal(adapter.getSession().user.id, "yootushii-user-uuid");
});

test("rejects invalid phone, username, and short password before contacting Supabase", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await assert.rejects(adapter.signInPhone("3001234567", "ClaveSegura123"), /código internacional/);
  await assert.rejects(adapter.signUpPhone({ phone: "+573001234567", password: "123", fullName: "Test", username: "bad handle" }), /identificador/);
  await assert.rejects(adapter.signUpPhone({ phone: "+573001234567", password: "123", fullName: "Test", username: "valid_name" }), /8 caracteres/);
  assert.equal(client.calls.length, 0);
});

test("requests verification before changing the phone and preserves the existing Supabase UUID", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.init();
  const result = await adapter.changePhone("+573009998877");
  const invoke = client.calls.find(call => call[0] === "invoke");
  assert.equal(invoke[1], "change-yootushii-phone");
  assert.equal(invoke[2].body.newPhone, "+573009998877");
  assert.equal(Object.hasOwn(invoke[2].body, "currentPassword"), false);
  assert.equal(result.verificationRequired, true);
  await adapter.verifyPhoneChange("+573009998877", "123456");
  const verification = client.calls.find(call => call[0] === "verifyOtp");
  assert.equal(verification[1].type, "phone_change");
  assert.equal(verification[1].phone, "+573009998877");
  assert.equal(adapter.getSession().user.id, "yootushii-user-uuid");
});
test("phone change backend never confirms an unverified number with admin privileges", () => {
  const edge = fs.readFileSync("supabase/functions/change-yootushii-phone/index.ts", "utf8");
  assert.ok(edge.includes('userClient.auth.updateUser({ phone: newPhone })'));
  assert.ok(edge.includes("verificationRequired: true"));
  assert.ok(!edge.includes("phone_confirm: true"));
  assert.ok(!edge.includes("SUPABASE_SERVICE_ROLE_KEY"));
  assert.ok(source.includes('type: "phone_change"'));
});

test("updates password and signs out", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.updatePassword("NuevaClave123");
  assert.equal(client.calls.find(call => call[0] === "updateUser")[1].password, "NuevaClave123");
  await adapter.signOut();
  assert.equal(adapter.getSession(), null);
  assert.ok(client.calls.some(call => call[0] === "signOut"));
});
