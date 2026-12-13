# Integración de chat YootushiiApp (rama de pruebas)

Esta rama incorpora una página aislada para conectar el runtime recuperado con una sesión Supabase ya existente.

- chat.html monta el HTML del chat extraído y sus estilos.
- yootushii-chat-bootstrap.js recupera la sesión persistida del mismo proyecto Supabase y expone los tres contratos que el runtime heredado espera: supabaseClient, currentSession y openAuth.
- No crea usuarios, no ejecuta SQL, no cambia RLS, no modifica Storage ni altera la app de VANLUC.
- Si no existe sesión, el chat permanece bloqueado y muestra el acceso.
- La página se mantiene en una rama de pruebas; no se añade al menú público ni se publica en producción todavía.

## Pendientes antes de integrar

1. Revisión de todas las dependencias DOM y eventos del runtime.
2. Rebranding completo de avisos y llamadas sin cambiar los prefijos de datos vanluc_* ni los formatos de mensajes existentes.
3. Pruebas con dos cuentas reales: búsqueda, solicitud/aceptación de contacto, conversación, envío y recepción Realtime.
4. Pruebas de permisos y cargas multimedia; llamadas quedan separadas hasta validar señalización, TURN y cifrado de medios.
5. Integración con el flujo telefónico cuando el proveedor SMS esté configurado y probado.


## Avance adicional: acceso telefónico y marca

- La pantalla de acceso ahora prioriza el número celular y permite solicitar/verificar OTP SMS para iniciar sesión o crear cuenta.
- Se conserva el acceso por correo como alternativa para cuentas existentes.
- El flujo telefónico reutiliza el mismo cliente Supabase y el adaptador existente; no crea otro proyecto ni cambia UUIDs.
- El proveedor SMS y las plantillas/ajustes de Auth no se han modificado. El envío real de SMS sigue pendiente de validación en el proyecto.
- La interfaz y los avisos del chat se adaptaron a YootushiiApp; se conservan los protocolos y objetos backend heredados `vanluc_*` y los marcadores de mensajes para mantener compatibilidad.
- La clave de preferencias visuales del chat ahora es propia de YootushiiApp.
- CI verificado en commit `eb632e12c3853bdf5814df59b61edab4d36d7c12`: sintaxis y pruebas de contrato superadas.
