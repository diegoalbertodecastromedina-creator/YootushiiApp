        toggleArtistFields();
      }

      function openPasswordRecovery() {
        recoveryMode = true;
        authModal.style.display = "flex";
        authForm.classList.add("hidden");
        passwordRecoveryForm.classList.remove("hidden");
        forgotPassword.classList.add("hidden");
        showLogin.parentElement.classList.add("hidden");
        setMessage(authMessage, "Escribe y confirma tu nueva contraseña.");
      }

      function closePasswordRecovery() {
        recoveryMode = false;
        authForm.classList.remove("hidden");
        passwordRecoveryForm.classList.add("hidden");
        forgotPassword.classList.remove("hidden");
        showLogin.parentElement.classList.remove("hidden");
        passwordRecoveryForm.reset();
      }

      showLogin.addEventListener("click", function () {
        setMode("login");
      });

      showRegister.addEventListener("click", function () {
        setMode("register");
      });

      document.getElementById("openProfileButton").addEventListener(
        "click",
        async function () {
          if (!hasSupabase()) return;
          const { data, error } = await supabaseClient.auth.getSession();

          if (error) {
            alert("No se pudo consultar tu sesión: " + error.message);
            return;
          }

          if (data.session) {
            await updateProfileView(data.session);
            showSection("profileSection");
          } else {
            openAuth();
          }
        }
      );

      document.getElementById("closeAuth").addEventListener(
        "click",
        closeAuth
      );

      authModal.addEventListener("click", function (event) {
        if (event.target === authModal) {
          closeAuth();
        }
      });

      authForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        if (!hasSupabase()) return;

        const email = authEmail.value.trim();
        const password = authPassword.value;
        const name = authName.value.trim();
        const handle = authHandle.value.trim().replace(/^@/, "").toLowerCase();

        if (!email || !password) {
          setMessage(authMessage, "Completa el correo y la contraseña.");
          return;
        }

        if (mode === "register" && !name) {
          setMessage(authMessage, "Escribe tu nombre para crear la cuenta.");
          return;
        }

        if (mode === "register" && !/^[a-z0-9_]{3,20}$/.test(handle)) {
          setMessage(authMessage, "El @identificador debe tener de 3 a 20 caracteres: letras, números o guion bajo.");
          return;
        }

        if (password.length < 6) {
          setMessage(
            authMessage,
            "La contraseña debe tener al menos 6 caracteres."
          );
          return;
        }

        authSubmit.disabled = true;
        setMessage(authMessage, "Procesando...");

        try {
          if (mode === "register") {
            setMessage(authMessage, "Comprobando disponibilidad del identificador...");
            const availability = await supabaseClient.rpc("vanluc_handle_available", {p_handle: handle});
            if (availability.error) throw availability.error;
            if (availability.data !== true) {
              setMessage(authMessage, "Ese @identificador no está disponible. Prueba con otro.");
              return;
            }

            setMessage(authMessage, "Creando tu cuenta VANLUC...");
            const { data, error } = await supabaseClient.auth.signUp({
              email: email,
              password: password,
              options: {
                emailRedirectTo: window.location.href,
                data: {
                  full_name: name,
                  vanluc_handle: handle,
                  is_artist: false
                }
              }
            });

            if (error) throw error;

            if (data.session) {
              setMessage(
                authMessage,
                "¡Cuenta creada! Ya puedes entrar a VANLUC."
              );
            } else {
              setMessage(
                authMessage,
                "¡Registro enviado! Revisa tu correo y confirma tu cuenta."
              );
            }

          } else {
            const { data, error } =
              await supabaseClient.auth.signInWithPassword({
                email: email,
                password: password
              });

            if (error) throw error;

            await updateProfileView(data.session);
            closeAuth();
            showSection("profileSection");
            alert("¡Bienvenido a VANLUC MUSIC!");
          }

        } catch (error) {
          setMessage(authMessage, "Error: " + error.message);
        } finally {
          authSubmit.disabled = false;
        }
      });

      forgotPassword.addEventListener("click", async function () {
        if (!hasSupabase()) return;
        const email = authEmail.value.trim();
