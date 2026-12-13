# YootushiiApp — diseño técnico de interfaz para Grupos

**Estado: especificación de diseño; no implementada.**  
**Rama:** `design/groups-migration-proposal`  
**Base de interfaz revisada:** `chat.html` y `legacy-extraction/chat-section.html` en `main`.  
**Alcance:** experiencia de grupos en el cliente, sin cambios de backend, autenticación, RLS, Storage, Realtime ni navegación activa.

## 1. Decisión de arquitectura de interfaz

Grupos será una sección propia, hermana de Chats, no una categoría añadida al listado actual de conversaciones directas.

Motivo: `chatLoadConversations()` presenta cada fila como una persona y `chatOpenConversation()` llama a `vanluc_get_chat_peer()`. Reutilizar ese flujo para un grupo supondría que existe un único interlocutor y podría activar supuestos incorrectos de llamadas uno-a-uno.

La interfaz debe tener un controlador de navegación independiente y un estado de conversación explícito:
- `view = "direct-list"`
- `view = "group-list"`
- `view = "direct-chat"`
- `view = "group-chat"`
- `view = "group-create"`
- `view = "group-details"`

La transición entre vistas debe limpiar suscripciones, participantes, datos de encabezado, estados de carga y cualquier selección anterior antes de abrir la siguiente vista. Un token/identificador de vista debe impedir que respuestas tardías de una consulta anterior pinten datos en la pantalla actual.

## 2. Navegación inferior

- Mantener Chats como acceso a conversaciones individuales.
- Convertir Grupos en acceso a la lista independiente de grupos solo cuando las RPC y las pruebas estén aprobadas.
- Mientras la función no esté lista, conservar Grupos deshabilitado y anunciar accesiblemente que aún no está disponible. No mostrar una lista simulada ni datos ficticios.
- El cambio de sección no debe reiniciar la sesión ni alterar la navegación de llamadas directas.

## 3. Lista de grupos

Cada fila debe mostrar:
- Imagen del grupo, si existe; de lo contrario, avatar geométrico discreto con iniciales.
- Nombre del grupo.
- Último mensaje disponible, con texto truncado y sin exponer contenido si la consulta no lo autoriza.
- Hora/fecha compacta.
- Indicador de mensajes no leídos solo cuando exista una fuente fiable para ese dato.

Acción primaria: abrir el grupo mediante un controlador nuevo, nunca mediante `chatOpenConversation()`.

Estados:
- Cargando: skeletons ligeros, sin bloquear toda la pantalla.
- Vacío: explicación breve y botón “Crear grupo”.
- Error: mensaje claro y acción “Reintentar”.
- Sin conexión: mostrar el último estado disponible solo si se implementa caché segura; de lo contrario, informar que no se pudo actualizar.
- Sin grupos: no inventar participantes, conversaciones ni actividad.

## 4. Crear grupo

Flujo propuesto en pasos cortos:
1. Nombre del grupo (2–60 caracteres según regla provisional del backend; confirmar antes de implementación).
2. Seleccionar contactos aceptados, con búsqueda y selección múltiple.
3. Resumen de nombre y participantes.
4. Confirmar creación.

Reglas de interfaz:
- El creador aparece como administrador inicial.
- Solo se permite seleccionar contactos aceptados que devuelva la fuente autorizada.
- No permitir seleccionarse a sí mismo ni duplicar miembros.
- Mostrar el total de participantes antes de confirmar.
- El máximo de 50 participantes sigue siendo provisional y no debe fijarse en la UI hasta su aprobación.
- Deshabilitar el botón durante el envío y evitar doble creación.
- Si la operación falla, conservar la selección para que el usuario pueda corregir/reintentar sin crear un grupo parcial.

## 5. Conversación grupal

Encabezado:
- Botón volver.
- Avatar pequeño y elegante del grupo.
- Nombre del grupo.
- Subtítulo con número de participantes solo si proviene de datos autorizados.
- Menú de opciones del grupo.
- No mostrar botones de llamada de audio o vídeo en el MVP de grupos. Las llamadas existentes siguen siendo uno-a-uno.

Mensajes:
- Reutilizar la consulta por `conversation_id` solo después de pruebas de autorización.
- Cada mensaje ajeno debe mostrar identidad del remitente obtenida de datos autorizados asociados a `sender_id`; nunca aceptar un nombre enviado por el cliente como fuente de verdad.
- Mostrar el nombre una vez por bloque consecutivo del mismo remitente cuando sea posible, para no recargar la conversación.
- Mantener la alineación propia/ajena y el estilo actual de burbujas.
- Mantener paginación/limitación y protección contra respuestas tardías al cambiar de conversación.

