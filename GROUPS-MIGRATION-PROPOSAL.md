# YootushiiApp — propuesta de migración segura para Grupos

**Estado: propuesta para revisión. No es SQL ejecutable y no debe pegarse en Supabase SQL Editor.**  
Backend: proyecto compartido inicialmente por YootushiiApp y VANLUC MUSIC.  
Base revisada: commit `5d802f9ea9ed3037d7a6b25d4d60b06733b4b59d`.

## 1. Decisión de diseño

No alterar la tabla existente `vanluc_conversation_members` para añadir roles en esta primera entrega. Crear una tabla auxiliar `vanluc_conversation_member_roles`, ligada por FK compuesta a la membresía existente:

- `conversation_id`
- `user_id`
- `role`: solo `admin` o `member`
- `created_at`, `updated_at`

Clave primaria (`conversation_id`, `user_id`) y FK a `vanluc_conversation_members(conversation_id,user_id)` con `ON DELETE CASCADE`.

**Ventajas:** no se cambia el contrato de chats directos, no se reescribe el runtime actual de llamadas, y las membresías heredadas continúan sin filas de rol. Los grupos nuevos sí crean roles explícitos. La interfaz no debe inferir que una membresía sin rol es administrador.

## 2. Operaciones servidor propuestas

Crear RPC separadas, sin cambiar la firma de `vanluc_list_my_conversations()`:

| RPC propuesta | Responsabilidad |
|---|---|
| `vanluc_create_group(title, member_user_ids)` | Crear conversación grupal y membresías en una transacción; creador admin. |
| `vanluc_list_my_groups()` | Resumen de grupos donde participa la sesión autenticada. |
| `vanluc_get_group_details(conversation_id)` | Nombre, rol propio y participantes visibles solo a miembros. |
| `vanluc_add_group_members(conversation_id, member_user_ids)` | Añadir contactos aceptados por un administrador. |
| `vanluc_update_group_title(conversation_id, title)` | Renombrar con autorización de admin. |
| `vanluc_remove_group_member(conversation_id, member_user_id)` | Retirar participante con autorización y protección del último admin. |
| `vanluc_transfer_group_admin(conversation_id, member_user_id)` | Transferir administración de forma atómica. |
| `vanluc_leave_group(conversation_id)` | Salir sin dejar el grupo sin administrador. |

Los nombres y parámetros son un contrato preliminar; deben ajustarse a convenciones y tipos verificados al preparar la migración final.

## 3. Reglas obligatorias en servidor

- Todas las RPC de escritura exigen `auth.uid()` no nulo. Nunca confiar en un `user_id` de actor enviado por el cliente.
- Confirmar que la conversación existe y `is_group = true`.
- Bloquear la fila de conversación (`FOR UPDATE`) durante operaciones de membresía/roles para evitar carreras entre dos administradores.
- Validar nombre no vacío y límite de 60 caracteres.
- Rechazar IDs nulos, duplicados, el propio actor en la lista de invitados y cuentas inexistentes.
- Solo añadir usuarios con relación de contacto aceptada en ambas direcciones en `vanluc_contacts`.
- Creador es el primer administrador. Miembros añadidos reciben `member`.
- Solo admin puede añadir, renombrar o retirar miembros.
- No permitir retirar/sacar al último administrador. La salida del único administrador debe transferir el rol en la misma transacción o rechazarse con mensaje claro.
- Un miembro solo puede abandonar su propio grupo.
- Un no miembro no puede leer participantes, metadatos privados ni mensajes.
- No ofrecer borrado global del grupo en este MVP.
- Definir un máximo de participantes de MVP antes de ejecutar; propuesta inicial para revisión: 50 miembros, incluido el creador.

## 4. RLS, privilegios y SECURITY DEFINER

La tabla de roles debe tener RLS habilitado y ninguna política de lectura/escritura directa para el cliente en esta fase. Las lecturas y escrituras pasan por RPC estrechas que verifican la sesión y membresía.

Cada RPC privilegiada debe:
1. Ser `SECURITY DEFINER` solo si es necesario para operar la tabla protegida.
2. Fijar `search_path = ''` o un esquema seguro explícito y calificar todos los objetos (`public.*`, `auth.uid()`).
3. Validar autorización dentro del cuerpo, no confiar en controles de interfaz.
4. Revocar EXECUTE a `PUBLIC` y `anon`; otorgarlo solo a `authenticated` cuando corresponda.
5. Evitar devolver correo, teléfono, tokens, claves o datos de perfil no necesarios.
6. Tener pruebas negativas para llamadas directas no autorizadas.

