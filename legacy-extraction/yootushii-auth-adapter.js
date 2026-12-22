/* YootushiiApp · phone + password authentication with SMS verification. */
(function (root) {
  "use strict";

  function createYootushiiAuthAdapter(options) {
    const config = options || {};
    const supabase = config.supabase;
    const onSessionChange = typeof config.onSessionChange === "function" ? config.onSessionChange : function () {};
    const onError = typeof config.onError === "function" ? config.onError : function () {};
    let subscription = null;
    let session = null;
    let initialized = false;

    if (!supabase || !supabase.auth || typeof supabase.auth.signInWithPassword !== "function") {
      throw new Error("Se necesita el cliente Supabase de YootushiiApp para iniciar sesión.");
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

    function normalizeUsername(value) {
      return String(value || "").trim().replace(/^@+/, "").toLowerCase();
    }

    function validateProfile(details) {
      const data = details || {};
      const fullName = String(data.fullName || "").trim();
      const username = normalizeUsername(data.username);
      const password = String(data.password || "");
      if (!fullName || fullName.length > 80) throw new Error("Escribe tu nombre (máximo 80 caracteres).");
      if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error("Tu identificador debe tener de 3 a 20 caracteres: letras, números o guion bajo.");
      if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres.");
      return { fullName, username, password };
    }

    async function init() {
      if (initialized) return session;
      const result = await supabase.auth.getSession();
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : null;
      const authSubscription = supabase.auth.onAuthStateChange(function (event, nextSession) {
        session = nextSession || null;
        onSessionChange(session, event);
      });
      subscription = authSubscription && authSubscription.data ? authSubscription.data.subscription : null;
      initialized = true;
      onSessionChange(session, "INITIAL_SESSION");
      return session;
    }

    async function signInPhone(phoneValue, passwordValue) {
      const phone = normalizePhone(phoneValue);
      const password = String(passwordValue || "");
      if (!password) throw new Error("Escribe tu contraseña.");
      const result = await supabase.auth.signInWithPassword({ phone, password });
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : null;
      onSessionChange(session, "SIGNED_IN");
      return result.data;
    }

    async function signUpPhone(details) {
      const data = details || {};
      const phone = normalizePhone(data.phone);
      const profile = validateProfile(data);
      const referralMatch = String(root.location?.search || "").match(/[?&]ref=([^&]*)/);
      let referral = "";
      try { referral = referralMatch ? decodeURIComponent(referralMatch[1].replace(/\\+/g, " ")) : ""; } catch (_) { referral = ""; }
      const referralId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(referral) ? referral : null;
      const result = await supabase.auth.signUp({
        phone,
        password: profile.password,
        options: {
          data: {
            full_name: profile.fullName,
            yootushii_username: profile.username,
            clan: String(data.clan || "").trim() || null,
            territory: String(data.territory || "").trim() || null,
            yootushii_referred_by: referralId
          }
        }
      });
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : null;
      if (session) onSessionChange(session, "SIGNED_IN");
      return { ...result.data, phone, confirmationRequired: !session };
    }

    async function verifySignupPhone(phoneValue, tokenValue) {
      const phone = normalizePhone(phoneValue);
      const token = String(tokenValue || "").trim();
      if (!/^\\d{6,8}$/.test(token)) throw new Error("Escribe el código de verificación recibido por SMS.");
      const result = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : null;
      if (!session) throw new Error("El código fue aceptado, pero no se recibió una sesión. Intenta iniciar sesión con tu número.");
      onSessionChange(session, "SIGNED_IN");
      return result.data;
    }

    async function resendSignupPhone(phoneValue) {
      const phone = normalizePhone(phoneValue);
      const result = await supabase.auth.resend({ type: "signup", phone });
      if (result.error) return report(result.error);
      return result.data;
    }

    async function changePhone(newPhoneValue) {
      const newPhone = normalizePhone(newPhoneValue);
      if (!session || !session.user) throw new Error("Inicia sesión antes de cambiar tu número.");
      const result = await supabase.auth.updateUser({ phone: newPhone });
      if (result.error) return report(result.error);
      return { phone: newPhone, user: result.data?.user || null, verificationRequired: true };
    }

    async function verifyPhoneChange(phoneValue, tokenValue) {
      const phone = normalizePhone(phoneValue);
      const token = String(tokenValue || "").trim();
      if (!session || !session.user) throw new Error("Inicia sesión antes de verificar tu nuevo número.");
      if (!/^\d{6,8}$/.test(token)) throw new Error("Escribe el código de verificación recibido por SMS.");
      const result = await supabase.auth.verifyOtp({ phone, token, type: "phone_change" });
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

    async function updatePassword(newPassword) {
      const password = String(newPassword || "");
      if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres.");
      const result = await supabase.auth.updateUser({ password });
      if (result.error) return report(result.error);
      return result.data;
    }

    function getSession() { return session; }
    function getSupabaseClient() { return supabase; }
    function destroy() {
      if (subscription && typeof subscription.unsubscribe === "function") subscription.unsubscribe();
      subscription = null;
      initialized = false;
    }

    return Object.freeze({
      init, signInPhone, signUpPhone, verifySignupPhone, resendSignupPhone, changePhone, verifyPhoneChange, signOut,
      updatePassword, getSession, getSupabaseClient, destroy
    });
  }

  root.YootushiiAuthAdapter = Object.freeze({ create: createYootushiiAuthAdapter });
})(typeof window !== "undefined" ? window : globalThis);
