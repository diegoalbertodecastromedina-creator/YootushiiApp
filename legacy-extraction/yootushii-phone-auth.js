/* YootushiiApp · phone-first Supabase Auth adapter.
   Dormant integration module: do not expose in the live UI until an SMS
   provider is configured and the existing-account linking flow is tested.
   Uses the existing Supabase client and preserves Auth UUIDs. */
(function (root) {
  "use strict";

  function createPhoneAuthAdapter(options) {
    const config = options || {};
    const supabase = config.supabase;
    const onSessionChange = typeof config.onSessionChange === "function"
      ? config.onSessionChange : function () {};
    const onError = typeof config.onError === "function"
      ? config.onError : function () {};
    let session = null;
    let subscription = null;
    let initialized = false;

    if (!supabase || !supabase.auth || typeof supabase.auth.signInWithOtp !== "function") {
      throw new Error("Se necesita el cliente Supabase existente para iniciar la autenticación telefónica.");
    }

    function report(error) {
      if (error) onError(error);
      throw error;
    }

    function normalizePhone(value) {
      const phone = String(value || "").trim().replace(/[\s().-]/g, "");
      if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
        throw new Error("Escribe el número con código internacional, por ejemplo +573001234567.");
      }
      return phone;
    }

    function normalizeHandle(value) {
      return String(value || "").trim().replace(/^@+/, "").toLowerCase();
    }

    function validateProfile(details) {
      const data = details || {};
      const fullName = String(data.fullName || "").trim();
      const handle = normalizeHandle(data.handle);
      if (!fullName) throw new Error("Escribe el nombre que aparecerá en tu perfil.");
      if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
        throw new Error("El identificador debe tener entre 3 y 20 caracteres: letras, números o guion bajo.");
      }
      return { fullName, handle };
    }

    async function init() {
      if (initialized) return session;
      const current = await supabase.auth.getSession();
      if (current.error) return report(current.error);
      session = current.data ? current.data.session : null;
      const listener = supabase.auth.onAuthStateChange(function (event, nextSession) {
        session = nextSession || null;
        onSessionChange(session, event);
      });
      subscription = listener && listener.data ? listener.data.subscription : null;
      initialized = true;
      onSessionChange(session, "INITIAL_SESSION");
      return session;
    }

    async function requestSignupCode(details) {
      const phone = normalizePhone(details && details.phone);
      const profile = validateProfile(details);
      const data = details || {};
      const result = await supabase.auth.signInWithOtp({
        phone,
        options: {
          shouldCreateUser: true,
          channel: "sms",
          data: {
            full_name: profile.fullName,
            yootushii_username: profile.handle,
            clan: String(data.clan || ""),
            territory: String(data.territory || "").trim(),
            bio: String(data.bio || "").trim()
          }
        }
      });
      if (result.error) return report(result.error);
      return { phone, username: profile.handle, verificationRequired: true };
    }

    async function requestLoginCode(value) {
      const phone = normalizePhone(value);
      const result = await supabase.auth.signInWithOtp({
        phone,
        options: { shouldCreateUser: false, channel: "sms" }
      });
      if (result.error) return report(result.error);
      return { phone, verificationRequired: true };
    }

    async function verifyCode(value, token) {
      const phone = normalizePhone(value);
      const code = String(token || "").trim();
      if (!/^\d{6,8}$/.test(code)) {
        throw new Error("Escribe el código de verificación recibido por SMS.");
      }
      const result = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : null;
      onSessionChange(session, session ? "SIGNED_IN" : "OTP_VERIFIED");
      return result.data;
    }

    // Existing email-based users keep their UUID and conversations. Linking
    // requires an authenticated session and Supabase's phone-change OTP flow.
    async function requestPhoneLink(value) {
      const phone = normalizePhone(value);
      if (!session || !session.user) {
        throw new Error("Inicia sesión en tu cuenta existente antes de vincular el celular.");
      }
      const result = await supabase.auth.updateUser({ phone });
      if (result.error) return report(result.error);
      return { phone, verificationRequired: true };
    }

    async function verifyPhoneLink(value, token) {
      const phone = normalizePhone(value);
      const code = String(token || "").trim();
      if (!/^\d{6,8}$/.test(code)) {
        throw new Error("Escribe el código de verificación recibido por SMS.");
      }
      const result = await supabase.auth.verifyOtp({
        phone, token: code, type: "phone_change"
      });
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : session;
      onSessionChange(session, "USER_UPDATED");
      return result.data;
    }

    async function signOut() {
      const result = await supabase.auth.signOut();
      if (result.error) return report(result.error);
      session = null;
      onSessionChange(null, "SIGNED_OUT");
      return true;
    }

    function getSession() { return session; }
    function destroy() {
      if (subscription && typeof subscription.unsubscribe === "function") subscription.unsubscribe();
      subscription = null;
      initialized = false;
    }

    async function requestDeletionCode() {
      const phone = session && session.user ? session.user.phone : null;
      if (!phone) throw new Error("Tu cuenta no tiene un celular verificado para confirmar la eliminación.");
      const result = await supabase.auth.signInWithOtp({
        phone,
        options: { shouldCreateUser: false, channel: "sms" }
      });
      if (result.error) return report(result.error);
      return { phone, verificationRequired: true };
    }

    async function verifyDeletionCode(value, token) {
      const phone = normalizePhone(value);
      const code = String(token || "").trim();
      if (!/^\\d{6,8}$/.test(code)) {
        throw new Error("Escribe el código de verificación recibido por SMS.");
      }
      const result = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : null;
      onSessionChange(session, session ? "SIGNED_IN" : "OTP_VERIFIED");
      return result.data;
    }

    async function deleteAccount(confirmation) {
      if (confirmation !== "ELIMINAR") {
        throw new Error("Confirma escribiendo ELIMINAR.");
      }
      if (!session || !session.user) {
        throw new Error("Inicia sesión nuevamente antes de eliminar tu cuenta.");
      }
      const result = await supabase.functions.invoke("delete-yootushii-account", {
        body: { confirmation: "ELIMINAR" }
      });
      if (result.error) return report(result.error);
      await supabase.auth.signOut({ scope: "local" }).catch(function () {});
      session = null;
      onSessionChange(null, "SIGNED_OUT");
      return result.data;
    }

    return Object.freeze({
      init, requestSignupCode, requestLoginCode, verifyCode,
      requestPhoneLink, verifyPhoneLink, requestDeletionCode,
      verifyDeletionCode, deleteAccount, signOut, getSession, destroy
    });
  }

  root.YootushiiPhoneAuth = Object.freeze({ create: createPhoneAuthAdapter });
})(typeof window !== "undefined" ? window : globalThis);
