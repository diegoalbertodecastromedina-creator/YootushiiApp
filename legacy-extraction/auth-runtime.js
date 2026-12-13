let mode = "login";
      let currentSession = null;
      let recoveryMode = false;

      function hasSupabase() {
        if (supabaseClient) return true;
        setMessage(authMessage, "No se pudo conectar con el servicio. Revisa tu internet y vuelve a cargar la página.");
        alert("VANLUC no pudo conectar con sus servicios. Revisa tu conexión a internet y vuelve a cargar la página.");
        return false;
      }

      function setMessage(element, message) {
        element.textContent = message;
      }

      function setMode(newMode) {
        mode = newMode;

        const registering = mode === "register";

        authName.classList.toggle("hidden", !registering);
        authName.required = registering;
        authHandle.classList.toggle("hidden", !registering);
        authHandle.required = registering;

        authPassword.autocomplete = registering
          ? "new-password"
          : "current-password";

        authSubmit.textContent = registering
          ? "Crear cuenta"
          : "Iniciar sesión";

        showLogin.classList.toggle("selected", !registering);
        showRegister.classList.toggle("selected", registering);

        forgotPassword.classList.toggle("hidden", registering);

        setMessage(authMessage, "");
      }

      function openAuth() {
        authModal.style.display = "flex";
        setMode("login");
      }

      function closeAuth() {
        authModal.style.display = "none";
        if (recoveryMode) closePasswordRecovery();
        setMessage(authMessage, "");
      }

      // Mantiene en memoria los estantes de Inicio y evita repetir búsquedas al navegar.
      let vanlucHomeFeedsPromise = null;
      let vanlucHomeFeedsLoadedAt = 0;
      async function loadHomeFeeds(force) {
        const cacheDuration = 3 * 60 * 1000;
        if (vanlucHomeFeedsPromise) return vanlucHomeFeedsPromise;
        if (!force && vanlucHomeFeedsLoadedAt && Date.now() - vanlucHomeFeedsLoadedAt < cacheDuration) return;
        vanlucHomeFeedsPromise = Promise.allSettled([
          loadAuthorizedPublicCatalog(),
          loadAudiusNewReleases(),
          loadAudiusTrending(),
          loadHomeEditorialFeeds(),
          loadHomeGenreShelves(false)
        ]);
        try {
          await vanlucHomeFeedsPromise;
          vanlucHomeFeedsLoadedAt = Date.now();
        } finally {
          vanlucHomeFeedsPromise = null;
        }
      }

      function showSection(sectionId) {
        const sections = [
          "homeSection",
          "playerSection",
          "discoverSection",
          "roomsSection",
          "chatSection",
          "videoSection",
          "profileSection",
          "artistPublicSection"
        ];

        sections.forEach(function (id) {
          const section = document.getElementById(id);
          if (section) section.classList.toggle("hidden", id !== sectionId);
        });

        document.querySelectorAll(".bottom-nav button").forEach(function (button) {
          const activeSection = sectionId === "discoverSection" ? "playerSection" : sectionId;
          button.classList.toggle("active", button.dataset.section === activeSection);
        });
        if (sectionId === "discoverSection") {
          loadDiscoverHub(false);
          loadVanlucPlaylists();
        }
        if (sectionId === "homeSection") loadHomeFeeds(false);
        const miniDock = document.getElementById("miniPlayerDock");
        if (miniDock) miniDock.classList.add("hidden");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      // Reproducción de video local en la pantalla audiovisual de VANLUC.
      const chooseVideoButton = document.getElementById("chooseVideoButton");
      const videoFilesInput = document.getElementById("vanlucVideoFiles");
      const videoPlayer = document.getElementById("vanlucVideoPlayer");
      const videoTrackTitle = document.getElementById("videoTrackTitle");
      const videoStatus = document.getElementById("videoStatus");
      const videoPermissionStatus = document.getElementById("videoPermissionStatus");
      let currentVideoObjectUrl = null;
      let selectedVideoFiles = [];
      const saveVideosCloudButton = document.getElementById("saveVideosCloudButton");
      const cloudVideoLibrary = document.getElementById("cloudVideoLibrary");
      let currentCloudVideoId = null;
      let pendingCloudResumePosition = 0;
      let lastVideoProgressSaveAt = 0;
      let videoProgressSaveInFlight = false;

      function formatVideoClock(seconds) {
        const value = Math.max(0, Math.floor(Number(seconds) || 0));
        const hours = Math.floor(value / 3600);
        const minutes = Math.floor((value % 3600) / 60);
        const secs = value % 60;
        return hours
          ? hours + ":" + String(minutes).padStart(2, "0") + ":" + String(secs).padStart(2, "0")
          : minutes + ":" + String(secs).padStart(2, "0");
      }

      async function saveCloudVideoProgress(force) {
        if (!currentCloudVideoId || !window.vanlucSupabase || videoProgressSaveInFlight) return;
        const position = Number(videoPlayer.currentTime);
        if (!Number.isFinite(position) || position < 0) return;
        const now = Date.now();
        if (!force && now - lastVideoProgressSaveAt < 8000) return;
        const client = window.vanlucSupabase;
        let session = currentSession;
        if (!session || !session.user) {
          const auth = await client.auth.getSession();
          if (auth.error || !auth.data.session) return;
          session = auth.data.session;
          currentSession = session;
        }
        const videoId = currentCloudVideoId;
        videoProgressSaveInFlight = true;
        lastVideoProgressSaveAt = now;
        try {
          const update = await client.from("vanluc_videos").update({
            last_position_seconds: position,
            duration_seconds: Number.isFinite(videoPlayer.duration) ? videoPlayer.duration : null,
            last_watched_at: new Date().toISOString()
          }).eq("id", videoId).eq("owner_id", session.user.id);
          if (update.error) console.warn("No se pudo guardar el progreso del video:", update.error.message);
        } catch (error) {
          console.warn("Error al guardar el progreso del video:", error);
        } finally {
          videoProgressSaveInFlight = false;
        }
      }

      // Al iniciar un videoclip, detener la música sin alterar su posición.
      videoPlayer.addEventListener("play", function () {
        if (playerAudio && !playerAudio.paused) playerAudio.pause();
      });
      videoPlayer.addEventListener("loadedmetadata", function () {
        if (currentCloudVideoId && pendingCloudResumePosition > 0) {
          const target = Number.isFinite(videoPlayer.duration)
            ? Math.min(pendingCloudResumePosition, Math.max(0, videoPlayer.duration - 1))
            : pendingCloudResumePosition;
          videoPlayer.currentTime = target;
          videoStatus.textContent = "Continuando desde " + formatVideoClock(target) + ". Tu progreso se guarda en la nube.";
          pendingCloudResumePosition = 0;
        }
      });
      videoPlayer.addEventListener("timeupdate", function () {
        if (currentCloudVideoId) saveCloudVideoProgress(false);
      });
      videoPlayer.addEventListener("pause", function () {
        if (currentCloudVideoId) saveCloudVideoProgress(true);
      });
      videoPlayer.addEventListener("ended", function () {
        if (currentCloudVideoId) {
          pendingCloudResumePosition = 0;
          try { videoPlayer.currentTime = 0; } catch (error) {}
          saveCloudVideoProgress(true);
        }
      });
      window.addEventListener("pagehide", function () {
        if (currentCloudVideoId) saveCloudVideoProgress(true);
      });

      async function createVideoPosterBlob(sourceUrl, isRemote) {
        return new Promise(function (resolve) {
          const video = document.createElement("video");
          let finished = false;
          const done = function (blob) {
            if (finished) return;
            finished = true;
            video.removeAttribute("src");
            video.load();
            resolve(blob || null);
          };
          const timer = window.setTimeout(function () { done(null); }, 12000);
          const fail = function () { window.clearTimeout(timer); done(null); };
          video.muted = true;
          video.playsInline = true;
          video.preload = "auto";
          if (isRemote) video.crossOrigin = "anonymous";
          video.addEventListener("error", fail, { once: true });
          video.addEventListener("loadedmetadata", function () {
            try { video.currentTime = Math.min(1, Math.max(0, (video.duration || 2) / 3)); }
            catch (error) { fail(); }
          }, { once: true });
          video.addEventListener("seeked", function () {
            try {
              const canvas = document.createElement("canvas");
              canvas.width = Math.min(video.videoWidth || 640, 1280);
              canvas.height = Math.max(1, Math.round(canvas.width * (video.videoHeight || 360) / (video.videoWidth || 640)));
              const context = canvas.getContext("2d");
              if (!context) return fail();
              context.drawImage(video, 0, 0, canvas.width, canvas.height);
              canvas.toBlob(function (blob) {
                window.clearTimeout(timer);
                done(blob);
              }, "image/jpeg", 0.82);
            } catch (error) { fail(); }
          }, { once: true });
          video.src = sourceUrl;
          video.load();
        });
      }

      async function createAndUploadVideoPoster(client, file, posterPath) {
        const objectUrl = URL.createObjectURL(file);
        try {
          const blob = await createVideoPosterBlob(objectUrl, false);
          if (!blob) return false;
          const upload = await client.storage.from("vanluc-videos").upload(posterPath, blob, {
            contentType: "image/jpeg",
            upsert: true
          });
          if (upload.error) {
            console.warn("No se pudo guardar la portada:", upload.error.message);
            return false;
          }
          return true;
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }

      async function loadCloudVideoLibrary(session) {
        if (!cloudVideoLibrary) return;
        if (!session || !session.user || !window.vanlucSupabase) {
          cloudVideoLibrary.textContent = "Inicia sesión para consultar tus videos guardados.";
          return;
        }
        cloudVideoLibrary.textContent = "Cargando tu biblioteca de videos...";
        const result = await window.vanlucSupabase
          .from("vanluc_videos")
          .select("id,title,storage_path,mime_type,file_size,created_at,last_position_seconds,duration_seconds,last_watched_at")
          .eq("owner_id", session.user.id)
          .order("last_watched_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false });
        if (result.error) {
          console.error("No se pudo cargar la biblioteca de videos:", result.error);
          cloudVideoLibrary.textContent = "No se pudo cargar la biblioteca: " + result.error.message;
          return;
        }
        cloudVideoLibrary.replaceChildren();
        const rows = result.data || [];
        if (!rows.length) {
          cloudVideoLibrary.textContent = "Todavía no tienes videos guardados en la nube.";
          return;
        }
        const collectionHeading = document.createElement("div");
        collectionHeading.className = "vanluc-collection-heading";
        collectionHeading.innerHTML = '<span>SEGUIR VIENDO Y TU COLECCIÓN</span><i></i><small>CONTENIDO PRIVADO</small>';
        cloudVideoLibrary.appendChild(collectionHeading);
        rows.forEach(async function (item) {
          const savedPosition = Number(item.last_position_seconds) || 0;
          const savedDuration = Number(item.duration_seconds) || 0;
          const percent = savedDuration > 0 ? Math.max(0, Math.min(100, savedPosition / savedDuration * 100)) : 0;
          const row = document.createElement("article");
          row.className = "vanluc-cloud-card";
          const poster = document.createElement("img");
          poster.className = "vanluc-cloud-poster";
          poster.alt = "Portada de " + (item.title || "video");
          poster.loading = "lazy";
          poster.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#0b1420"/><path d="M140 55v70l58-35z" fill="#43c8ff"/></svg>');
          const posterPath = session.user.id + "/" + item.id + "-poster.jpg";
          const posterUrl = await window.vanlucSupabase.storage.from("vanluc-videos").createSignedUrl(posterPath, 3600);
          if (!posterUrl.error && posterUrl.data && posterUrl.data.signedUrl) {
            poster.src = posterUrl.data.signedUrl;
          } else {
            (async function () {
              try {
                const source = await window.vanlucSupabase.storage.from("vanluc-videos").createSignedUrl(item.storage_path, 3600);
                if (source.error || !source.data || !source.data.signedUrl) return;
                const blob = await createVideoPosterBlob(source.data.signedUrl, true);
                if (!blob) return;
                const savedPoster = await window.vanlucSupabase.storage.from("vanluc-videos").upload(posterPath, blob, { contentType: "image/jpeg", upsert: true });
                if (savedPoster.error) return;
                const freshPoster = await window.vanlucSupabase.storage.from("vanluc-videos").createSignedUrl(posterPath, 3600);
                if (!freshPoster.error && freshPoster.data) poster.src = freshPoster.data.signedUrl;
              } catch (error) { console.warn("No se pudo generar la portada:", error); }
            })();
          }
          const art = document.createElement("button");
          art.type = "button";
          art.className = "vanluc-cloud-art";
          art.setAttribute("aria-label", "Ver " + (item.title || "video"));
          const info = document.createElement("div");
          info.className = "vanluc-cloud-info";
          const name = document.createElement("div");
          name.className = "vanluc-cloud-title";
          name.textContent = item.title || "Video sin título";
          const meta = document.createElement("div");
          meta.className = "vanluc-cloud-meta";
          meta.textContent = savedPosition > 0
            ? "CONTINUAR VIENDO · " + formatVideoClock(savedPosition) + (savedDuration > 0 ? " / " + formatVideoClock(savedDuration) + " · " + Math.round(percent) + "%" : "")
            : "LISTO PARA REPRODUCIR";
          const track = document.createElement("div");
          track.className = "vanluc-progress-track";
          const fill = document.createElement("div");
          fill.className = "vanluc-progress-fill";
          fill.style.width = percent + "%";
          track.appendChild(fill);
          info.appendChild(name);
          info.appendChild(meta);
          info.appendChild(track);

          async function openCloudVideo(resume) {
            try {
              const signed = await window.vanlucSupabase.storage.from("vanluc-videos").createSignedUrl(item.storage_path, 3600);
              if (signed.error || !signed.data || !signed.data.signedUrl) {
                videoStatus.textContent = "No se pudo abrir el video: " + (signed.error ? signed.error.message : "enlace no disponible");
                return;
              }
              if (currentCloudVideoId && currentCloudVideoId !== item.id) await saveCloudVideoProgress(true);
              if (currentVideoObjectUrl) {
                URL.revokeObjectURL(currentVideoObjectUrl);
                currentVideoObjectUrl = null;
              }
              currentCloudVideoId = item.id;
              pendingCloudResumePosition = resume ? savedPosition : 0;
              lastVideoProgressSaveAt = 0;
              videoPlayer.src = signed.data.signedUrl;
              videoTrackTitle.textContent = item.title || "Video de mi biblioteca";
              videoStatus.textContent = pendingCloudResumePosition > 0
                ? "Recuperando tu progreso guardado en la nube..."
                : "Reproduciendo desde el inicio · Tu progreso se guardará automáticamente.";
              showSection("videoSection");
              try { await videoPlayer.play(); } catch (error) { videoStatus.textContent = "Video listo. Pulsa reproducir para comenzar."; }
            } catch (error) {
              videoStatus.textContent = "No se pudo abrir el video: " + (error.message || String(error));
            }
          }
          art.addEventListener("click", function () { openCloudVideo(true); });
          art.appendChild(poster);
          row.appendChild(art);
          row.appendChild(info);
          cloudVideoLibrary.appendChild(row);
        });
      }

      saveVideosCloudButton.addEventListener("click", async function () {
        const client = window.vanlucSupabase;
        if (!client) {
          videoStatus.textContent = "No hay conexión con los servicios de VANLUC.";
          return;
        }
        saveVideosCloudButton.disabled = true;
        let saved = 0;
        let failed = 0;
        let lastError = "";
        try {
          const sessionResult = await client.auth.getSession();
          if (sessionResult.error) throw sessionResult.error;
          if (!sessionResult.data.session) {
            videoStatus.textContent = "Inicia sesión para guardar videos permanentemente.";
            return;
          }
          if (!selectedVideoFiles.length) {
            videoStatus.textContent = "Primero selecciona uno o varios videos.";
            return;
          }
          const user = sessionResult.data.session.user;
          for (const file of selectedVideoFiles) {
            try {
              const id = crypto.randomUUID();
              const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
              const path = user.id + "/" + id + "-" + safeName;
              videoStatus.textContent = "Subiendo a la nube: " + file.name;
              const upload = await client.storage.from("vanluc-videos").upload(path, file, {
                contentType: file.type || "application/octet-stream",
                upsert: false
              });
              if (upload.error) throw new Error("Storage: " + upload.error.message);
              videoStatus.textContent = "Creando portada cinematográfica: " + file.name;
              await createAndUploadVideoPoster(client, file, user.id + "/" + id + "-poster.jpg");
              const record = await client.from("vanluc_videos").insert({
                id: id,
                owner_id: user.id,
                title: file.name.replace(/\\.[^.]+$/, ""),
                storage_path: path,
                mime_type: file.type || "video/mp4",
                file_size: file.size
              });
              if (record.error) {
                await client.storage.from("vanluc-videos").remove([path]);
                throw new Error("Base de datos: " + record.error.message);
              }
              saved++;
            } catch (fileError) {
              console.error("No se pudo guardar el video:", fileError);
              lastError = fileError.message || String(fileError);
              failed++;
            }
          }
          videoStatus.textContent = saved + " video(s) guardados en la nube." +
            (failed ? " " + failed + " fallo(s). Detalle: " + lastError : "");
          if (saved) await loadCloudVideoLibrary(sessionResult.data.session);
        } catch (error) {
          console.error("Error general al guardar videos:", error);
          videoStatus.textContent = "No se pudo completar el guardado: " + (error.message || String(error));
        } finally {
          saveVideosCloudButton.disabled = false;
        }
      });

      // El navegador muestra su selector seguro; la persona autoriza archivos concretos.
      chooseVideoButton.addEventListener("click", function () {
        videoPermissionStatus.textContent = "Esperando que elijas los videos que quieres autorizar...";
        videoFilesInput.click();
      });

      videoFilesInput.addEventListener("change", async function () {
        const files = Array.from(videoFilesInput.files || []);
        if (!files.length) {
          videoPermissionStatus.textContent = "No seleccionaste videos. VANLUC no recibió acceso a ningún archivo.";
          return;
        }
        const invalid = files.filter(function (file) { return !file.type.startsWith("video/"); });
        selectedVideoFiles = files.filter(function (file) { return file.type.startsWith("video/"); });
        if (!selectedVideoFiles.length) {
          videoStatus.textContent = "No encontramos archivos de video compatibles en tu selección.";
          videoPermissionStatus.textContent = "No se autorizó ningún video compatible.";
          videoFilesInput.value = "";
          return;
        }
        videoPermissionStatus.textContent = selectedVideoFiles.length + " video(s) seleccionados por ti. Puedes reproducirlos aquí o guardarlos en tu biblioteca privada de VANLUC.";
        saveVideosCloudButton.disabled = false;
        if (invalid.length) videoStatus.textContent = invalid.length + " archivo(s) omitidos porque no son videos.";
        const file = selectedVideoFiles[0];
        if (currentVideoObjectUrl) URL.revokeObjectURL(currentVideoObjectUrl);
        currentCloudVideoId = null;
        pendingCloudResumePosition = 0;
        currentVideoObjectUrl = URL.createObjectURL(file);
        videoPlayer.src = currentVideoObjectUrl;
        videoTrackTitle.textContent = file.name.replace(/\\.[^.]+$/, "") + (selectedVideoFiles.length > 1 ? " (1 de " + selectedVideoFiles.length + ")" : "");
        videoStatus.textContent = "Video elegido desde tu dispositivo. La reproducción está disponible mientras esta pestaña conserve el archivo seleccionado.";
        showSection("videoSection");
        try {
          await videoPlayer.play();
        } catch (error) {
          videoStatus.textContent = "Video listo. Pulsa reproducir para comenzar.";
        }
      });

      videoPlayer.addEventListener("error", function () {
        if (videoPlayer.src) videoStatus.textContent = "Este formato o códec no es compatible con el navegador. Prueba con un MP4 H.264.";
      });

      // Herramientas cinematográficas: proporción, repetición, captura, fullscreen y Cast compatible.
      const cinemaFrame = document.getElementById("vanlucCinemaFrame");
      const aspectSelect = document.getElementById("videoAspectSelect");
      const repeatButton = document.getElementById("videoRepeatButton");
      const captureButton = document.getElementById("videoCaptureButton");
      const fullscreenButton = document.getElementById("videoFullscreenButton");
      const castButton = document.getElementById("videoCastButton");
      const videoToolStatus = document.getElementById("videoToolStatus");

      aspectSelect.addEventListener("change", function () {
        const ratio = aspectSelect.value;
        cinemaFrame.dataset.ratio = ratio === "auto" ? "" : ratio;
        cinemaFrame.style.aspectRatio = ratio === "auto" ? "16 / 9" : ratio;
        videoToolStatus.textContent = ratio === "auto" ? "Formato original: imagen sin deformación." : "Formato " + ratio + " · Imagen sin deformación.";
      });
      repeatButton.addEventListener("click", function () {
        videoPlayer.loop = !videoPlayer.loop;
        repeatButton.setAttribute("aria-pressed", String(videoPlayer.loop));
        repeatButton.style.background = videoPlayer.loop ? "linear-gradient(135deg,#ffe500,#d6a900)" : "#111a27";
        repeatButton.style.color = videoPlayer.loop ? "#07101b" : "#ffe500";
        videoToolStatus.textContent = videoPlayer.loop ? "Repetición de este video activada." : "Repetición desactivada.";
      });
      fullscreenButton.addEventListener("click", async function () {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else if (cinemaFrame.requestFullscreen) await cinemaFrame.requestFullscreen();
          else if (videoPlayer.webkitEnterFullscreen) videoPlayer.webkitEnterFullscreen();
          else videoToolStatus.textContent = "Pantalla completa no disponible en este navegador.";
        } catch (error) { videoToolStatus.textContent = "No fue posible activar pantalla completa."; }
      });
      captureButton.addEventListener("click", function () {
        if (!videoPlayer.src || !videoPlayer.videoWidth || !videoPlayer.videoHeight) {
          videoToolStatus.textContent = "Selecciona un video y el fotograma que quieras capturar."; return;
        }
        try {
          const canvas = document.createElement("canvas");
          canvas.width = videoPlayer.videoWidth; canvas.height = videoPlayer.videoHeight;
          canvas.getContext("2d").drawImage(videoPlayer, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(function (blob) {
            if (!blob) { videoToolStatus.textContent = "El navegador no pudo generar la captura."; return; }
            const url = URL.createObjectURL(blob); const link = document.createElement("a");
            link.href = url; link.download = "VANLUC-captura-" + Date.now() + ".jpg"; link.click();
            setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
            videoToolStatus.textContent = "Captura preparada para guardar en el dispositivo.";
          }, "image/jpeg", 0.92);
        } catch (error) { videoToolStatus.textContent = "Este video puede tener protección que impide capturar fotogramas."; }
      });
      castButton.addEventListener("click", async function () {
        try {
          if (videoPlayer.remote && videoPlayer.remote.prompt) {
            await videoPlayer.remote.prompt();
            videoToolStatus.textContent = "Se abrió la selección de dispositivos compatibles.";
          } else {
            videoToolStatus.textContent = "Este navegador no ofrece Cast directo aquí. Usa el menú de transmisión del navegador o abre VANLUC en el TV/PC.";
          }
        } catch (error) { videoToolStatus.textContent = "Transmisión cancelada o dispositivo no disponible en la red."; }
      });
