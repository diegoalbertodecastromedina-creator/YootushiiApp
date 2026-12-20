import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const config = window.YootushiiSupabaseConfig;
const $ = id => document.getElementById(id);
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[char]));
const timeAgo = value => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "Ahora";
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  return "Hace 1 día";
};
const BUCKET = "yootushii-status-media";
const MAX_VIDEO_SECONDS = 180;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
let supabase;
let user;
let invisible = false;
let activeFeed = "contacts";
let statuses = [];
let profileMap = new Map();
let viewCounts = new Map();
let realtimeChannel = null;

function setStatus(id, message, isError = false) {
  const node = $(id);
  if (!node) return;
  node.textContent = message || "";
  node.style.color = isError ? "#ff9b91" : "#F2A900";
}
function setBusy(button, busy, label) {
  if (!button) return;
  button.disabled = busy;
  if (label) button.textContent = label;
}

async function loadPreferences() {
  const { data, error } = await supabase.from("yootushii_status_preferences")
    .select("invisible_mode").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  invisible = !!data?.invisible_mode;
  $("invisibleMode").checked = invisible;
  setStatus("privacyStatus", invisible
    ? "Modo invisible activado. No se registrarán tus visualizaciones."
    : "Modo visible. Podrás consultar quién vio tus estados.");
}

async function loadStories() {
  const feed = $("storiesFeed");
  feed.innerHTML = '<div class="empty">Cargando novedades…</div>';
  let query = supabase.from("yootushii_statuses")
    .select("id,author_id,body,media_type,media_path,audience,duration_seconds,created_at,expires_at")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false }).limit(100);
  if (activeFeed === "contacts") query = query.eq("audience", "contacts");
  if (activeFeed === "community") query = query.eq("audience", "community");
  if (activeFeed === "mine") query = query.eq("author_id", user.id);
  const { data, error } = await query;
  if (error) {
    feed.innerHTML = '<div class="empty">No se pudieron cargar las novedades. Comprueba tu conexión e inténtalo de nuevo.</div>';
    console.error("Yootushii stories load:", error);
    return;
  }
  statuses = data || [];
  const authorIds = [...new Set(statuses.map(item => item.author_id))];
  profileMap = new Map();
  if (authorIds.length) {
    const { data: profiles } = await supabase.from("profiles")
      .select("user_id,display_name,avatar_url").in("user_id", authorIds);
    (profiles || []).forEach(profile => profileMap.set(profile.user_id, profile));
  }
  viewCounts = new Map();
  const ownIds = statuses.filter(item => item.author_id === user.id).map(item => item.id);
  if (ownIds.length && !invisible) {
    const { data: views } = await supabase.from("yootushii_status_views")
      .select("status_id,viewer_id").in("status_id", ownIds);
    (views || []).forEach(view => viewCounts.set(view.status_id, (viewCounts.get(view.status_id) || 0) + 1));
  }
  renderStories();
}

