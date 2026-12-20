# YootushiiApp · Notificaciones Web Push

## Componentes activos
- `yootushii-notifications.js`: centro de notificaciones dentro de la app, contador de pendientes e historial.
- `service-worker.js`: recibe avisos push y muestra notificaciones de mensajes, solicitudes y llamadas.
- `public.yootushii_notifications`: historial privado de notificaciones con RLS.
- `public.yootushii_push_subscriptions`: endpoints cifrados por dispositivo con RLS.
- `yootushii-push-config`: entrega la clave pública VAPID a una sesión autenticada.
- `yootushii-send-event-push`: envía push de mensajes y solicitudes después de validar el evento.
- `yootushii-send-call-push`: envía push de llamadas después de validar la membresía y la oferta.

## Secretos pendientes de configurar
En Supabase Dashboard → Edge Functions → Secrets, proyecto YootushiiApp, agrega:
- `YOOTUSHII_VAPID_PRIVATE_KEY`: clave privada VAPID generada para esta aplicación. No guardarla en GitHub ni en código del navegador.
- `YOOTUSHII_VAPID_SUBJECT`: `https://diegoalbertodecastromedina-creator.github.io/YootushiiApp/`

La clave pública VAPID está en las tres funciones y en el cliente. La privada debe ser la pareja exacta de esa clave pública.

## Activación en cada dispositivo
1. Abrir YootushiiApp desde Chrome actualizado e iniciar sesión.
2. Abrir la campana de notificaciones y pulsar «Activar avisos».
3. Aceptar el permiso del navegador.
4. Confirmar que el dispositivo quedó registrado en `yootushii_push_subscriptions`.
5. En Android, instalar YootushiiApp en la pantalla de inicio para una experiencia PWA más consistente.

## Cobertura
- Mensajes y solicitudes: notificación persistente en el centro, actualización en tiempo real mientras la app está abierta y push al dispositivo cuando el secreto VAPID esté configurado.
- Llamadas de voz y vídeo: señalización persistente, centro de notificaciones y push entrante al dispositivo cuando el secreto VAPID esté configurado.
- Las notificaciones de llamada permiten abrir la aplicación y aceptar/rechazar; el sistema operativo aún requiere que el usuario acepte y conceda cámara/micrófono.

## Límites
Web Push depende del navegador, de los permisos de notificación y de las políticas de batería/datos en segundo plano de Android. No puede garantizar avisos si el usuario fuerza la detención de la app o revoca permisos.
