/* YootushiiApp notification center: in-app history + live updates. */
(() => {
  const client = window.supabaseClient;
  const session = window.currentSession;
  if (!client || !session?.user) return;
  const uid = session.user.id;
  const header = document.querySelector(".yoo-top-actions");
  if (!header || document.getElementById("yootushiiNotificationButton")) return;

  const style = document.createElement("style");
  style.textContent = `
    #yootushiiNotificationButton{position:relative;width:42px;height:42px;display:grid;place-items:center;border:1px solid #F2A90066;border-radius:50%;background:#ffffff0b;color:#FAF3E3;font-size:20px}
    #yootushiiNotificationBadge{position:absolute;right:-3px;top:-4px;min-width:18px;height:18px;padding:0 4px;display:none;place-items:center;border-radius:20px;background:#D94E34;color:#fff;font:800 10px/18px system-ui}
    #yootushiiNotificationPanel{position:fixed;z-index:1200;top:calc(68px + env(safe-area-inset-top));right:10px;width:min(390px,calc(100vw - 20px));max-height:min(72dvh,620px);display:flex;flex-direction:column;overflow:hidden;border:1px solid #F2A90066;border-radius:18px;background:#092238;color:#FAF3E3;box-shadow:0 18px 55px #000c}
    #yootushiiNotificationPanel[hidden]{display:none}
    #yootushiiNotificationPanel header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:14px;border-bottom:1px solid #ffffff20}
    #yootushiiNotificationPanel h2{margin:0;color:#F2A900;font-size:15px}
    #yootushiiNotificationPanel button{border:1px solid #F2A90066;border-radius:10px;padding:7px 10px;background:#ffffff0c;color:#FAF3E3;font:700 11px system-ui}
    #yootushiiNotificationItems{overflow:auto;padding:8px;display:grid;gap:6px}
    .yoo-notification-item{display:grid;grid-template-columns:32px minmax(0,1fr);gap:9px;width:100%;padding:11px!important;text-align:left;border-color:#ffffff15!important;background:#ffffff08!important}
    .yoo-notification-item.unread{background:#D94E341c!important;border-color:#D94E3466!important}
    .yoo-notification-item .ico{font-size:21px;align-self:center}
    .yoo-notification-item strong{display:block;font-size:12px;color:#fff}
    .yoo-notification-item small{display:block;margin-top:4px;color:#b7c9d5;font-size:11px;line-height:1.4}
    .yoo-notification-item time{display:block;margin-top:5px;color:#829aaa;font-size:9px}
    #yootushiiNotificationControls{display:flex;gap:7px;padding:10px;border-top:1px solid #ffffff20}
    #yootushiiNotificationControls button{flex:1}
    #yootushiiNotificationStatus{padding:0 12px 10px;color:#9eb4c2;font-size:10px}
    #yootushiiNotificationToast{position:fixed;z-index:1300;top:calc(76px + env(safe-area-inset-top));left:12px;right:12px;margin:auto;max-width:440px;padding:13px 15px;border:1px solid #F2A900;border-radius:14px;background:#0F4C81;color:#fff;box-shadow:0 12px 36px #0009;font:13px system-ui}
  `;
  document.head.appendChild(style);

  const button = document.createElement("button");
  button.id = "yootushiiNotificationButton";
  button.type = "button";
  button.setAttribute("aria-label","Notificaciones");
  button.title = "Notificaciones";
  button.innerHTML = '<span aria-hidden="true">♧</span><span id="yootushiiNotificationBadge">0</span>';
  const anchor = document.getElementById("yooTextileTopButton") || document.getElementById("chatTopCameraButton");
  header.insertBefore(button, anchor || null);

  const panel = document.createElement("section");
  panel.id = "yootushiiNotificationPanel";
  panel.hidden = true;
  panel.setAttribute("aria-label","Centro de notificaciones");
  panel.innerHTML = `
    <header><h2>Notificaciones</h2><button type="button" id="yooNotifClose">Cerrar</button></header>
    <div id="yootushiiNotificationItems" aria-live="polite"><p style="padding:10px;color:#b7c9d5;font-size:12px">Cargando avisos…</p></div>
    <div id="yootushiiNotificationControls"><button type="button" id="yooNotifEnable">Activar avisos</button><button type="button" id="yooNotifReadAll">Marcar todo leído</button></div>
    <div id="yootushiiNotificationStatus" role="status">Los avisos en tiempo real funcionan mientras YootushiiApp está abierto. Para recibirlos con la app cerrada, activa las notificaciones push.</div>`;
  document.body.appendChild(panel);

  const badge = button.querySelector("#yootushiiNotificationBadge");
  const items = panel.querySelector("#yootushiiNotificationItems");
  const status = panel.querySelector("#yootushiiNotificationStatus");
  let channel = null;
  let rows = [];
  const iconFor = type => ({message:"💬",contact_request:"👤",incoming_call:"📞",group_invitation:"👥"}[type] || "🔔");
  const formatDate = value => {
    try { return new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit",day:"2-digit",month:"short"}).format(new Date(value)); }
    catch (_) { return ""; }
  };
  function updateBadge() {
    const count = rows.filter(row => !row.read_at).length;
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.style.display = count ? "grid" : "none";
    button.setAttribute("aria-label", count ? "Notificaciones, " + count + " sin leer" : "Notificaciones");
  }
  function render() {
    updateBadge();
    items.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.textContent = "Todavía no tienes notificaciones.";
      empty.style.cssText = "padding:12px;color:#b7c9d5;font-size:12px";
      items.appendChild(empty);
      return;
    }
    rows.forEach(row => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "yoo-notification-item" + (row.read_at ? "" : " unread");
      const icon = document.createElement("span"); icon.className = "ico"; icon.textContent = iconFor(row.event_type);
      const copy = document.createElement("span");
      const title = document.createElement("strong"); title.textContent = row.title || "YootushiiApp";
      const body = document.createElement("small"); body.textContent = row.body || "";
      const time = document.createElement("time"); time.textContent = formatDate(row.created_at);
      copy.append(title,body,time); item.append(icon,copy);
      item.addEventListener("click", async () => {
        if (!row.read_at) {
          const result = await client.from("yootushii_notifications").update({read_at:new Date().toISOString()}).eq("id",row.id).eq("user_id",uid);
          if (!result.error) row.read_at = new Date().toISOString();
        }
        panel.hidden = true; render();
        const target = row.target_url || "./chat.html";
        window.location.href = target;
      });
      items.appendChild(item);
    });
  }
  async function load() {
    const result = await client.from("yootushii_notifications")
      .select("id,event_type,title,body,target_url,related_id,created_at,read_at")
      .eq("user_id",uid).order("created_at",{ascending:false}).limit(50);
    if (result.error) { status.textContent = "No se pudieron cargar las notificaciones: " + result.error.message; return; }
    rows = result.data || []; render();
  }
  function announce(row) {
    if (document.hidden && "serviceWorker" in navigator) {
      navigator.serviceWorker.ready.then(reg => reg.showNotification(row.title || "YootushiiApp", {
        body:row.body || "Tienes una notificación nueva.",
        icon:new URL("./logo.svg",window.location.href).href,
        badge:new URL("./logo.svg",window.location.href).href,
        tag:"yootushii-event-"+row.id,
        data:{url:row.target_url || "./chat.html"}
      })).catch(error=>console.warn("No se pudo mostrar la notificación:",error));
    } else {
      const old = document.getElementById("yootushiiNotificationToast"); old?.remove();
      const toast = document.createElement("div"); toast.id = "yootushiiNotificationToast";
      toast.textContent = (row.title || "YootushiiApp") + " · " + (row.body || "Tienes un aviso nuevo.");
      document.body.appendChild(toast);
      window.setTimeout(()=>toast.remove(),5200);
    }
  }
  button.addEventListener("click", async () => { panel.hidden = !panel.hidden; if (!panel.hidden) await load(); });
  panel.querySelector("#yooNotifClose").addEventListener("click",()=>panel.hidden=true);
  panel.querySelector("#yooNotifEnable").addEventListener("click",()=>{
    const old = document.getElementById("chatEnableNotifications");
    if (old) old.click();
    else if ("Notification" in window) Notification.requestPermission().then(permission=>status.textContent=permission==="granted"?"Permiso concedido. Falta registrar este dispositivo en el servicio push.":"No se concedió el permiso.");
    else status.textContent="Este navegador no admite notificaciones.";
  });
  panel.querySelector("#yooNotifReadAll").addEventListener("click",async()=>{
    const unread = rows.filter(row=>!row.read_at).map(row=>row.id);
    if (!unread.length) return;
    const result = await client.from("yootushii_notifications").update({read_at:new Date().toISOString()}).in("id",unread).eq("user_id",uid);
    if (result.error) { status.textContent="No se pudieron marcar como leídas: "+result.error.message; return; }
    rows.forEach(row=>{if(unread.includes(row.id))row.read_at=new Date().toISOString();}); render();
  });
  document.addEventListener("click",event=>{if(!panel.hidden && !panel.contains(event.target) && !button.contains(event.target))panel.hidden=true;});
  load().catch(error=>{status.textContent="No se pudieron cargar las notificaciones: "+error.message;});
  channel = client.channel("yootushii-notifications-"+uid)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"yootushii_notifications",filter:"user_id=eq."+uid},payload=>{
      const row=payload.new;
      if (!row || row.user_id!==uid) return;
      rows=[row,...rows.filter(item=>item.id!==row.id)].slice(0,50);
      render(); announce(row);
    }).subscribe(state=>{
      if(state==="SUBSCRIBED") status.textContent="Centro conectado. Los avisos nuevos aparecerán aquí en tiempo real.";
    });
  window.addEventListener("beforeunload",()=>{if(channel)client.removeChannel(channel);});
})();