Composición:
- Reutilizar controles de texto y adjuntos solo después de comprobar las políticas de mensajes y Storage con cuentas de prueba.
- Los adjuntos de grupo deben permanecer desactivados si la autorización real no ha sido validada.
- No reutilizar un estado de grabación o archivo de un chat directo al entrar a un grupo.

## 6. Detalles y administración

Pantalla independiente con:
- Nombre del grupo y participantes.
- Rol del usuario actual.
- Acciones visibles según rol: cambiar nombre, añadir participante, retirar participante, transferir administración y salir.
- Confirmación explícita antes de retirar a alguien, transferir administración o salir.
- Mensajes de error que expliquen si la acción fue rechazada por permisos o por una condición del grupo.
- El cliente oculta acciones no permitidas para mejorar la experiencia, pero el backend debe volver a validar cada permiso; ocultar botones nunca sustituye autorización.

Reglas reflejadas en la interfaz:
- Solo administrador actual ve acciones de gestión.
- Un miembro puede salir por sí mismo.
- El único administrador no puede salir sin transferir antes.
- No ofrecer eliminar el grupo ni borrar el historial en este MVP.
- Los roles y participantes se vuelven a consultar después de cada mutación; no confiar solo en estado local.

## 7. Identidad visual y accesibilidad

- Respetar la identidad aprobada: terracota `#D94E34`, amarillo sol `#F2A900`, azul `#0F4C81` y arena `#FAF3E3`.
- Mantener tipografía sobria, jerarquía clara, iconos lineales coherentes y avatares compactos.
- Evitar tarjetas pesadas, bordes diagonales o decoraciones que compitan con los mensajes.
- Áreas táctiles cómodas, foco visible, etiquetas accesibles y estados anunciados con `aria-live`.
- Respetar áreas seguras del teléfono y teclado virtual.
- En pantallas pequeñas, priorizar el contenido de conversación y mantener la navegación inferior estable.

## 8. Contratos de datos esperados por la UI

Listado: `conversation_id`, `title`, `my_role`, `participant_count`, `last_message`, `last_at`.

Detalles: metadatos del grupo y participantes autorizados con identificador estable, nombre visible, avatar y rol. No incluir correo ni teléfono si no son imprescindibles.

Mensajes: `id`, `conversation_id`, `sender_id`, `body`, `created_at`. La identidad del remitente debe resolverse desde perfiles autorizados; el cliente no puede inyectarla en el registro del mensaje.

La UI no debe depender de nombres de campos inferidos: implementar únicamente después de fijar y probar los contratos de RPC.

## 9. Pruebas de aceptación de cliente

- Entrar/salir de Chats y Grupos repetidamente sin mezclar listas.
- Abrir un chat directo y después un grupo; confirmar que no se llama a `vanluc_get_chat_peer()` desde el flujo de grupo.
- Abrir un grupo y después un chat directo; confirmar que no quedan título, avatar, miembros ni canales del grupo.
- Cambiar rápidamente entre dos grupos y verificar que ninguna respuesta tardía pinta mensajes del grupo anterior.
- Miembro, administrador, no-miembro y miembro retirado ven exactamente las acciones y datos permitidos.
- Un mensaje muestra la identidad correcta del remitente.
- Envío de texto y adjuntos se prueba con cuentas reales de ensayo y políticas activas; no habilitar adjuntos antes de superar las pruebas.
- Volver a primer plano, perder conexión y reconectar sin duplicar mensajes ni crear suscripciones repetidas.
- Verificar que llamadas directas, notificaciones y chats existentes continúan sin cambios.

## 10. Bloqueos antes de implementación

1. Aprobar y probar el backend de grupos en un proyecto aislado.
2. Confirmar contratos definitivos de RPC y permisos de lectura/escritura.
3. Validar identidad de remitentes, adjuntos y revocación de acceso.
4. Definir el comportamiento de no leídos y caché sin inventar datos.
5. Implementar el cliente en una rama separada y probar regresiones de chats directos.

**Resultado:** diseño documentado para guiar la futura interfaz. No se cambió ningún archivo de la aplicación en `main`, no se activó el botón Grupos y no se modificó Supabase.
