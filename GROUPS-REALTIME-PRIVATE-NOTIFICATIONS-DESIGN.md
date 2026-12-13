# Grupos — diseño de notificaciones privadas y límites de revocación

**Estado: diseño técnico, no desplegado.** Se contrastó con la documentación oficial vigente de Supabase Realtime Authorization:
https://supabase.com/docs/guides/realtime/authorization

## Hallazgo documental

Supabase autoriza canales privados mediante políticas RLS sobre `realtime.messages`. El cliente debe conectarse con `config: { private: true }`, y la opción **Allow public access** debe estar desactivada en los ajustes de Realtime para imponer canales privados. Las políticas pueden limitar SELECT (recibir) e INSERT (enviar) por topic y tipo de extensión.

La autorización se calcula al conectarse/unirse al canal y se conserva en caché durante la conexión. La documentación indica que se actualiza al conectar o cuando se envía un JWT nuevo; no se debe asumir que quitar una fila de membresía revoca instantáneamente un canal ya abierto.

## Decisión de diseño para el MVP

1. No añadir todavía `vanluc_conversation_members` ni `vanluc_conversations` a la publicación de Postgres Changes.
2. No enviar texto, archivos, nombres, teléfonos ni contenido privado mediante Broadcast.
3. Si se adopta Broadcast privado, el payload será solo una señal opaca de invalidación/actualización. El cliente vuelve a consultar el estado mediante RPC; las consultas y RLS de tablas siguen siendo la autoridad.
4. El topic debe estar ligado al UUID de conversación y la política debe comprobar `auth.uid()` contra la membresía del grupo, además de restringir `realtime.messages.extension` a `broadcast`.
5. La política de SELECT autoriza recibir; la de INSERT autoriza emitir. No usar una política amplia para todo Realtime.
6. En la eliminación de miembros, el servidor debe retirar la membresía y el cliente eliminado debe cerrar/descartar sus canales. Aun así, como la autorización del canal puede permanecer cacheada en una sesión ya conectada, no se deben enviar datos sensibles por Broadcast. El acceso a mensajes debe seguir bloqueado por la RLS de `vanluc_messages`.
7. Antes de activar, comprobar el ajuste global de Realtime **Allow public access**, permisos efectivos sobre `realtime.messages`, políticas existentes, coste/latencia de las consultas de autorización y comportamiento real con dos cuentas y dos dispositivos.
8. Si la revocación inmediata de escucha es requisito obligatorio, no activar Broadcast para grupos hasta probar una estrategia de revocación real; usar refresco por primer plano/consulta RPC como fallback inicial.

## Pruebas obligatorias

- Miembro A y B pueden suscribirse al topic privado del grupo.
- Usuario C no miembro no puede unirse ni recibir el evento.
- Un usuario no autenticado no puede unirse.
- Una cuenta que deja de pertenecer no puede volver a unirse tras renovar/reconectar.
- Una cuenta eliminada no puede leer mensajes nuevos ni antiguos mediante Data API/RPC.
- Los eventos no contienen datos privados.
- El cliente refresca lista y detalle después de una señal y al volver a primer plano.
- Un fallo de Realtime no bloquea el envío/lectura de mensajes basado en la base de datos.

## Límite de alcance

Este documento no crea políticas, no cambia ajustes del proyecto, no activa canales, no modifica publicaciones y no ejecuta SQL.