function renderStories() {
  const feed = $("storiesFeed");
  feed.innerHTML = "";
  if (!statuses.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = activeFeed === "mine"
      ? "Todavía no has publicado estados."
      : "No hay estados disponibles en esta sección. ¡Puedes publicar el primero!";
    feed.appendChild(empty);
    return;
  }
  statuses.forEach(status => {
    const profile = profileMap.get(status.author_id);
    const name = profile?.display_name || "Usuario Yootushii";
    const article = document.createElement("article");
    article.className = "story";
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = name.trim().slice(0, 1).toUpperCase() || "Y";
    const main = document.createElement("div");
    main.className = "story-main";
    const audience = status.audience === "community" ? "Toda la comunidad" : "Mis contactos";
    const count = viewCounts.get(status.id) || 0;
    main.innerHTML = `
      <div class="story-head"><strong>${escapeHtml(name)}</strong><span class="meta">${escapeHtml(timeAgo(status.created_at))}</span></div>
      <div class="meta">${audience} · Desaparece en 24 h</div>
      ${status.body ? `<p class="story-body">${escapeHtml(status.body)}</p>` : ""}
      <div class="story-media-slot"></div>
      <div class="story-actions">
        <button type="button" data-open="${status.id}">Ver estado</button>
        ${status.author_id === user.id
          ? `<button type="button" data-views="${status.id}">${invisible ? "Visualizaciones ocultas" : count + " visualizaciones"}</button><button type="button" data-delete="${status.id}">Eliminar</button>`
          : `<button type="button" data-react="${status.id}">❤️ Reaccionar</button><button type="button" data-reply="${status.id}">Responder en privado</button>`}
      </div>`;
    article.append(avatar, main);
    const slot = main.querySelector(".story-media-slot");
    if (status.media_path) {
      supabase.storage.from(BUCKET).createSignedUrl(status.media_path, 300).then(({ data, error }) => {
        if (error || !data?.signedUrl) return;
        const media = document.createElement(status.media_type === "video" ? "video" : "img");
        media.className = "story-media";
        media.src = data.signedUrl;
        if (status.media_type === "video") {
          media.controls = true;
          media.playsInline = true;
          media.preload = "metadata";
        } else {
          media.alt = "Imagen de estado";
          media.loading = "lazy";
        }
        slot.appendChild(media);
      });
    }
    feed.appendChild(article);
  });
  feed.querySelectorAll("[data-open]").forEach(button => button.addEventListener("click", () => openStory(button.dataset.open)));
  feed.querySelectorAll("[data-react]").forEach(button => button.addEventListener("click", () => reactToStory(button.dataset.react)));
  feed.querySelectorAll("[data-reply]").forEach(button => button.addEventListener("click", () => replyPrivately(button.dataset.reply)));
  feed.querySelectorAll("[data-delete]").forEach(button => button.addEventListener("click", () => deleteStory(button.dataset.delete)));
  feed.querySelectorAll("[data-views]").forEach(button => button.addEventListener("click", () => showViews(button.dataset.views)));
}

async function validateVideo(file) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const duration = await new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => resolve(video.duration);
      video.onerror = () => reject(new Error("No se pudo leer la duración del video."));
      video.src = objectUrl;
    });
    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_VIDEO_SECONDS) {
      throw new Error("El video debe durar 3 minutos o menos.");
    }
    return Math.ceil(duration);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function publishStory() {
  const button = $("publishStatus");
  const body = $("statusText").value.trim();
  const file = $("statusMedia").files?.[0] || null;
  const audience = $("statusAudience").value;
  if (!body && !file) return setStatus("publishStatusMessage", "Escribe algo o selecciona una foto o video.", true);
  if (body.length > 1000) return setStatus("publishStatusMessage", "El texto no puede superar 1000 caracteres.", true);
  if (file && file.size > MAX_FILE_BYTES) return setStatus("publishStatusMessage", "El archivo supera el límite de 50 MB.", true);
  let mediaType = "text";
  let durationSeconds = null;
  if (file) {
    if (file.type.startsWith("image/")) mediaType = "image";
    else if (file.type.startsWith("video/")) {
      mediaType = "video";
      try { durationSeconds = await validateVideo(file); }
      catch (error) { return setStatus("publishStatusMessage", error.message, true); }
    } else return setStatus("publishStatusMessage", "Formato no compatible. Usa una imagen o video.", true);
  }
  setBusy(button, true, "Publicando…");
  setStatus("publishStatusMessage", "");
  const id = crypto.randomUUID();
  const mediaPath = file ? `${user.id}/${id}/${crypto.randomUUID()}` : null;
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 24 * 60 * 60 * 1000);
  const row = {
    id, author_id: user.id, body: body || null, media_type: mediaType,
    media_path: mediaPath, audience, duration_seconds: durationSeconds,
    created_at: createdAt.toISOString(), expires_at: expiresAt.toISOString()
  };
  try {
    const { error: insertError } = await supabase.from("yootushii_statuses").insert(row);
    if (insertError) throw insertError;
    if (file) {
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(mediaPath, file, {
        contentType: file.type, upsert: false, cacheControl: "300"
      });
      if (uploadError) {
        await supabase.from("yootushii_statuses").delete().eq("id", id);
        throw uploadError;
      }
    }
    $("statusText").value = "";
    $("statusMedia").value = "";
    $("mediaInfo").textContent = "Fotos y videos de hasta 3 minutos. Tamaño máximo: 50 MB.";
    setStatus("publishStatusMessage", "Tu estado se publicó y estará disponible durante 24 horas.");
    activeFeed = "mine";
    setActiveTab();
    await loadStories();
  } catch (error) {
    console.error("Yootushii publish status:", error);
    setStatus("publishStatusMessage", error.message || "No se pudo publicar el estado.", true);
  } finally {
    setBusy(button, false, "Publicar estado");
  }
}

