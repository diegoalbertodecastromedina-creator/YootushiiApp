# YootushiiApp — verificación complementaria para migración de Grupos

**Estado: auditoría de solo lectura.** Revisado contra el proyecto Supabase compartido el 13-12-2026. No se ejecutó DDL ni se modificaron permisos, datos, RLS, Auth o Realtime.

## Hallazgo crítico: el listado actual de conversaciones también devuelve grupos

La definición real de `public.vanluc_list_my_conversations()`:
- Une la membresía propia con cada otra membresía de la misma conversación.
- No filtra `vanluc_conversations.is_group = false`.
- Devuelve una fila por cada otro participante, con `conversation_id`, `other_user_id`, nombre y último mensaje.
- No devuelve `is_group` ni un indicador de tipo.

**Consecuencia:** no basta con crear `vanluc_list_my_groups()` y dejar intacto el cliente. Cuando se creen grupos, la consulta actual también los incluirá en el listado que hoy consume la pantalla de chats directos. La aplicación debe separar esos resultados de forma fiable o, preferiblemente, consumir una consulta específica para directos que excluya grupos sin cambiar a ciegas la RPC existente. Antes de decidirlo, localizar todos los consumidores de `vanluc_list_my_conversations()` y diseñar una transición compatible. No modificar su firma ni comportamiento hasta comprobar dependencias y regresión de llamadas.

## Esquema y permisos confirmados

- `vanluc_conversations`: `id uuid` PK, `created_by uuid NOT NULL`, `is_group boolean NOT NULL DEFAULT false`, `title text NULL`, `created_at timestamptz NOT NULL DEFAULT now()`.
- `vanluc_conversation_members`: `conversation_id uuid NOT NULL`, `user_id uuid NOT NULL`, `joined_at timestamptz NOT NULL DEFAULT now()`; PK compuesta (`conversation_id,user_id`). Es una FK candidata válida para la tabla auxiliar de roles.
- Las dos tablas tienen FKs a sus tablas relacionadas y las tablas principales usan owner `postgres`.
- RLS está habilitado en conversaciones, miembros, mensajes, contactos y solicitudes.
- Las ACL de las tablas existentes incluyen `anon` y `authenticated`; por tanto, la seguridad efectiva depende de RLS y de las funciones. No copiar esos privilegios a la nueva tabla de roles.
- La política de miembros permite leer únicamente la propia fila (`user_id = auth.uid()`). La de conversaciones exige membresía; la de mensajes exige membresía para leer y sender autenticado/membresía para insertar.
- Índices actuales relevantes: PK compuesta de miembros, `vanluc_members_user_idx`, `vanluc_messages_conversation_created_idx`.
- No se observaron triggers de usuario en las cinco tablas revisadas en la consulta de auditoría.

## Contactos aceptados

La función real `vanluc_respond_contact_request(uuid, boolean)`:
- Exige `auth.uid()` y solo permite responder al destinatario de una solicitud pendiente.
- Al aceptar, inserta las dos direcciones en `vanluc_contacts` (con `ON CONFLICT DO NOTHING`).
- Por ello, validar que existan ambas direcciones en `vanluc_contacts` es consistente con el modelo actual de contacto aceptado.

## Realtime: estado y decisión pendiente

La publicación `supabase_realtime` incluye actualmente:
- `public.vanluc_messages`
- `public.vanluc_call_signals`
- `public.vanluc_contact_requests`

No incluye `vanluc_conversations`, `vanluc_conversation_members` ni una tabla de roles. La consulta de políticas no encontró políticas configuradas en `realtime.messages` en este proyecto.

**Decisión:** no activar canales privados ni ampliar la publicación en la migración de grupos hasta diseñar y probar autorización por miembro. La documentación vigente de Supabase indica que los canales privados requieren autorización mediante RLS sobre `realtime.messages`; una política genérica para todos los usuarios autenticados no es aceptable para grupos privados. El esquema `realtime` está bloqueado frente a cambios de objetos, aunque las políticas RLS de `realtime.messages` siguen siendo configurables. Se debe preparar un diseño de autorización y pruebas de fuga entre dos grupos/cuentas antes de habilitar sincronización. Como alternativa inicial, los RPC de lectura pueden ser la fuente de verdad y la actualización de la interfaz puede refrescarse al volver a primer plano; no prometer sincronización instantánea de cambios de miembros hasta tener el canal seguro.

## Funciones existentes: no copiar su patrón sin corregirlo

Las funciones actuales de listado de contactos y conversaciones son `SECURITY DEFINER` y fijan `search_path = public`. La respuesta a solicitudes también es `SECURITY DEFINER`. Este patrón existente es parte de la superficie de seguridad compartida y no debe replicarse automáticamente en funciones nuevas. Cualquier nueva función privilegiada debe usar el mínimo privilegio, `search_path` vacío o seguro, referencias calificadas, validación de `auth.uid()` y ACL de ejecución explícitas. No se hará un REVOKE general sobre funciones antiguas porque podría romper VANLUC.

## Realtime y versiones

La revisión del changelog oficial de Supabase no encontró un breaking change reciente que obligue a cambiar el esquema SQL de este diseño. Se identificó una actualización importante: desde el 14-07-2026 Supabase bloquea modificaciones de objetos dentro del esquema `realtime`; las políticas RLS de `realtime.messages` siguen permitidas. La documentación consultada para Realtime confirma que los canales privados necesitan políticas de autorización.

## Próximos bloqueos antes del SQL ejecutable

1. Resolver separación de chats directos y grupos sin romper consumidores de `vanluc_list_my_conversations()`.
2. Definir y probar el modelo de notificaciones privado; no añadir miembros/conversaciones a Realtime sin autorización demostrada.
3. Confirmar constraints completas, índices, grants efectivos, dependencias y ownership de funciones antes de cerrar SQL.
4. Decidir el máximo de participantes (50 sigue siendo solo una propuesta, no una decisión).
5. Preparar pruebas con dos cuentas autenticadas y una cuenta no miembro, incluyendo regresión de chats directos, llamadas y VANLUC.

**Límite:** esto sigue siendo auditoría y diseño. No se creó ninguna tabla, función, política, trigger ni publicación; no se cambió Supabase.
