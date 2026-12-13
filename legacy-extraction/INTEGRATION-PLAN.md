# Plan de integración del chat heredado en YootushiiApp

Estado: diseño técnico y auditoría viva del backend completada en modo de solo lectura. No modifica el runtime de VANLUC ni ejecuta cambios en Supabase.

Auditoría real: [SUPABASE-LIVE-AUDIT.md](./SUPABASE-LIVE-AUDIT.md). El proyecto existente fue inspeccionado directamente: RPCs de chat presentes, Realtime para mensajes y señales, bucket privado de medios, RLS en tablas principales y trigger de creación de perfil confirmados. La auditoría también registra advertencias de seguridad que requieren revisión separada.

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

1. Inspección de solo lectura de Supabase: completada para inventario de columnas, RPCs de chat, trigger de Auth, RLS de tablas principales, políticas de Storage y publicación Realtime. Consultar la auditoría para límites y verificaciones pendientes.
2. Resolver diferencias entre runtime y backend real: `vanluc_handle_available`, `vanluc_get_chat_peer` y `vanluc_call_signals` existen en el backend vivo aunque faltaban en el paquete SQL extraído.
3. Auditar dependencias globales y contrato DOM del chat: completado en `CHAT-RUNTIME-DEPENDENCIES.md`.
4. Preparar adaptador mínimo de Auth: implementado de forma aislada en `yootushii-auth-adapter.js`, con contrato documentado en `YOOTUSHII-AUTH-ADAPTER.md`. Todavía no está conectado al frontend.
5. Construir el puente de sesión y el inicio de sesión/registro de Yootushii usando el cliente Supabase ya configurado. No inicializar un segundo cliente.
6. Montar el chat heredado en un módulo aislado; quitar dependencias de reproductor, artista y navegación musical.
7. Adaptar textos, estilos y componentes al diseño aprobado sin renombrar tablas, RPC ni bucket.
8. Probar con dos cuentas reales: registro/inicio, perfil, identificador, solicitudes de contacto, conversación, Realtime y adjuntos.
9. Probar WebRTC por separado con dos dispositivos y redes distintas. Si falta TURN o señalización fiable, mantener llamadas desactivadas y comunicarlo claramente.
10. Publicar primero una versión de prueba; solo tras validación considerar cambios en VANLUC.

## Criterios de aceptación
- VANLUC continúa autenticando y enviando/recibiendo mensajes.
- Cuentas existentes pueden iniciar sesión en YootushiiApp con la misma identidad y UUID.
- Mensajes y adjuntos antiguos siguen visibles según las políticas existentes.
- Realtime funciona entre dos sesiones distintas.
- RLS impide leer conversaciones ajenas y Storage mantiene acceso privado.
- Ninguna credencial privilegiada aparece en el repositorio ni en el navegador.
- La interfaz no presenta controles que aparenten funcionar si no han sido probados.

## Bloqueador actual
La conexión de Supabase ya está autorizada y el proyecto existente fue inspeccionado en modo de solo lectura. No se han ejecutado migraciones ni cambios en la base de datos. El prototipo de la raíz sigue siendo una demostración local; no representa todavía mensajería conectada. La integración funcional requiere conectar el adaptador aislado al frontend, completar el desacoplamiento del runtime y superar las pruebas con dos cuentas.


## Auditoría del módulo extraído

Consultar [CHAT-RUNTIME-DEPENDENCIES.md](./CHAT-RUNTIME-DEPENDENCIES.md) para las dependencias globales, contrato DOM, diferencias de navegación y secuencia segura de desacoplamiento del runtime original.