async function openStory(id) {
  const story = statuses.find(item => item.id === id);
  if (!story) return;
  const profile = profileMap.get(story.author_id);
  $("viewerAuthor").textContent = profile?.display_name || "Usuario Yootushii";
  $("viewerMeta").textContent = `${timeAgo(story.created_at)} · ${story.audience === "community" ? "Toda la comunidad" : "Mis contactos"}`;
  const content = $("viewerContent");
  content.innerHTML = story.body ? `<p class="story-body">${escapeHtml(story.body)}</p>` : "";
  if (story.media_path) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(story.media_path, 300);
    if (!error && data?.signedUrl) {
      const media = document.createElement(story.media_type === "video" ? "video" : "img");
      media.className = "viewer-media";
      media.src = data.signedUrl;
      if (story.media_type === "video") { media.controls = true; media.playsInline = true; media.autoplay = true; }
      else media.alt = "Imagen del estado";
      content.appendChild(media);
    }
  }
  const actions = $("viewerActions");
  actions.innerHTML = "";
  if (story.author_id !== user.id) {
    const react = document.createElement("button");
    react.textContent = "❤️ Reaccionar";
    react.addEventListener("click", () => reactToStory(story.id));
    const reply = document.createElement("button");
    reply.textContent = "Responder en privado";
    reply.addEventListener("click", () => replyPrivately(story.id));
    actions.append(react, reply);
    if (!invisible) {
      const { error } = await supabase.from("yootushii_status_views")
        .upsert({ status_id: story.id, viewer_id: user.id }, { onConflict: "status_id,viewer_id", ignoreDuplicates: true });
      if (error) console.warn("No se pudo registrar visualización:", error.message);
    }
  } else if (!invisible) {
    const count = viewCounts.get(story.id) || 0;
    const views = document.createElement("span");
    views.className = "meta";
    views.textContent = `${count} visualizaciones`;
    actions.appendChild(views);
  }
  $("storyViewer").classList.add("open");
  $("storyViewer").setAttribute("aria-hidden", "false");
}

async function reactToStory(id) {
  const reaction = window.prompt("Elige una reacción (por ejemplo ❤️, 👍, 🔥):", "❤️");
  if (!reaction) return;
  const { error } = await supabase.from("yootushii_status_reactions").upsert(
    { status_id: id, user_id: user.id, reaction: reaction.trim() },
    { onConflict: "status_id,user_id" }
  );
  if (error) alert(error.message);
  else alert("Reacción enviada.");
}

async function replyPrivately(id) {
  const story = statuses.find(item => item.id === id);
  if (!story) return;
  const message = window.prompt("Escribe tu respuesta privada:");
  if (!message?.trim()) return;
  const { data: conversationId, error: chatError } = await supabase.rpc("vanluc_start_direct_chat", {
    p_target_user_id: story.author_id
  });
  if (chatError) {
    alert("Para responder en privado, primero deben ser contactos aceptados en Yootushii.");
    return;
  }
  const { error } = await supabase.from("vanluc_messages").insert({
    conversation_id: conversationId, sender_id: user.id, body: message.trim()
  });
  if (error) alert(error.message);
  else {
    $("storyViewer").classList.remove("open");
    alert("Respuesta privada enviada.");
  }
}

async function deleteStory(id) {
  const story = statuses.find(item => item.id === id);
  if (!story || !window.confirm("¿Eliminar este estado?")) return;
  if (story.media_path) {
    const { error: removeError } = await supabase.storage.from(BUCKET).remove([story.media_path]);
    if (removeError) console.warn("No se pudo retirar el archivo:", removeError.message);
  }
  const { error } = await supabase.from("yootushii_statuses").delete().eq("id", id);
  if (error) alert(error.message);
  else await loadStories();
}

