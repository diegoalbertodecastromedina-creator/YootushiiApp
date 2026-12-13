# Plan de integración del chat heredado en YootushiiApp

Estado: diseño técnico previo a integración. No modifica el runtime de VANLUC ni ejecuta cambios en Supabase.

## Objetivo
Reutilizar la mensajería existente. La primera etapa comparte el proyecto Supabase y conserva UUID, Auth, perfiles, contactos, conversaciones, mensajes y medios. No se crea una segunda identidad ni se duplican los datos.

## Arquitectura propuesta

YootushiiApp (interfaz Wayúu validada)
- App shell y navegación
- Adaptador de autenticación -> Supabase Auth existente
- Adaptador de chat: sesión, navegación, avisos y capacidades del navegador
- Módulo de chat heredado: conversaciones, contactos, mensajes, Realtime, adjuntos/Storage y WebRTC solo tras validar señalización

## Adaptador de sesión
El módulo de chat no debe depender de variables globales de VANLUC ni invocar su modal o navegación. Encapsular el acceso mediante getSupabaseClient(), getCurrentSession(), requireSession(), openLogin(), navigateToConversation(conversationId) y notify(message, kind). Yootushii proveerá esas funciones. No inicializar un segundo cliente Supabase.

## Adaptación visual
- Conservar inicialmente el HTML funcional y los IDs que requiere el runtime.
- Aislar estilos del chat bajo un contenedor propio para evitar colisiones.
- Reemplazar textos, avisos, accesibilidad y marcas VANLUC por YootushiiApp.
- Mantener terracota, azul Caribe, ocre y arena.
- No usar patrones tradicionales como decoración inventada; cualquier patrón cultural nuevo requiere validación comunitaria.

## Límites de seguridad
- Solo clave pública anon/publishable en el cliente; nunca service_role, claves privadas o contraseñas en HTML/JavaScript.
- Mantener RLS activa. No ampliar políticas para hacer que funcione.
- No cambiar IDs Auth ni migrar contraseñas en la fase compartida.
- No renombrar tablas/RPC/bucket con prefijo vanluc_ mientras VANLUC dependa de ellos.
- Los SQL extraídos son documentación; no volver a ejecutarlos por rutina.

## Orden de integración
1. Inspección de solo lectura de Supabase: tablas, columnas, funciones, triggers, RLS, grants, Realtime y Storage.
2. Resolver diferencias entre runtime y backend real, incluyendo vanluc_handle_available, vanluc_get_chat_peer y vanluc_call_signals.
3. Construir adaptador de Auth compatible con usuarios existentes y callback de recuperación en el dominio Yootushii.
4. Montar el chat heredado en un módulo aislado; quitar dependencias de reproductor, artista y navegación musical.
5. Adaptar textos, estilos y componentes al diseño aprobado.
6. Probar con dos cuentas reales: registro/inicio, perfil, identificador, solicitudes de contacto, conversación, Realtime y adjuntos.
7. Probar WebRTC por separado con dos dispositivos y redes distintas. Si falta TURN o señalización fiable, mantener llamadas desactivadas y comunicarlo claramente.
8. Publicar primero una versión de prueba; solo tras validación considerar cambios en VANLUC.

## Criterios de aceptación
- VANLUC continúa autenticando y enviando/recibiendo mensajes.
- Cuentas existentes pueden iniciar sesión en YootushiiApp con la misma identidad y UUID.
- Mensajes y adjuntos antiguos siguen visibles según las políticas existentes.
- Realtime funciona entre dos sesiones distintas.
- RLS impide leer conversaciones ajenas y Storage mantiene acceso privado.
- Ninguna credencial privilegiada aparece en el repositorio ni en el navegador.
- La interfaz no presenta controles que aparenten funcionar si no han sido probados.

## Bloqueador actual
La conexión de Supabase aún no está autorizada en ChatGPT. Hasta conectar el proyecto existente, no se puede verificar el backend real ni hacer una integración responsable. No se han ejecutado migraciones ni cambios en la base de datos.
