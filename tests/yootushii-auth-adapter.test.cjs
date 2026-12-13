const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("legacy-extraction/yootushii-auth-adapter.js", "utf8");

function makeClient() {
  const calls = [];
  let authListener = null;
  const session = { user: { id: "same-existing-user-uuid" }, access_token: "test-token" };
  const client = {
    calls,
    auth: {
      async getSession() { calls.push(["getSession"]); return { data: { session }, error: null }; },
      onAuthStateChange(callback) {
        authListener = callback;
        return { data: { subscription: { unsubscribe() { calls.push(["unsubscribe"]); } } } };
      },
      async signInWithPassword(args) { calls.push(["signInWithPassword", args]); return { data: { session }, error: null }; },
      async signUp(args) { calls.push(["signUp", args]); return { data: { user: session.user, session: null }, error: null }; },
      async signOut() { calls.push(["signOut"]); if (authListener) authListener("SIGNED_OUT", null); return { error: null }; },
      async resetPasswordForEmail(email, options) { calls.push(["resetPasswordForEmail", email, options]); return { error: null }; },
      async updateUser(args) { calls.push(["updateUser", args]); return { data: { user: session.user }, error: null }; }
    },
    async rpc(name, args) { calls.push(["rpc", name, args]); return { data: true, error: null }; }
  };
  return client;
}

function createAdapter(client, extra = {}) {
  const sandbox = { window: {}, console };
  vm.runInNewContext(source, sandbox, { filename: "yootushii-auth-adapter.js" });
  return sandbox.window.YootushiiAuthAdapter.create({ supabase: client, ...extra });
}

test("initializes against the injected existing client and preserves its session UUID", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  const session = await adapter.init();
  assert.equal(session.user.id, "same-existing-user-uuid");
  assert.equal(adapter.getSession().user.id, "same-existing-user-uuid");
  assert.equal(adapter.getSupabaseClient(), client);
  adapter.destroy();
  assert.ok(client.calls.some(call => call[0] === "unsubscribe"));
});

test("signup checks the handle and sends the exact metadata keys expected by the live profile trigger", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.signUp({
    email: " PERSON@example.com ",
    password: "secret123",
    fullName: "Persona de Prueba",
    handle: "@Mi_Usuario"
  });
  const rpc = client.calls.find(call => call[0] === "rpc");
  assert.equal(rpc[0], "rpc");
  assert.equal(rpc[1], "vanluc_handle_available");
  assert.equal(rpc[2].p_handle, "mi_usuario");
  const signup = client.calls.find(call => call[0] === "signUp")[1];
  assert.equal(signup.email, "person@example.com");
  assert.equal(signup.options.data.full_name, "Persona de Prueba");
  assert.equal(signup.options.data.vanluc_handle, "mi_usuario");
});

test("rejects invalid handles before calling Supabase", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await assert.rejects(
    adapter.signUp({ email: "a@b.com", password: "secret123", fullName: "Test", handle: "bad handle" }),
    /identificador/
  );
  assert.equal(client.calls.length, 0);
});

test("supports sign-in, password recovery, password update, and sign-out", async () => {
  const client = makeClient();
  const adapter = createAdapter(client);
  await adapter.signIn(" PERSON@example.com ", "secret123");
  await adapter.requestPasswordReset("person@example.com", "https://example.test/reset");
  await adapter.updatePassword("newsecret123");
  await adapter.signOut();
  assert.ok(client.calls.some(call => call[0] === "signInWithPassword" && call[1].email === "person@example.com"));
  assert.ok(client.calls.some(call => call[0] === "resetPasswordForEmail" && call[2].redirectTo === "https://example.test/reset"));
  assert.ok(client.calls.some(call => call[0] === "updateUser"));
  assert.ok(client.calls.some(call => call[0] === "signOut"));
  assert.equal(adapter.getSession(), null);
});
