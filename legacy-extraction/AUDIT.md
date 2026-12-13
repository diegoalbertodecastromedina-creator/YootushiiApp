# Auditoría técnica de la mensajería extraída

## Resultado de la comparación entre JavaScript y SQL disponibles

### Objetos que sí están definidos en los scripts extraídos
- Tablas: `vanluc_conversations`, `vanluc_conversation_members`, `vanluc_messages`, `vanluc_handles`, `vanluc_contacts`, `vanluc_contact_requests`.
- RPC: `vanluc_list_my_conversations`, `vanluc_list_my_contacts`, `vanluc_start_direct_chat`, `vanluc_get_my_handle`, `vanluc_set_handle`, `vanluc_list_contact_requests`, `vanluc_respond_contact_request`, `vanluc_find_people`, `vanluc_send_contact_request`.
- Storage: bucket privado `vanluc-chat-media`, con políticas de carga, lectura por miembros de conversación y borrado por propietario.
- Perfil: el runtime lee `public.profiles` para nombre visible y avatar; no incluye datos privados de autenticación en las búsquedas.

### Dependencias que el runtime utiliza pero que no aparecen en los SQL extraídos
1. Tabla `public.vanluc_call_signals`: usada para señalización de llamadas.
2. RPC `public.vanluc_get_chat_peer(p_conversation_id)`: usada para resolver el otro miembro de una conversación, tanto en chat como en llamadas.

**No crear estas estructuras por suposición.** Antes de diseñar una migración, revisar si existen en el proyecto Supabase actual y recuperar su definición real, políticas RLS, grants y publicación Realtime.

## Estado de llamadas
El JavaScript sí contiene lógica WebRTC para:
- obtener permisos de micrófono/cámara;
- crear RTCPeerConnection;
- intercambiar offer, answer e ICE;
- aceptar/rechazar llamadas, silenciar, apagar cámara, cambiar cámara y colgar.

Pero no se puede certificar que las llamadas funcionen extremo a extremo hasta verificar en Supabase la tabla de señalización, la RPC, sus políticas de seguridad y Realtime. El código usa servidores STUN públicos y no declara TURN; redes restrictivas pueden requerir TURN.

## Recomendación de migración segura
- Mantener intactas las tablas y funciones actuales con prefijo `vanluc_` mientras VANLUC y Yootushii comparten backend.
- No ejecutar nuevamente los SQL copiados: son documentación de procedencia, no una migración pendiente.
- No renombrar el bucket, tablas ni RPC todavía; eso rompería compatibilidad con VANLUC.
- Desacoplar la interfaz y el runtime de las variables globales de VANLUC mediante un adaptador explícito.
- Solo después de verificar el backend y probar con dos cuentas, decidir si Yootushii conservará el backend compartido o tendrá una base propia con migración de datos planificada.
