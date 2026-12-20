(() => {
  "use strict";
  const inviteButton = document.getElementById("chatInviteContactsButton");
  const inviteStatus = document.getElementById("chatInviteContactsStatus");
  const composeForm = document.getElementById("chatComposeForm");
  const composeInput = document.getElementById("chatComposeInput");
  const attachButton = document.getElementById("chatAttachButton");

  function say(message, error = false) {
    if (!inviteStatus) return;
    inviteStatus.textContent = message;
    inviteStatus.style.color = error ? "#ff9b91" : "#F2A900";
  }

  async function inviteFromDeviceContacts() {
    const inviteUrl = new URL("./", window.location.href).href;
    const inviteText = "Te invito a conversar en YootushiiApp, una comunidad para conectar desde La Guajira: " + inviteUrl;
    if ("contacts" in navigator && typeof navigator.contacts?.select === "function") {
      try {
        const selected = await navigator.contacts.select(["name", "tel"], { multiple: true });
        if (!selected.length) return say("No seleccionaste contactos.");
        const names = selected.map(item => item.name?.[0]).filter(Boolean);
        const message = names.length
          ? "Invitación preparada para compartir con: " + names.join(", ") + ". Elige cómo enviarla."
          : "Contactos seleccionados. Elige cómo compartir la invitación.";
        say(message);
        if (navigator.share) {
          await navigator.share({ title: "YootushiiApp", text: inviteText, url: inviteUrl });
        } else if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(inviteText);
          say("Invitación copiada. Puedes enviarla por SMS o por tu aplicación de mensajes.");
        } else {
          say("Tu navegador no permite compartir automáticamente. Copia este enlace: " + inviteUrl);
        }
      } catch (error) {
        if (error?.name === "AbortError") return;
        console.warn("Yootushii contact picker:", error);
        say("No se pudo abrir el selector de contactos. Revisa los permisos del navegador.", true);
      }
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: "YootushiiApp", text: inviteText, url: inviteUrl });
        say("Invitación compartida.");
      } catch (error) {
        if (error?.name !== "AbortError") say("No se pudo abrir el menú para compartir.", true);
      }
      return;
    }
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(inviteText);
      say("Invitación copiada al portapapeles.");
    } else {
      say("Este navegador no ofrece selector de contactos. En Android nativo se podrá solicitar el permiso de contactos.", true);
    }
  }

  if (inviteButton) {
    inviteButton.addEventListener("click", inviteFromDeviceContacts);
  }

  if (composeForm && composeInput && attachButton) {
    const locationButton = document.createElement("button");
    locationButton.id = "chatShareLocationButton";
    locationButton.type = "button";
    locationButton.className = "chat-inline-tool";
    locationButton.textContent = "⌖";
    locationButton.title = "Compartir ubicación";
    locationButton.setAttribute("aria-label", "Compartir ubicación");
    attachButton.before(locationButton);

    const syncLocationButton = () => { locationButton.disabled = composeInput.disabled; };
    new MutationObserver(syncLocationButton).observe(composeInput, { attributes: true, attributeFilter: ["disabled"] });
    syncLocationButton();

    locationButton.addEventListener("click", () => {
      if (!navigator.geolocation) {
        say("Este navegador no ofrece acceso a ubicación.", true);
        return;
      }
      locationButton.disabled = true;
      locationButton.textContent = "…";
      navigator.geolocation.getCurrentPosition(position => {
        const { latitude, longitude, accuracy } = position.coords;
        const mapUrl = "https://www.google.com/maps?q=" + encodeURIComponent(latitude + "," + longitude);
        composeInput.value = "📍 Mi ubicación: " + mapUrl + " (precisión aproximada: " + Math.round(accuracy) + " m)";
        composeInput.dispatchEvent(new Event("input", { bubbles: true }));
        composeForm.requestSubmit();
        locationButton.disabled = composeInput.disabled;
        locationButton.textContent = "⌖";
      }, error => {
        const message = error.code === 1
          ? "No autorizaste el acceso a tu ubicación."
          : error.code === 2
            ? "No se pudo determinar tu ubicación. Comprueba el GPS."
            : "La solicitud de ubicación tardó demasiado. Inténtalo de nuevo.";
        say(message, true);
        locationButton.disabled = composeInput.disabled;
        locationButton.textContent = "⌖";
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
  }
})();