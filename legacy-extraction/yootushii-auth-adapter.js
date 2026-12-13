/* YootushiiApp · Auth adapter for the existing VANLUC Supabase Auth project.
   This file is intentionally not loaded by the public prototype yet.
   The host app must inject the already-created Supabase client. Never put a
   service_role/secret key in this browser-side module. */
(function (root) {
  "use strict";

  function createYootushiiAuthAdapter(options) {
    const config = options || {};
    const supabase = config.supabase;
    const onSessionChange = typeof config.onSessionChange === "function"
      ? config.onSessionChange : function () {};
    const onError = typeof config.onError === "function"
      ? config.onError : function () {};
    let subscription = null;
    let session = null;
    let initialized = false;

    if (!supabase || !supabase.auth || typeof supabase.auth.getSession !== "function") {
      throw new Error("Se necesita el cliente Supabase existente para iniciar el adaptador.");
    }

    function normalizeHandle(value) {
      return String(value || "").trim().replace(/^@+/, "").toLowerCase();
    }

    function validateHandle(value) {
      const handle = normalizeHandle(value);
      if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
        throw new Error("El identificador debe tener entre 3 y 20 caracteres: letras, números o guion bajo.");
      }
      return handle;
    }

    function report(error) {
      if (error) onError(error);
      throw error;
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
      subscription = authSubscription && authSubscription.data
        ? authSubscription.data.subscription : null;
      initialized = true;
      onSessionChange(session, "INITIAL_SESSION");
      return session;
    }

    async function signIn(email, password) {
      const cleanEmail = String(email || "").trim().toLowerCase();
      if (!cleanEmail || !String(password || "")) {
        throw new Error("Escribe tu correo y contraseña.");
      }
      const result = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: String(password)
      });
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : null;
      onSessionChange(session, "SIGNED_IN");
      return result.data;
    }

    async function signUp(details) {
      const data = details || {};
      const email = String(data.email || "").trim().toLowerCase();
      const password = String(data.password || "");
      const fullName = String(data.fullName || "").trim();
      const handle = validateHandle(data.handle);

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error("Escribe un correo electrónico válido.");
      }
      if (password.length < 6) {
        throw new Error("La contraseña debe tener al menos 6 caracteres.");
      }
      if (!fullName) {
        throw new Error("Escribe el nombre que aparecerá en tu perfil.");
      }

      // The live Auth trigger reads these exact metadata keys to create
      // public.profiles and public.vanluc_handles with the same Auth UUID.
      const availability = await supabase.rpc("vanluc_handle_available", {
        p_handle: handle
      });
      if (availability.error) return report(availability.error);
      if (availability.data !== true) {
        throw new Error("Ese identificador no está disponible. Prueba con otro.");
      }

      const authOptions = {
        data: {
          full_name: fullName,
          vanluc_handle: handle
        }
      };
      if (data.emailRedirectTo) authOptions.emailRedirectTo = data.emailRedirectTo;

      const result = await supabase.auth.signUp({
        email: email,
        password: password,
        options: authOptions
      });
      if (result.error) return report(result.error);
      session = result.data ? result.data.session : null;
      onSessionChange(session, session ? "SIGNED_IN" : "SIGNUP_CONFIRMATION_REQUIRED");
      return result.data;
    }

    async function signOut() {
      const result = await supabase.auth.signOut();
      if (result.error) return report(result.error);
      session = null;
      onSessionChange(null, "SIGNED_OUT");
      return true;
    }

    async function requestPasswordReset(email, redirectTo) {
      const cleanEmail = String(email || "").trim().toLowerCase();
      if (!cleanEmail) throw new Error("Escribe el correo de tu cuenta.");
      const options = {};
      if (redirectTo) options.redirectTo = redirectTo;
      const result = await supabase.auth.resetPasswordForEmail(cleanEmail, options);
      if (result.error) return report(result.error);
      return true;
    }

    async function updatePassword(newPassword) {
      const password = String(newPassword || "");
      if (password.length < 6) {
        throw new Error("La contraseña debe tener al menos 6 caracteres.");
      }
      const result = await supabase.auth.updateUser({ password: password });
      if (result.error) return report(result.error);
      return result.data;
    }

    function getSession() {
      return session;
    }

    function getSupabaseClient() {
      return supabase;
    }

    function destroy() {
      if (subscription && typeof subscription.unsubscribe === "function") {
        subscription.unsubscribe();
      }
      subscription = null;
      initialized = false;
    }

    return Object.freeze({
      init: init,
      signIn: signIn,
      signUp: signUp,
      signOut: signOut,
      requestPasswordReset: requestPasswordReset,
      updatePassword: updatePassword,
      getSession: getSession,
      getSupabaseClient: getSupabaseClient,
      destroy: destroy
    });
  }

  root.YootushiiAuthAdapter = Object.freeze({
    create: createYootushiiAuthAdapter
  });
})(typeof window !== "undefined" ? window : globalThis);
