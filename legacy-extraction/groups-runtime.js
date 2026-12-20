(function (global) {
  "use strict";
  let initialized = false;
  let inviteChannel = null;
  let messageChannel = null;
  let activeConversationId = null;
  const $ = id => document.getElementById(id);
  const client = () => global.supabaseClient;
  const userId = () => global.currentSession?.user?.id || null;
  const status = (message, error) => {
    const node = $("groupsCreateStatus");
    if (node) { node.textContent = message || ""; node.style.color = error ? "#ff9b9b" : "#f2c77c"; }
  };
  const safeText = value => typeof value === "string" ? value : "";
  function closeDialog() { const d=$("groupsCreateDialog"); if(d)d.hidden=true; }
  function showDialog() {
    const d=$("groupsCreateDialog"); if(!d)return;
    d.hidden=false; status("");
    $("groupsNameInput")?.focus();
    loadContactsForDialog();
  }
  async function loadContactsForDialog() {
    const target=$("groupsContactChoices"); if(!target)return;
    target.replaceChildren();
    const {data,error}=await client().rpc("vanluc_list_my_contacts");
    if(error){target.textContent="No se pudieron cargar tus contactos: "+error.message;return;}
    if(!data?.length){target.textContent="Todavía no tienes contactos aceptados. Primero agrega contactos desde Chats.";return;}
    data.forEach(person=>{
      const label=document.createElement("label");label.className="yoo-group-contact-choice";
      const input=document.createElement("input");input.type="checkbox";input.name="groupContact";input.value=person.contact_user_id;
      const name=document.createElement("span");name.textContent=person.display_name||person.handle||"Contacto";
      label.append(input,name);target.append(label);
    });
  }
  async function createGroup(event) {
    event.preventDefault();
    const title=$("groupsNameInput")?.value.trim()||"";
    const ids=[...document.querySelectorAll('input[name="groupContact"]:checked')].map(x=>x.value);
    if(!title||!ids.length){status("Escribe un nombre y selecciona al menos un contacto.",true);return;}
    const submit=$("groupsCreateSubmit"); if(submit)submit.disabled=true;
    status("Enviando invitaciones…");
    const {data,error}=await client().rpc("vanluc_create_group_invites",{p_title:title,p_contact_user_ids:ids});
    if(submit)submit.disabled=false;
    if(error){status(error.message,true);return;}
    $("groupsCreateForm")?.reset();closeDialog();
    await refresh();
    announce("Invitaciones enviadas. El grupo aparecerá cuando alguien acepte.");
  }
  function announce(message) {
    const list=$("groupsInvitationsList"); if(!list)return;
    const p=document.createElement("p");p.className="yoo-group-muted";p.textContent=message;
    list.prepend(p);
  }
  async function loadInvitations() {
    const root=$("groupsInvitationsList"); if(!root)return;
    const {data,error}=await client().rpc("vanluc_list_my_group_invites");
    root.replaceChildren();
    if(error){root.textContent="No se pudieron cargar las invitaciones: "+error.message;return;}
    if(!data?.length){const p=document.createElement("p");p.className="yoo-group-muted";p.textContent="No tienes invitaciones grupales pendientes.";root.append(p);return;}
    data.forEach(item=>{
      const card=document.createElement("article");card.className="yoo-group-invite-card";
      const copy=document.createElement("div");copy.className="yoo-group-invite-copy";
      const title=document.createElement("strong");title.textContent=item.title||"Grupo";
      const detail=document.createElement("small");
      const incoming=item.direction==="incoming";
      detail.textContent=incoming
        ? "Invitación de "+(item.sender_name||"un contacto")+" · "+labelStatus(item.status)
        : "Invitaste a "+(item.recipient_name||"un contacto")+" · "+labelStatus(item.status);
      copy.append(title,detail);card.append(copy);
      if(incoming&&item.status==="pending"){
        const actions=document.createElement("div");actions.className="yoo-group-invite-actions";
        const accept=document.createElement("button");accept.type="button";accept.className="accept";accept.textContent="Aceptar";
        const reject=document.createElement("button");reject.type="button";reject.textContent="Rechazar";
        accept.addEventListener("click",()=>respond(item.invitation_id,true,accept,reject));
        reject.addEventListener("click",()=>respond(item.invitation_id,false,accept,reject));
        actions.append(accept,reject);card.append(actions);
      } else if(incoming&&item.status==="accepted"&&item.conversation_id){
        const open=document.createElement("button");open.type="button";open.className="accept";open.textContent="Abrir grupo";
        open.addEventListener("click",()=>openGroup(item.conversation_id,item.title));card.append(open);
      }
      root.append(card);
    });
  }
  function labelStatus(value) {
    return ({pending:"Pendiente",accepted:"Aceptada",rejected:"Rechazada",cancelled:"Cancelada"})[value]||value||"";
  }
  async function respond(id,accept,yes,no) {
    yes.disabled=true;no.disabled=true;
    const {data,error}=await client().rpc("vanluc_respond_group_invite",{p_invitation_id:id,p_accept:accept});
    if(error){yes.disabled=false;no.disabled=false;announce(error.message);return;}
    await refresh();
    if(accept&&data){await openGroup(data);}
    else announce("Invitación rechazada.");
  }
  async function loadGroups() {
    const root=$("groupsList"),empty=$("groupsEmptyState");if(!root)return;
    const {data,error}=await client().rpc("vanluc_list_my_groups");
    root.replaceChildren();
    if(error){const p=document.createElement("p");p.className="yoo-group-muted";p.textContent="No se pudieron cargar los grupos: "+error.message;root.append(p);return;}
    if(!data?.length){if(empty)empty.hidden=false;return;}
    if(empty)empty.hidden=true;
    data.forEach(group=>{
      const button=document.createElement("button");button.type="button";button.className="yoo-group-list-card";
      const mark=document.createElement("span");mark.className="mark";mark.textContent="✺";
      const copy=document.createElement("span");copy.className="yoo-group-list-copy";
      const name=document.createElement("strong");name.textContent=group.title||"Grupo";
      const preview=document.createElement("small");preview.textContent=(group.last_message||"Conversación grupal")+" · "+group.member_count+" miembros";
      copy.append(name,preview);button.append(mark,copy);
      button.addEventListener("click",()=>openGroup(group.conversation_id,group.title));
      root.append(button);
    });
  }
  async function refresh() { await Promise.all([loadGroups(),loadInvitations()]); }
  async function openGroup(id,title) {
    if(!id||!userId())return;
    activeConversationId=id;
    const [membersResult,messagesResult]=await Promise.all([
      client().rpc("vanluc_list_group_members",{p_conversation_id:id}),
      client().from("vanluc_messages").select("id,conversation_id,sender_id,body,created_at").eq("conversation_id",id).order("created_at",{ascending:true}).limit(300)
    ]);
    if(membersResult.error){announce("No se pudieron cargar los participantes: "+membersResult.error.message);return;}
    if(messagesResult.error){announce("No se pudieron cargar los mensajes: "+messagesResult.error.message);return;}
    const senderIds=[...new Set((messagesResult.data||[]).map(x=>x.sender_id))];
    let profiles={};
    if(senderIds.length){
      const p=await client().from("profiles").select("user_id,display_name,avatar_url").in("user_id",senderIds);
      if(!p.error)(p.data||[]).forEach(x=>profiles[x.user_id]=x);
    }
    const elements={list:$("groupsListScreen"),conversation:$("groupsConversationScreen"),title:$("groupConversationTitle"),meta:$("groupConversationMeta"),participants:$("groupsParticipantsList"),messages:$("groupsMessages")};
    global.YootushiiGroupsUI?.openConversation(elements,{id,title},membersResult.data||[],messagesResult.data||[],profiles,userId(),document);
    const compose=$("groupsComposeInput"),send=$("groupsSendButton");
    if(compose)compose.disabled=false;if(send)send.disabled=false;
    const note=document.querySelector(".yoo-group-safety-note");if(note)note.textContent="Solo los miembros aceptados pueden leer y enviar mensajes.";
    if(messageChannel){await client().removeChannel(messageChannel);messageChannel=null;}
    messageChannel=client().channel("yootushii-group-messages-"+id)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"vanluc_messages",filter:"conversation_id=eq."+id},async payload=>{
        if(payload.new?.sender_id===userId())return;
        const current=$("groupsMessages");
        if(current?.querySelector('[data-message-id="'+payload.new.id+'"]'))return;
        const ids=[payload.new.sender_id];
        const p=await client().from("profiles").select("user_id,display_name,avatar_url").in("user_id",ids);
        const map={};(p.data||[]).forEach(x=>map[x.user_id]=x);
        const node=global.YootushiiGroupsUI?.createMessage(payload.new,map[userId()]||map[payload.new.sender_id],userId(),document);
        if(node&&current){current.append(node);current.scrollTop=current.scrollHeight;}
      }).subscribe();
  }
  async function sendMessage(event) {
    event.preventDefault();
    const input=$("groupsComposeInput"),body=input?.value.trim()||"";
    if(!activeConversationId||!body||!userId())return;
    const send=$("groupsSendButton");if(send)send.disabled=true;
    const {data,error}=await client().from("vanluc_messages").insert({conversation_id:activeConversationId,sender_id:userId(),body}).select("id,conversation_id,sender_id,body,created_at").single();
    if(send)send.disabled=false;
    if(error){announce("No se pudo enviar el mensaje: "+error.message);return;}
    input.value="";
    const current=$("groupsMessages");
    const node=global.YootushiiGroupsUI?.createMessage(data,null,userId(),document);
    if(node&&current){current.append(node);current.scrollTop=current.scrollHeight;}
    loadGroups();
  }
  async function backToList() {
    if(messageChannel){await client().removeChannel(messageChannel);messageChannel=null;}
    activeConversationId=null;
    global.YootushiiGroupsUI?.closeConversation({list:$("groupsListScreen"),conversation:$("groupsConversationScreen")});
    const compose=$("groupsComposeInput"),send=$("groupsSendButton");if(compose)compose.disabled=true;if(send)send.disabled=true;
    await loadGroups();
  }
  function init() {
    if(initialized||!client()||!userId())return;initialized=true;
    $("groupsCreateButton")?.addEventListener("click",showDialog);
    $("groupsCreateClose")?.addEventListener("click",closeDialog);
    $("groupsCreateCancel")?.addEventListener("click",closeDialog);
    $("groupsCreateDialog")?.addEventListener("click",e=>{if(e.target===$("groupsCreateDialog"))closeDialog();});
    $("groupsCreateForm")?.addEventListener("submit",createGroup);
    $("groupsBackButton")?.addEventListener("click",backToList);
    $("groupsComposeForm")?.addEventListener("submit",sendMessage);
    $("groupsParticipantsButton")?.addEventListener("click",()=>{
      const panel=$("groupsParticipantsPanel"),button=$("groupsParticipantsButton");
      if(!panel)return;panel.hidden=!panel.hidden;button?.setAttribute("aria-expanded",String(!panel.hidden));
    });
    inviteChannel=client().channel("yootushii-group-invitations-"+userId())
      .on("postgres_changes",{event:"*",schema:"public",table:"vanluc_group_invitations"},()=>refresh())
      .subscribe();
    refresh();
  }
  global.YootushiiGroupsRuntime=Object.freeze({init,refresh,openGroup});
})(typeof window!=="undefined"?window:globalThis);
