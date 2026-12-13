# Auditoría de autenticación y perfiles

## Hallazgo confirmado en el código original

La autenticación usa Supabase Auth (registro por correo/contraseña, inicio de sesión, recuperación de contraseña y sesión persistente). El bloque original también actualiza la vista del perfil y conserva metadatos de usuario.

El registro comprueba primero la disponibilidad del identificador mediante:

- RPC llamada por el navegador: `public.vanluc_handle_available(p_handle)`.
- La RPC **no aparece** en los SQL disponibles en la rama de extracción.
- No se debe inventar ni recrear esta función sin inspeccionar su definición real, restricciones, permisos y comportamiento actual.

## Objetos conocidos en los archivos SQL de la rama

- `public.profiles`: el runtime de chat consulta `user_id`, `display_name` y `avatar_url`.
- `public.vanluc_create_profile_for_new_user()` y el trigger `vanluc_create_profile_after_signup`: aparecen en `vanluc-cloud-identity-v1.sql`, no en los tres SQL de chat/social/media.
- La función de trigger crea una fila en `profiles` al registrar una cuenta y el script incluye un backfill que no sobrescribe perfiles existentes.

## Compatibilidad que debe conservar YootushiiApp

1. Mantener los mismos usuarios de Supabase Auth durante la transición; no crear una segunda identidad ni migrar contraseñas.
2. Mantener el UUID de usuario como vínculo entre Auth, `profiles`, contactos, conversaciones y mensajes.
3. Adaptar textos, marca, formularios y navegación a YootushiiApp, sin cambiar silenciosamente metadatos o reglas de perfiles.
4. Verificar recuperación de contraseña y URL de retorno con el dominio GitHub Pages de YootushiiApp.
5. Verificar si `vanluc_handle_available` existe en el proyecto real antes de activar el registro en YootushiiApp.

## Estado del material de referencia

`auth-runtime.js` contiene ahora el bloque completo extraído de la rama `yootushii-extraction`, desde la declaración del modo de acceso hasta inmediatamente antes del bloque de mensajería. Es una copia de procedencia para análisis, **no un módulo autónomo**: sigue dependiendo de nodos HTML, variables y funciones auxiliares del documento original.

## Próximo requisito para continuar sin riesgo

Conectar el proyecto Supabase existente en ChatGPT para inspeccionar en modo de solo lectura:

- tablas y columnas de `public.profiles`;
- definición, permisos y existencia de `vanluc_handle_available`;
- existencia y definición de `vanluc_get_chat_peer`;
- tabla `vanluc_call_signals`, RLS y publicación Realtime;
- bucket `vanluc-chat-media` y sus políticas;
- triggers de Auth y funciones asociadas.

No ejecutar migraciones ni modificar datos durante esta inspección.