### Advertencia de seguridad del proyecto compartido

El Security Advisor consultado el 13-12-2026 registró advertencias para funciones `SECURITY DEFINER` ejecutables por roles anónimos y autenticados, además de protección contra contraseñas filtradas desactivada y una tabla con RLS sin políticas. Esas alertas abarcan objetos de Yootushii/VANLUC y no se deben corregir con un REVOKE masivo ni con cambios globales automáticos. Antes de cualquier ajuste, revisar individualmente definición, dependencias, cliente que la invoca y comportamiento con dos cuentas. La configuración de Auth requiere revisión aparte; no se cambia en esta migración.

## 5. Lectura y sincronización

- Mantener `vanluc_list_my_conversations()` sin cambios para no romper chats directos ni el código de llamadas que depende de la conversación.
- Usar `vanluc_list_my_groups()` y `vanluc_get_group_details()` como contratos nuevos.
- No publicar directamente toda la tabla de membresías en Realtime: la política actual permite leer solo la propia membresía.
- Mantener el canal Realtime de mensajes sujeto a membresía.
- Para cambios de nombre, miembros y roles, diseñar un mecanismo de notificación privado que no exponga eventos a no miembros. No dar por resuelta la sincronización con solo añadir una tabla a `supabase_realtime`.
- Antes de habilitar la interfaz, probar creación, incorporación, retirada, transferencia de admin y actualización en dispositivos distintos. El mecanismo final de notificación debe quedar especificado y probado en la migración ejecutable.

## 6. Orden de implementación

**Fase A — preparación, sin backend**
- Reconfirmar columnas, constraints, índices, políticas, grants, ownership, triggers y publicación Realtime justo antes de generar SQL final.
- Revisar todos los consumidores de las RPC existentes y los objetos compartidos con VANLUC.
- Diseñar las RPC y pruebas con cuentas de prueba.

**Fase B — migración aislada**
- Aplicar primero en un proyecto/entorno de prueba separado o con autorización explícita y ventana de mantenimiento para el proyecto compartido.
- Crear tabla de roles, índices, RLS y RPC nuevas.
- No modificar ni reemplazar RPC directas existentes.
- Ejecutar pruebas positivas y negativas, y regresión de VANLUC.

**Fase C — aplicación**
- Implementar adaptador de grupos y UI detrás de una comprobación de disponibilidad.
- No mostrar controles de admin a miembros normales.
- Estados vacíos, carga, error, offline y permisos denegados deben ser elegantes; nunca pantalla blanca.
- Activar pestaña Grupos solo tras pruebas entre dos o más cuentas y dispositivos.

## 7. Plan de reversión

La reversión debe ser conservadora porque los grupos creados pueden contener mensajes reales:

1. Desactivar la entrada de Grupos en la interfaz y detener nuevas operaciones de escritura.
2. Revocar EXECUTE de las RPC nuevas si se detecta un fallo, conservando datos.
3. Mantener la tabla de roles y membresías mientras existan grupos creados; no borrar grupos ni mensajes.
4. Corregir hacia adelante o preparar una migración compensatoria tras revisar dependencias.
5. Eliminar RPC/tabla únicamente si se demuestra que no hay datos de usuarios dependientes y existe autorización expresa.

No usar `DROP ... CASCADE`, no truncar tablas y no revertir con pérdida de mensajes.

## 8. Criterios de aceptación antes de producción

- Dos o más cuentas crean y ven el mismo grupo desde dispositivos distintos.
- El historial y los mensajes nuevos son visibles solo para miembros.
- Los cambios de título y miembros se sincronizan de forma segura.
- Un miembro no puede elevar su rol ni administrar mediante llamadas RPC directas.
- Un no miembro no puede enumerar participantes ni leer mensajes.
- Solo contactos aceptados pueden añadirse.
- La salida/retirada del último admin se maneja sin dejar grupo huérfano.
- Chats directos, solicitudes, archivos, llamadas y VANLUC MUSIC superan regresión.
- No hay nuevos hallazgos de seguridad atribuibles a la migración.

## 9. Límites de esta propuesta

Este archivo es documentación de arquitectura, no una migración SQL. No se ha ejecutado SQL, no se han creado tablas ni RPC, no se han modificado RLS, Auth, Storage, Realtime, datos ni ajustes del proyecto. El backend continúa compartido con VANLUC MUSIC; cualquier cambio real requiere autorización específica después de revisar el SQL final y su impacto.
