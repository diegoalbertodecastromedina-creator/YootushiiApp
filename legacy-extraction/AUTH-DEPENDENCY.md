# Dependencia de autenticación

El chat original no es una aplicación autónoma: consume `supabaseClient`, `currentSession` y `openAuth()` del sistema de acceso de VANLUC.

Se conserva una copia de referencia de la pantalla y los manejadores de autenticación en:
- `auth-section.html`
- `auth-runtime.js`

La integración de Yootushii necesita su propia pantalla de acceso con identidad YootushiiApp, pero puede seguir autenticando contra el mismo proyecto Supabase durante la fase de transición. Eso permitirá que las cuentas existentes continúen funcionando sin migrar contraseñas ni duplicar usuarios.

Antes de activar el módulo:
1. crear el cliente Supabase desde configuración pública de Yootushii;
2. recuperar la sesión con `auth.getSession()`;
3. mantener `currentSession` sincronizada con `auth.onAuthStateChange()`;
4. implementar `openAuth()` para mostrar el acceso propio de Yootushii;
5. probar login, registro, recuperación y cierre de sesión;
6. confirmar que el trigger de perfiles existente sigue creando/actualizando únicamente lo que corresponde.

No se deben copiar los textos, emblemas ni referencias de marca VANLUC en la pantalla de acceso nueva.