async function showViews(id) {
  if (invisible) return alert("Con el modo invisible activado no puedes consultar las visualizaciones de tus estados.");
  const { data, error } = await supabase.from("yootushii_status_views")
    .select("viewer_id,viewed_at").eq("status_id", id).order("viewed_at", { ascending: false });
  if (error) return alert(error.message);
  const ids = [...new Set((data || []).map(row => row.viewer_id))];
  if (!ids.length) return alert("Todavía nadie ha visto este estado.");
  const { data: profiles } = await supabase.from("profiles").select("user_id,display_name").in("user_id", ids);
  const names = new Map((profiles || []).map(profile => [profile.user_id, profile.display_name || "Usuario Yootushii"]));
  alert("Vieron tu estado:\n" + ids.map(id => names.get(id) || "Usuario Yootushii").join("\n"));
}

function setActiveTab() {
  const ids = { contacts: "contactsFeedTab", community: "communityFeedTab", mine: "myFeedTab" };
  Object.entries(ids).forEach(([key, id]) => {
    const button = $(id);
    button.classList.toggle("active", key === activeFeed);
    button.setAttribute("aria-selected", String(key === activeFeed));
  });
}
async function setInvisibleMode(value) {
  const { error } = await supabase.from("yootushii_status_preferences").upsert({
    user_id: user.id, invisible_mode: value, updated_at: new Date().toISOString()
  }, { onConflict: "user_id" });
  if (error) {
    $("invisibleMode").checked = !value;
    setStatus("privacyStatus", error.message, true);
    return;
  }
  invisible = value;
  setStatus("privacyStatus", invisible
    ? "Modo invisible activado. Tus visualizaciones no se compartirán y no podrás ver quién vio tus estados."
    : "Modo visible activado. Podrás ver las visualizaciones de tus estados.");
  await loadStories();
}

async function start() {
  if (!config?.url || !config?.publishableKey) throw new Error("No se encontró la configuración segura de Supabase.");
  supabase = createClient(config.url, config.publishableKey, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session?.user) {
    window.location.replace("./auth.html");
    return;
  }
  user = data.session.user;
  await loadPreferences();
  $("invisibleMode").addEventListener("change", event => setInvisibleMode(event.target.checked));
  $("publishStatus").addEventListener("click", publishStory);
  $("chooseMedia").addEventListener("click", () => $("statusMedia").click());
  $("statusMedia").addEventListener("change", event => {
    const file = event.target.files?.[0];
    $("mediaInfo").textContent = file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB` : "Fotos y videos de hasta 3 minutos. Tamaño máximo: 50 MB.";
  });
  $("contactsFeedTab").addEventListener("click", () => { activeFeed = "contacts"; setActiveTab(); loadStories(); });
  $("communityFeedTab").addEventListener("click", () => { activeFeed = "community"; setActiveTab(); loadStories(); });
  $("myFeedTab").addEventListener("click", () => { activeFeed = "mine"; setActiveTab(); loadStories(); });
  $("viewerClose").addEventListener("click", () => $("storyViewer").classList.remove("open"));
  $("storyViewer").addEventListener("click", event => { if (event.target === $("storyViewer")) $("storyViewer").classList.remove("open"); });
  await loadStories();
  realtimeChannel = supabase.channel("yootushii-status-feed")
    .on("postgres_changes", { event: "*", schema: "public", table: "yootushii_statuses" }, () => loadStories())
    .on("postgres_changes", { event: "*", schema: "public", table: "yootushii_status_reactions" }, () => loadStories())
    .subscribe();
  window.addEventListener("pagehide", () => {
    if (realtimeChannel) supabase.removeChannel(realtimeChannel);
  }, { once: true });
}

start().catch(error => {
  console.error("Yootushii Novedades initialization:", error);
  $("storiesFeed").innerHTML = '<div class="empty">No se pudo iniciar Novedades. Vuelve a iniciar sesión o inténtalo más tarde.</div>';
  setStatus("publishStatusMessage", error.message || "Error de conexión.", true);
});
