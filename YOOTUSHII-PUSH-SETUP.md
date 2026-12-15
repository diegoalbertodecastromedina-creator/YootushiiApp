# YootushiiApp · Activación de llamadas Web Push

La recepción de llamadas con la página en segundo plano usa el estándar Web Push del navegador. El trabajador de servicio solo gestiona notificaciones; no almacena en caché ni modifica archivos de VANLUC MUSIC.

## Componentes

- `service-worker.js`: recibe el evento push y muestra la notificación con acciones Contestar/Rechazar.
- `manifest.webmanifest`: permite instalar YootushiiApp como aplicación web.
- `public.yootushii_push_subscriptions`: almacena endpoints cifrados por dispositivo y pertenece exclusivamente a YootushiiApp.
- `yootushii-push-config`: entrega la clave pública VAPID a una sesión autenticada.
- `yootushii-send-call-push`: valida la sesión, la membresía de la conversación y la oferta de llamada antes de enviar la notificación.

## Secretos que faltan en Supabase

En el proyecto compartido, abre **Edge Functions → Secrets** y agrega estas dos variables con el prefijo exclusivo de YootushiiApp:

- `YOOTUSHII_VAPID_PRIVATE_KEY`: clave privada VAPID generada para YootushiiApp. Nunca debe ir en GitHub ni en código del navegador.
- `YOOTUSHII_VAPID_SUBJECT`: `https://diegoalbertodecastromedina.github.io/Y/`

La clave pública VAPID ya está incluida en los dos Edge Functions y no es secreta. La clave privada correspondiente debe coincidir con ella.

Después de guardar los secretos no es necesario volver a desplegar las funciones.

## Activación en cada teléfono

1. Abrir YootushiiApp desde Chrome actualizado y entrar a la cuenta.
2. Abrir la opción de notificaciones y pulsar **Activar**.
3. Aceptar el permiso del navegador.
4. Mantener la suscripción del dispositivo registrada. La tabla solo permite que cada usuario gestione sus propias suscripciones.
5. Instalar YootushiiApp en la pantalla de inicio para una experiencia más consistente en Android.

## Límites importantes

- Web Push puede entregar avisos con la página cerrada si el navegador/Android mantiene habilitado el servicio de notificaciones y el usuario no ha forzado la detención ni revocado permisos.
- El aviso abre YootushiiApp y recupera la oferta persistida; la llamada de voz/vídeo todavía requiere que la persona abra y acepte la llamada para obtener cámara y micrófono.
- Un navegador no puede garantizar una llamada entrante tipo aplicación nativa cuando el sistema operativo fuerza su detención, restringe datos en segundo plano o el usuario desactiva notificaciones.
- El envío push es asíncrono y no bloquea el inicio de la negociación WebRTC.
