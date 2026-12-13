(function (global) {
  "use strict";

  function safeImageUrl(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    try {
      const parsed = new URL(value, global.location && global.location.href);
      return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
    } catch (_) {
      return "";
    }
  }

  function profileFor(profiles, userId) {
    if (profiles instanceof Map) return profiles.get(userId) || null;
    return profiles && Object.prototype.hasOwnProperty.call(profiles, userId) ? profiles[userId] : null;
  }

  function createMessage(message, profile, currentUserId, doc) {
    if (!message || typeof message.sender_id !== "string" || !doc) return null;

    const own = message.sender_id === currentUserId;
    const article = doc.createElement("article");
    article.className = "yoo-group-message" + (own ? " is-own" : "");
    if (message.id) article.dataset.messageId = String(message.id);

    if (!own) {
      const identity = doc.createElement("div");
      identity.className = "yoo-group-message-identity";
      const avatarUrl = safeImageUrl(profile && profile.avatar_url);
      if (avatarUrl) {
        const avatar = doc.createElement("img");
        avatar.className = "yoo-group-message-avatar";
        avatar.src = avatarUrl;
        avatar.alt = "";
        avatar.loading = "lazy";
        identity.appendChild(avatar);
      }
      const name = doc.createElement("strong");
      name.className = "yoo-group-message-sender";
      name.textContent = profile && typeof profile.display_name === "string" && profile.display_name.trim()
        ? profile.display_name.trim()
        : "Participante";
      identity.appendChild(name);
      article.appendChild(identity);
    }

    const body = doc.createElement("p");
    body.className = "yoo-group-message-body";
    body.textContent = typeof message.body === "string" ? message.body : "";
    article.appendChild(body);

    const time = doc.createElement("time");
    time.className = "yoo-group-message-time";
    const date = message.created_at ? new Date(message.created_at) : null;
    time.textContent = date && !Number.isNaN(date.getTime())
      ? date.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })
      : "";
    article.appendChild(time);
    return article;
  }

  function renderMessages(container, messages, profiles, currentUserId, doc) {
    if (!container || !doc) return;
    container.replaceChildren();
    (Array.isArray(messages) ? messages : []).forEach(function (message) {
      const profile = message && profileFor(profiles, message.sender_id);
      const node = createMessage(message, profile, currentUserId, doc);
      if (node) container.appendChild(node);
    });
  }

  function renderParticipants(container, participants, currentUserId, doc) {
    if (!container || !doc) return;
    container.replaceChildren();
    (Array.isArray(participants) ? participants : []).forEach(function (participant) {
      if (!participant || typeof participant.user_id !== "string") return;
      const row = doc.createElement("div");
      row.className = "yoo-group-participant";
      const avatarUrl = safeImageUrl(participant.avatar_url);
      if (avatarUrl) {
        const avatar = doc.createElement("img");
        avatar.className = "yoo-group-participant-avatar";
        avatar.src = avatarUrl;
        avatar.alt = "";
        avatar.loading = "lazy";
        row.appendChild(avatar);
      }
      const name = doc.createElement("span");
      name.className = "yoo-group-participant-name";
      name.textContent = typeof participant.display_name === "string" && participant.display_name.trim()
        ? participant.display_name.trim()
        : "Participante";
      row.appendChild(name);
      if (participant.user_id === currentUserId) {
        const you = doc.createElement("small");
        you.className = "yoo-group-participant-you";
        you.textContent = "Tú";
        row.appendChild(you);
      }
      if (participant.role === "admin") {
        const role = doc.createElement("small");
        role.className = "yoo-group-participant-role";
        role.textContent = "Administrador";
        row.appendChild(role);
      }
      container.appendChild(row);
    });
  }

  function openConversation(elements, group, participants, messages, profiles, currentUserId, doc) {
    if (!elements || !elements.list || !elements.conversation || !group || typeof group.id !== "string" || !group.id.trim()) return false;
    elements.title.textContent = typeof group.title === "string" && group.title.trim() ? group.title.trim() : "Grupo";
    elements.meta.textContent = Array.isArray(participants) ? participants.length + (participants.length === 1 ? " participante" : " participantes") : "Conversación grupal";
    elements.conversation.dataset.groupId = group.id;
    renderParticipants(elements.participants, participants, currentUserId, doc);
    renderMessages(elements.messages, messages, profiles, currentUserId, doc);
    elements.list.hidden = true;
    elements.conversation.hidden = false;
    return true;
  }

  function closeConversation(elements) {
    if (!elements || !elements.list || !elements.conversation) return false;
    elements.conversation.hidden = true;
    elements.list.hidden = false;
    delete elements.conversation.dataset.groupId;
    return true;
  }

  global.YootushiiGroupsUI = Object.freeze({
    createMessage: createMessage,
    renderMessages: renderMessages,
    renderParticipants: renderParticipants,
    openConversation: openConversation,
    closeConversation: closeConversation
  });
})(typeof window !== "undefined" ? window : globalThis);
