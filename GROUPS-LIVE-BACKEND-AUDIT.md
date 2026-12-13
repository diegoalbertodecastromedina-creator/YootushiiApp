# YootushiiApp — auditoría de solo lectura del backend de Grupos

Fecha: 13-12-2026  
Proyecto inspeccionado: Supabase compartido `reeoyzhrhhhbmwmncpwh` (`vanluc-music`).  
Alcance: catálogo de tablas, columnas, claves, RLS, políticas y definiciones/privilegios de RPC. No se ejecutó DDL ni se modificaron datos, Auth, Storage o configuración.

## Hallazgos confirmados

### Modelo de datos
- `public.vanluc_conversations`: `id`, `created_by`, `is_group` (default false), `title`, `created_at`.
- `public.vanluc_conversation_members`: `conversation_id`, `user_id`, `joined_at`; PK compuesta (`conversation_id`, `user_id`). No existe columna `role`.
- `public.vanluc_messages`: mensajes asociados a conversación y emisor; lectura y envío están condicionados por membresía.
- `public.vanluc_contacts`: relación de contactos; PK (`user_id`, `contact_user_id`).
- `public.vanluc_contact_requests`: solicitudes con estado pending/accepted/rejected/cancelled.
- RLS aparece habilitado en todas estas tablas.

### Políticas observadas
- Membresías: SELECT solo permite filas donde `user_id = auth.uid()`. El cliente no puede enumerar directamente todos los participantes de un grupo con esta política.
- Conversaciones: SELECT exige que exista membresía del usuario autenticado.
- Mensajes: SELECT exige membresía; INSERT exige que `sender_id = auth.uid()` y que el emisor pertenezca a la conversación.
- Contactos: SELECT restringido a `user_id = auth.uid()`.
- Solicitudes: SELECT restringido a remitente o destinatario.

### RPC existentes relevantes
Se encontraron `vanluc_list_my_conversations()`, `vanluc_list_my_contacts()`, `vanluc_list_contact_requests()`, `vanluc_send_contact_request(uuid)` y `vanluc_respond_contact_request(uuid, boolean)`.
- No se encontraron RPC para crear grupos, cambiar título, agregar/quitar miembros ni salir de grupos.
- `vanluc_list_my_conversations()` devuelve una fila por cada otro miembro y un resumen de último mensaje. Su contrato actual es de chat directo; no representa bien grupos y debe evolucionar de forma compatible.
- La aceptación de una solicitud crea relaciones recíprocas en `vanluc_contacts`; es la evidencia disponible para validar que una persona ya es contacto.
- Las RPC consultadas son SECURITY DEFINER con `search_path=public`. La ACL observada incluye EXECUTE para anon en estas funciones. Sus cuerpos actuales filtran por `auth.uid()` o verifican sesión en las operaciones de escritura, pero antes de añadir nuevas RPC privilegiadas se debe revisar y restringir explícitamente EXECUTE a los roles necesarios. Esta observación no afirma por sí sola que exista una explotación confirmada.

## Consecuencias para el diseño de Grupos

1. Añadir roles de forma compatible, con integridad referencial y unicidad de administración según las reglas aprobadas; no asumir que `role` ya existe.
2. Diseñar una salida de lectura segura para resumen del grupo y participantes, sin abrir SELECT global de membresías.
3. Separar el contrato de chats directos del de grupos o ampliar la respuesta de forma versionada/compatible; no interpretar varias filas del RPC actual como un grupo terminado.
4. Validar en servidor que cada invitado pertenece a la lista de contactos aceptados del actor y que el actor tiene rol suficiente.
5. Mantener operaciones de alta, baja y transferencia de administrador atómicas.
6. Revisar ACL de todas las funciones SECURITY DEFINER que se reutilicen o amplíen; no dejar EXECUTE a anon por defecto.
7. Antes de cualquier migración, inspeccionar triggers, índices, grants, publicación Realtime y dependencias del resto de VANLUC MUSIC.

## Límites

- Auditoría de metadatos y definiciones; no ejecutó pruebas de autorización con cuentas reales.
- No certifica llamadas, mensajería multiusuario ni sincronización Realtime de grupos.
- No cambia Supabase, Auth, RLS, Storage, usuarios, datos ni la aplicación desplegada.
- La migración final sigue pendiente de autorización explícita porque el backend se comparte con VANLUC MUSIC.
