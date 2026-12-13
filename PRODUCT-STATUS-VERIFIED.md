# YootushiiApp — estado técnico verificado

Fecha de revisión: 13 de diciembre de 2026
Rama de referencia: `main`
Commit revisado: `f9aee12335c384a6d5ec4f9cf8b0e64fe345025e`

Este documento separa lo que existe en el repositorio, lo que fue observado directamente en el proyecto Supabase compartido y lo que aún necesita pruebas de aceptación. La presencia de código o de objetos backend no equivale por sí sola a una función validada de extremo a extremo.

## 1. Backend compartido: hallazgos confirmados

La auditoría de solo lectura registrada en [SUPABASE-LIVE-AUDIT.md](./legacy-extraction/SUPABASE-LIVE-AUDIT.md) inspeccionó el proyecto Supabase existente de VANLUC MUSIC. Confirmó la presencia de:

- RPCs de perfiles, identificadores, contactos y conversaciones, incluida `vanluc_get_chat_peer(p_conversation_id uuid)`.
- Tablas de conversaciones, miembros, mensajes, contactos, solicitudes e identificadores.
- La tabla `public.vanluc_call_signals`, incluida en la publicación Realtime.
- Políticas RLS para las tablas inspeccionadas y políticas del bucket privado `vanluc-chat-media`.
- Un trigger de creación de perfil asociado al registro en Auth.

La inspección fue de solo lectura: no cambió esquema, datos, políticas, credenciales ni ajustes. No es una certificación completa de seguridad ni una prueba de funcionamiento entre dispositivos.

## 2. Mensajería y contactos

El repositorio contiene scripts históricos/versionados para:
- `legacy-extraction/supabase/vanluc-chat-v1.sql`: conversaciones directas, miembros, mensajes, RLS y funciones de búsqueda/listado/inicio de chat.
- `legacy-extraction/supabase/vanluc-social-contacts-v1.sql`: identificadores, solicitudes, aceptación/rechazo y lista de contactos.
- `legacy-extraction/supabase/vanluc-chat-media-v1.sql`: bucket privado y políticas de Storage.

El SQL de conversaciones define `is_group` y `title`, pero los scripts inspeccionados no definen una operación completa para crear grupos, administrar miembros, roles, invitaciones o salida del grupo. No debe confundirse la capacidad de representar una conversación grupal en el esquema con una experiencia de grupos terminada.

El runtime incluye búsqueda de personas, solicitudes, contactos, lista de conversaciones y envío/recepción de mensajes. La validación real de dos cuentas sigue siendo criterio de aceptación; no se infiere solo de la presencia de estos componentes.

## 3. Llamadas de voz y videollamadas

El runtime implementa una ruta WebRTC para permisos de cámara/micrófono, oferta/respuesta, candidatos ICE, aceptar/rechazar y finalizar llamadas. La auditoría Supabase confirma que la RPC `vanluc_get_chat_peer`, la tabla `vanluc_call_signals`, Realtime y políticas de señalización existen en el backend activo.

Pendiente antes de declarar llamadas listas:
- Prueba de llamada de voz y videollamada entre dos cuentas y dispositivos.
- Pruebas en redes distintas, incluyendo datos móviles y Wi-Fi.
- Verificar recuperación ante desconexión, permisos denegados y llamadas simultáneas.
- Verificar disponibilidad de TURN. El runtime declara servidores STUN, pero la auditoría no certifica un relay TURN; ciertas redes pueden necesitarlo.

Por tanto, las dependencias backend sí existen en el proyecto inspeccionado, pero la calidad y disponibilidad extremo a extremo todavía no están certificadas.

## 4. Grupos y Novedades

### Grupos
Existe una base de datos de conversaciones que contempla `is_group` y `title`. Falta implementar y validar el ciclo de vida completo: crear grupo, elegir participantes, administrar miembros y permisos, actualizar detalles y operar la conversación grupal desde la interfaz.

### Novedades
No se encontró en los scripts inspeccionados una implementación de estados/historias con expiración, audiencia, almacenamiento de medios, visualización y controles de privacidad. Esta función requiere diseño de datos, políticas RLS, almacenamiento y experiencia de usuario propios. No se debe simular con datos locales si se espera sincronización entre dispositivos.

## 5. Privacidad y seguridad

La auditoría viva anotó advertencias del Security Advisor: funciones `SECURITY DEFINER` con permisos que requieren revisión individual y protección de contraseñas filtradas desactivada. No se modificaron automáticamente. Cualquier ajuste debe evaluar dependencias de VANLUC MUSIC y YootushiiApp conjuntamente.

No volver a ejecutar los SQL históricos como si fueran migraciones nuevas sin comparar antes el estado real. No exponer claves privilegiadas en cliente ni ampliar políticas RLS para ocultar fallos de integración.

## 6. Próximos pasos técnicos

1. Ejecutar pruebas de aceptación con dos cuentas para contactos, conversaciones, mensajes y adjuntos.
2. Probar llamadas en dos dispositivos y redes distintas; mantenerlas claramente condicionadas hasta completar las pruebas.
3. Diseñar una migración de grupos solo después de especificar permisos y ciclo de vida completos; revisar el esquema vivo primero.
4. Diseñar Novedades como módulo independiente con expiración, audiencias, medios y políticas de acceso.
5. Mantener la identidad Auth, UUID y objetos `vanluc_*` existentes mientras el backend sea compartido.
6. Actualizar el estado de cada función solo con evidencia de pruebas, no por la mera existencia de código.

## 7. Límite de esta revisión

Esta revisión se basa en el código versionado y en el informe de inspección Supabase de solo lectura fechado el 13 de diciembre de 2026. No ejecuta cambios en Supabase, no prueba dispositivos físicos y no declara terminada ninguna función que aún requiera aceptación de extremo a extremo.
