import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
const config = window.YootushiiSupabaseConfig;
const gate = document.getElementById("authGate");
const errorPanel = document.getElementById("chatError");
const errorText = document.getElementById("chatErrorText");
const chatSection = document.getElementById("chatSection");
const sessionLabel = document.getElementById("sessionLabel");
const exitButton = document.getElementById("exitChat");
function showError(error) {
  errorText.textContent = error?.message || "Error desconocido al conectar con el servicio.";
  errorPanel.hidden = false;
  chatSection.hidden = true;
}
function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error("No se pudo cargar el módulo de mensajería."));
    document.body.appendChild(script);
  });
}
async function start() {
  if (!config?.url || !config?.publishableKey) throw new Error("Falta la configuración pública de Supabase.");
  const supabase = createClient(config.url, config.publishableKey, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session?.user) {
    gate.hidden = false;
    chatSection.hidden = true;
    sessionLabel.textContent = "Sesión no iniciada";
    return;
  }
  window.supabaseClient = supabase;
  window.currentSession = data.session;
  window.openAuth = () => { window.location.href = "auth.html"; };
  sessionLabel.textContent = "Sesión autenticada";
  await loadClassicScript("legacy-extraction/chat-runtime.js");
  supabase.auth.onAuthStateChange((event, session) => {
    window.currentSession = session || null;
    if (event === "SIGNED_OUT" || !session) {
      chatSection.hidden = true;
      gate.hidden = false;
      sessionLabel.textContent = "Sesión cerrada";
    }
  });
}
exitButton.addEventListener("click", async () => {
  if (window.supabaseClient) {
    const { error } = await window.supabaseClient.auth.signOut();
    if (error) showError(error);
  } else window.location.href = "./";
});
start().catch(showError);
