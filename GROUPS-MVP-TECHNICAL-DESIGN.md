# YootushiiApp — diseño técnico de Grupos (MVP)

Estado: propuesta técnica revisada contra el repositorio y la auditoría de Supabase del 13-12-2026. **No es una migración ejecutable ni activa funciones en producción.**

## Objetivo
Entregar conversaciones grupales reales para usuarios autenticados de YootushiiApp, reutilizando la identidad y las conversaciones existentes mientras el backend siga compartido con VANLUC MUSIC. No se aceptan grupos simulados en localStorage.

## Evidencia actual
- public.vanluc_conversations contempla is_group y title.
- public.vanluc_conversation_members relaciona conversación y usuario, con joined_at; el SQL versionado inspeccionado no define un rol de miembro.
- public.vanluc_messages condiciona lectura/escritura a la pertenencia a la conversación.
- La auditoría de solo lectura confirmó tablas y RLS en el proyecto Supabase compartido; no certificó operaciones grupales.
- El runtime llama vanluc_list_my_conversations y vanluc_start_direct_chat; la búsqueda del runtime no encontró operaciones de creación/administración de grupos.

## Alcance funcional MVP
1. Crear grupo con nombre obligatorio (1–60 caracteres) y al menos dos contactos aceptados además del creador; creación y membresías atómicas.
2. Abrir grupo: mostrar nombre, participantes y mensajes; reutilizar mensajes y Realtime existentes, sujetos a membresía.
3. Administrar: el administrador puede cambiar nombre y añadir contactos existentes; solo un administrador puede retirar participantes. No se puede retirar al último administrador.
4. Salir: cualquier miembro puede salir. Si sale el último administrador, debe transferir el rol o designar otro administrador en la misma transacción.
5. No ofrecer borrado global del grupo en el MVP: faltan reglas de retención y consentimiento.
6. Añadir únicamente contactos que ya aceptaron la relación. Sin enlaces públicos ni incorporación de usuarios arbitrarios.

## Diseño backend propuesto (pendiente de inspección de esquema y aprobación)

### Datos
- Mantener vanluc_conversations como entidad de conversación e is_group=true.
- Extender la membresía existente con un rol controlado (admin/member) o introducir tabla de roles vinculada a la membresía, según el esquema vivo completo. No aplicar ALTER hasta comprobar columnas, constraints, índices, policies, triggers y dependencias de VANLUC.
- El creador inicia como administrador. Cada miembro debe tener una membresía activa por conversación.
- No duplicar mensajes ni crear una segunda identidad.

### Operaciones transaccionales recomendadas
RPCs propuestas bajo el espacio vanluc_ mientras el backend sea compartido:
- vanluc_create_group(title, member_user_ids)
- vanluc_add_group_members(conversation_id, member_user_ids)
- vanluc_update_group_title(conversation_id, title)
- vanluc_remove_group_member(conversation_id, member_user_id)
- vanluc_leave_group(conversation_id)
- Ampliar vanluc_list_my_conversations() de forma compatible para devolver tipo, título y datos resumidos del grupo.

Los nombres y firmas son propuestas, no objetos confirmados. Todas las escrituras deben ser atómicas y validar auth.uid(), pertenencia actual, rol, is_group, contactos aceptados y límites. No confiar en IDs ni roles del cliente. No permitir auto-adición ni lectura por usuarios externos.

### Seguridad y compatibilidad
- Auditar esquema vivo antes de preparar migración final: columnas, constraints, índices, policies RLS, grants, funciones existentes, publicación Realtime y dependencias de VANLUC.
- No volver a ejecutar SQL históricos como migraciones.
- RPCs privilegiadas: search_path fijo, validar sesión/autorización en servidor, EXECUTE solo authenticated, sin exposición accidental a anon. Revisar cada SECURITY DEFINER con pruebas negativas.
- Mantener policies de mensajes basadas en membresía. Un miembro retirado no puede leer mensajes futuros ni consultar mensajes por API.
- Evaluar publicación Realtime de membresías sin activarla hasta revisar efectos compartidos.
- No cambiar Auth, perfiles, storage, llamadas, RLS global ni configuración de VANLUC en esta entrega.

## Experiencia de usuario
- Pestaña Grupos: grupos reales y estado vacío con acción “Crear grupo”.
- Flujo: nombre → elegir contactos → revisar participantes → crear.
- Pantalla: avatar/monograma, nombre, participantes, conversación y menú según rol.
- Mantener identidad visual aprobada.
- Incluir carga, desconexión, permisos insuficientes y errores recuperables; nunca pantalla en blanco.
- No habilitar la pestaña hasta integrar adaptador y backend y superar pruebas.

## Pruebas de aceptación obligatorias
1. Dos cuentas crean un grupo con un tercer contacto aceptado.
2. Los tres dispositivos ven el mismo grupo e historial tras volver a iniciar sesión.
3. Mensajes llegan en tiempo real solo a miembros.
4. Un miembro normal no puede renombrar, añadir ni retirar, ni siquiera llamando RPC directamente.
5. Un no miembro no puede leer conversación, miembros ni mensajes.
6. Un administrador añade un contacto aceptado y el nuevo miembro ve solo el historial permitido.
7. Un administrador retira a un miembro; pierde acceso y los demás siguen conversando.
8. La salida del administrador no deja al grupo sin administrador.
9. IDs ajenos, grupo inexistente, usuario repetido, contacto no aceptado y concurrencia fallan de forma segura.
10. Chats directos, mensajes, multimedia, llamadas y VANLUC MUSIC siguen funcionando.

## Secuencia de entrega
1. Completar inspección de esquema vivo y dependencias (solo lectura).
2. Preparar migración propuesta, idempotente y con rollback; no ejecutarla.
3. Implementar/probar RPCs y policies en entorno aislado o con autorización explícita para el proyecto compartido.
4. Integrar interfaz detrás de condición de disponibilidad.
5. Probar con dos cuentas/dispositivos y ejecutar regresión VANLUC.
6. Habilitar pestaña solo tras superar pruebas.

## Límite de esta entrega
Este documento no modifica Supabase ni implementa todavía grupos utilizables. Define el contrato para evitar desplegar una interfaz que aparente funcionar sin permisos y sincronización reales.
