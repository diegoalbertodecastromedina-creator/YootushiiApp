# YootushiiApp — diseño de vinculación multidispositivo y seguridad

Estado: especificación de implementación; **no es una certificación ni una función ya desplegada**.

## Vinculación de YootushiiWeb mediante QR

1. Un navegador solicita una sesión de vinculación al servidor y recibe un identificador público de transacción.
2. El servidor genera un secreto aleatorio criptográficamente seguro (mínimo 256 bits), guarda únicamente su hash y fija una caducidad breve (objetivo: 60–120 segundos).
3. El QR codifica únicamente un URI de vinculación con el identificador y el secreto efímero. No incluye teléfono, contraseña, mensajes, tokens de sesión ni claves privadas.
4. La aplicación móvil autenticada escanea el QR y obtiene del servidor los datos del navegador (nombre del dispositivo, navegador y ubicación aproximada solo si está disponible).
5. La aplicación muestra una confirmación clara al usuario. No se autoriza automáticamente al escanear.
6. Al aprobar, el móvil prueba posesión de la transacción y el servidor consume el secreto de forma atómica y de un solo uso.
7. El navegador genera sus propias claves de dispositivo. La aplicación móvil autoriza ese dispositivo y establece una sesión independiente, revocable.
8. El secreto y la transacción se invalidan tras uso, expiración, rechazo o demasiados intentos.

Controles adicionales: TLS, límites de frecuencia por IP/cuenta/transacción, protección CSRF/origin, comparación de origen, auditoría sin registrar secretos, notificación de nuevo dispositivo, lista de sesiones activas y revocación remota. El QR no debe ser una sesión bearer de larga duración.

## Cifrado de extremo a extremo

- No diseñar criptografía propia. Adoptar un protocolo auditado y una implementación mantenida con soporte multiplataforma y multidispositivo.
- Establecer identidad criptográfica por dispositivo, intercambio autenticado de claves, rotación y revocación.
- Mensajes: cifrado autenticado, claves por conversación y evolución/rotación de claves según el protocolo elegido.
- Archivos: cifrar localmente antes de subir; almacenar ciphertext; entregar claves solo a participantes autorizados.
- Llamadas: WebRTC con DTLS-SRTP protege transporte; para grupos o relays se requiere una capa E2EE de medios (por ejemplo, SFrame o un protocolo compatible), con gestión de claves independiente.
- Señalización, notificaciones y metadatos deben minimizar contenido sensible.
- Las copias de seguridad deben ser cifradas con claves controladas por el usuario y una recuperación claramente explicada.
- TURN relay, registros y telemetría no deben poder descifrar contenido.

## Reglas de no-regresión

- No modificar VANLUC MUSIC ni renombrar tablas RPC existentes mientras comparten Supabase.
- Mantener el UUID Auth existente. Vincular teléfonos a cuentas antiguas mediante el flujo autenticado de cambio de teléfono y OTP; nunca crear cuentas duplicadas por una migración ciega.
- No habilitar interfaz telefónica hasta configurar un proveedor SMS, límites de gasto, anti-abuso y pruebas de entrega.
- No declarar E2EE hasta pasar pruebas de interoperabilidad, multi-dispositivo, revocación, recuperación, análisis de tráfico y auditoría externa.
