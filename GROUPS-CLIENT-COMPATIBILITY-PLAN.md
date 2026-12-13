# YootushiiApp — plan de compatibilidad entre chats directos y Grupos

**Estado: análisis de código en `main` + propuesta. No modifica la aplicación ni Supabase.**
**Base de código revisada:** `5d802f9ea9ed3037d7a6b25d4d60b06733b4b59d`.
**Rama de documentación:** `design/groups-migration-proposal`.

## 1. Consumidor real localizado

La búsqueda global del conector no devolvió resultados, por lo que se inspeccionó directamente `legacy-extraction/chat-runtime.js`.

Hallazgos verificables:

- `chatLoadConversations()` invoca `supabaseClient.rpc("vanluc_list_my_conversations")` (alrededor de las líneas 634–650).
- La función dibuja cada fila como un contacto individual usando `item.other_name` y abre la conversación con `chatOpenConversation(item.conversation_id, item.other_name)`.
- **La propia `chatOpenConversation()` también invoca `vanluc_get_chat_peer(p_conversation_id)`** para resolver el perfil/foto del interlocutor al abrir la conversación. Por tanto, no es seguro enviarle una fila de grupo aunque todavía no se pulse el botón de llamada: la apertura misma presupone un único peer.
- La carga se vuelve a ejecutar al entrar a Chats, tras aceptar una solicitud, al iniciar un chat y al enviar mensajes/archivos.
- La llamada de audio/vídeo obtiene el interlocutor mediante `vanluc_get_chat_peer(p_conversation_id)`; la recepción de una llamada también valida el interlocutor con esa RPC.
- La navegación inferior de `chat.html` muestra actualmente el botón **Grupos deshabilitado**. No hay todavía una pantalla de grupos integrada en esta rama.

**Impacto:** el listado actual tiene contrato de chat uno-a-uno. No debe convertirse en una lista mixta ni debe pasarse una conversación grupal al flujo de llamadas directas.

## 2. Contrato de transición recomendado

1. Mantener `vanluc_list_my_conversations()` intacta: firma, retorno y comportamiento.
2. Crear una RPC independiente `vanluc_list_my_direct_conversations()`, con el mismo contrato de salida necesario para el cliente actual, pero filtrando explícitamente `vanluc_conversations.is_group = false`.
3. Crear/usar `vanluc_list_my_groups()` como fuente exclusiva del listado de grupos, con `conversation_id`, título, último mensaje y rol propio; los detalles de participantes se obtienen mediante una RPC autorizada separada.
4. En una versión coordinada del cliente, cambiar únicamente `chatLoadConversations()` para consumir la RPC nueva de directos. No implementar fallback silencioso a `vanluc_list_my_conversations()`: si la RPC nueva aún no existe, mostrar un estado de actualización/servicio temporal y mantener desactivada la entrada a Grupos, en vez de mezclar grupos en la lista directa.
5. El botón Grupos permanece deshabilitado hasta que existan y se verifiquen las RPC, RLS y la pantalla completa.
6. Las llamadas siguen siendo exclusivas de chats directos durante este MVP. La UI de grupo no debe reutilizar `chatOpenConversation()` ni invocar `vanluc_get_chat_peer` con un grupo, porque el método de apertura actual ya busca un único interlocutor. Los grupos necesitan su propio método de apertura, su propia carga de mensajes y su propia gestión de participantes; las llamadas grupales requieren diseño WebRTC/señalización separado y pruebas posteriores.

## 3. Condiciones de seguridad para la nueva RPC de directos

- Derivar al usuario exclusivamente de `auth.uid()`.
- Devolver solo conversaciones en las que el usuario autenticado sea miembro y `is_group = false`.
- Conservar nombres/campos que el runtime actual consume; no devolver teléfonos, correos ni metadatos innecesarios.
- Definir explícitamente `SECURITY INVOKER` o `SECURITY DEFINER` según los permisos efectivos que se confirmen. Si se necesita privilegio elevado, usar `search_path = ''`, referencias totalmente calificadas, autorización interna y ACL explícitas para `authenticated`; nunca habilitar ejecución anónima.
- Probar con dos miembros de un chat directo, un grupo, un usuario no miembro y una sesión no autenticada.
- La RPC de grupos debe aplicar el mismo estándar, pero limitar los resultados a membresías de grupo.

No se debe generar SQL definitivo hasta volver a verificar definiciones, dependencias, ownership y grants en el proyecto compartido.

## 4. Realtime y llamadas

La tabla de mensajes ya alimenta los eventos del chat; la pantalla activa se suscribe a mensajes filtrados por `conversation_id`. No se debe asumir que publicar membresías o conversaciones en Realtime garantiza autorización privada. Los cambios de título/participantes requieren un canal de notificación autorizado y probado; mientras tanto, se puede refrescar el resumen al volver a primer plano.

Las llamadas actuales son peer-to-peer de una conversación directa. Mantener intactos `vanluc_get_chat_peer`, `vanluc_call_signals` y el flujo WebRTC de directos en esta fase. Añadir grupos no debe cambiar la forma de resolver interlocutores en llamadas.

## 4A. Reutilización segura del motor de mensajes (inspección adicional)

Se revisó el runtime actual en `legacy-extraction/chat-runtime.js`:

- `chatLoadMessages(conversationId)` consulta `vanluc_messages` por `conversation_id`, verifica que la conversación siga activa antes de pintar el resultado y no busca un interlocutor. Puede servir como base compartida después de revisar sus estados y carreras.
- `chatSendTextMessage()` inserta `conversation_id`, `sender_id` y `body`; tampoco necesita un peer único. El envío podría reutilizarse para grupos si la autorización de INSERT/RLS confirma que cualquier miembro actual puede enviar en grupos.
- La suscripción Realtime escucha INSERT en `vanluc_messages` filtrado por `conversation_id`; el patrón es reutilizable, pero debe probarse con tres cuentas y revocación de membresía.
- `chatRenderMessage()` distingue mensajes propios y ajenos, pero no presenta el nombre/foto del remitente en cada mensaje. En grupos se necesita enriquecer la presentación con identidad del remitente, sin confiar en nombres enviados por el cliente: cargar perfiles de miembros mediante una RPC autorizada y asociarlos a `sender_id`.
- La carga multimedia obtiene URLs firmadas desde el bucket `vanluc-chat-media`. Antes de habilitar adjuntos en grupos hay que verificar las políticas de Storage para miembros actuales, no-miembros y miembros retirados. No se debe asumir que la política existente permite compartir archivos en grupos ni ampliar permisos sin revisión.

**Decisión de arquitectura:** reutilizar las piezas genéricas de consulta/envío solo después de probarlas con membresía grupal; construir una apertura de grupo separada de `chatOpenConversation()`, con título, lista de miembros, identidad del remitente y sin controles de llamada directa. No duplicar el motor entero si se puede aislar la resolución de peer y los controles específicos de grupo.

## 5. Orden seguro de entrega

**A. Backend (solo después de autorización específica):** SQL revisado; tabla auxiliar de roles; RPC de grupos; RPC de directos; políticas y ACL mínimas; pruebas negativas y positivas.

**B. Cliente (después de que el backend esté desplegado y verificado):** adaptador de grupos; nueva llamada de listado directo; lista y detalle de grupo; controles de admin; estados de carga/error/vacío; actualización segura de miembros.

**C. Activación:** habilitar la pestaña solo después de probar con dos cuentas miembros y una cuenta no miembro en dos dispositivos, además de regresión de chats directos, multimedia, llamadas y VANLUC MUSIC.

## 6. Pruebas de aceptación específicas de compatibilidad

- Una conversación directa aparece una sola vez en Chats.
- Un grupo no aparece en Chats, aunque tenga dos miembros o más.
- Un grupo aparece únicamente en Grupos para sus miembros.
- Una cuenta no miembro no puede enumerar ni abrir el grupo.
- Un mensaje de grupo no se presenta como mensaje de un contacto directo.
- Las llamadas directas continúan encontrando el peer correcto.
- Un grupo no puede iniciar ni recibir una llamada mediante el flujo directo.
- El listado anterior sigue disponible sin cambios para cualquier consumidor legado que aún dependa de él.
- Ningún cambio de este plan requiere alterar las RPC actuales ni las tablas de VANLUC.

## 7. Límite

Este documento es un plan de compatibilidad. No contiene SQL ejecutable, no cambia archivos de la aplicación, no activa el botón Grupos y no modifica Supabase, Auth, RLS, Storage, Realtime ni datos.

## 4B. Verificación de Storage para archivos de grupo (solo lectura)

Se consultaron los metadatos reales de Supabase el 13-12-2026. El bucket `vanluc-chat-media` existe y tiene `public = false` (privado). Las políticas observadas para `storage.objects` son:

- **SELECT — lectura por miembro:** exige `bucket_id = 'vanluc-chat-media'` y una fila en `vanluc_conversation_members` cuyo `conversation_id` coincida con el segundo segmento de la ruta y cuyo `user_id = auth.uid()`.
- **INSERT — carga por miembro:** exige el bucket correcto, que el primer segmento de la ruta sea el UUID del usuario autenticado y que el segundo segmento corresponda a una conversación de la que sea miembro.
- **DELETE — propietario:** exige que el primer segmento de la ruta sea el UUID del usuario autenticado.

El runtime actual construye la ruta como `<user_id>/<conversation_id>/<uuid>.<ext>`, por lo que coincide con el formato que las políticas verifican. Al cargar, el cliente inserta después el mensaje; si falla esa inserción, intenta retirar el objeto recién cargado. La lectura del mensaje crea una URL firmada con duración de 3600 segundos.

**Conclusión limitada:** las políticas actuales parecen compatibles con adjuntos en grupos sin hacer público el bucket ni ampliar permisos, porque verifican membresía por `conversation_id` y no exigen que la conversación tenga exactamente dos miembros. Esto es una lectura estática de políticas, no una prueba de ejecución con JWT ni una garantía de extremo a extremo.

**Riesgo de revocación:** al retirar a un miembro, la política debería impedirle generar nuevas URLs firmadas mediante Storage una vez que su membresía desaparezca. Sin embargo, una URL firmada emitida antes de retirarlo es un enlace portador y puede seguir funcionando hasta que expire (el runtime actual solicita 3600 segundos). La prueba de revocación debe contemplar ese intervalo; no prometer revocación instantánea de enlaces ya emitidos. Evaluar una duración menor antes de activar grupos, sin cambiarla todavía.

No se cambiaron políticas, bucket, archivos ni permisos. La autorización efectiva sigue pendiente de pruebas aisladas con miembro, no-miembro y miembro retirado.
