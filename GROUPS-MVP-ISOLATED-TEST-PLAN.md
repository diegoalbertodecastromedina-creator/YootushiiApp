# YootushiiApp — plan de validación aislada para Grupos

**Estado: plan de pruebas; no ejecutado.**  
**PR:** #14 — `design/groups-migration-proposal`  
**Regla de protección:** no ejecutar estos borradores contra el proyecto compartido de producción con VANLUC MUSIC.

## 1. Corrección de consistencia incorporada

El contrato de administración ya contemplaba el caso «A crea un grupo con B». La primera versión del SQL pedía dos contactos adicionales, lo que exigía tres participantes y contradecía ese caso.

El borrador se alineó para aceptar **1–49 contactos adicionales**, es decir, **2–50 participantes contando al creador**. El máximo de 50 sigue siendo provisional y necesita aprobación del responsable del producto. Esta corrección solo modifica el archivo SQL de propuesta en GitHub; no crea objetos ni cambia datos en Supabase.

## 2. Preparación del entorno

1. Crear/usar un proyecto Supabase desechable separado del proyecto compartido. Confirmar el costo antes de crear cualquier recurso que pueda facturar.
2. Recrear únicamente el esquema mínimo necesario, con columnas, claves foráneas, RLS, políticas y funciones auxiliares equivalentes a las auditadas.
3. Verificar el owner efectivo de las funciones, `BYPASSRLS`, permisos de tablas y ACL. No asumir que una función nueva tendrá automáticamente el mismo owner que las funciones existentes.
4. Cargar datos ficticios, nunca datos personales o conversaciones reales.
5. Crear cuatro contextos de prueba: A (administrador/creador), B (miembro), C (no miembro inicialmente) y sesión anónima.
6. Ejecutar primero validación de sintaxis/compilación en el entorno desechable. Si falla, detenerse y corregir el borrador; no compensar con permisos amplios ni debilitando RLS.

## 3. Pruebas de creación y listado

- A crea grupo con B: éxito; A queda `admin`, B queda `member`.
- A intenta crear grupo sin participantes: rechazo.
- A intenta crear grupo con C no aceptado: rechazo completo, sin conversación ni membresías parciales.
- A intenta incluirse a sí mismo, un UUID nulo o IDs repetidos: rechazo.
- A intenta superar el máximo provisional: rechazo.
- A y B ven el grupo en el listado de Grupos; C y anónimo no reciben información.
- Un chat directo existente sigue apareciendo solo en Chats y no en Grupos.
- La RPC legada `vanluc_list_my_conversations()` conserva firma y comportamiento.

## 4. Pruebas de administración

- B puede consultar detalles, pero no renombrar, añadir, quitar ni transferir administración.
- A puede renombrar el grupo.
- A puede añadir un contacto aceptado; membresía y rol se crean juntos.
- Añadir un miembro ya existente, al propio A, a un no-contacto o a una lista con duplicados falla sin cambios parciales.
- Dos operaciones concurrentes de añadir no superan el límite de participantes.
- A no puede quitar al creador ni a un administrador.
- A transfiere administración a B: B queda como único administrador y A como miembro.
- Una transferencia concurrente o un estado previo con cero/múltiples administradores se rechaza de forma segura.
- El único administrador no puede salir hasta transferir el cargo.
- Un miembro puede salir; solo desaparecen su membresía y su fila de rol. La conversación y el historial permanecen.

## 5. Pruebas de aislamiento y regresión

- C y anónimo no pueden leer detalles, participantes ni mensajes del grupo.
- Un miembro eliminado no recupera acceso al reconectar o renovar sesión.
- Mensajes e historial no se eliminan al quitar o salir un miembro.
- Los chats directos, envío de archivos y llamadas uno-a-uno continúan funcionando.
- Ningún grupo se envía a `vanluc_get_chat_peer()` ni al flujo de llamadas directas.
- Realtime no transporta contenido privado; una señal de actualización fallida no impide consultar el estado autorizado por RPC.
- Comprobar ACL de cada RPC: ejecución denegada a `PUBLIC/anon` y permitida a `authenticated`, junto con pruebas reales usando JWT, no solo consultas de privilegios.

## 5A. Pruebas adicionales del cliente de grupos

- Los mensajes de grupo muestran el nombre/identidad correcta del remitente a partir de `sender_id`; el cliente no puede falsificar el nombre mostrado.
- Un miembro actual puede consultar y enviar mensajes; un no-miembro y un miembro retirado no pueden leer ni insertar mensajes.
- Realtime entrega nuevos mensajes a los miembros autorizados; al retirar a un usuario, probar la sesión ya abierta y la reconexión/renovación.
- En adjuntos, comprobar lectura y carga en `vanluc-chat-media` para miembro actual, no-miembro y miembro retirado. Si Storage no autoriza grupos correctamente, mantener adjuntos de grupo desactivados; no abrir el bucket ni ampliar políticas de forma general.
- Verificar el formato de ruta `<user_id>/<conversation_id>/<archivo>`: la política actual de INSERT comprueba el primer segmento contra `auth.uid()` y el segundo contra una membresía vigente; SELECT comprueba la membresía usando el segundo segmento. Confirmar estas condiciones con JWT reales, no solo inspección de políticas.
- Probar un archivo de grupo con URL firmada ya emitida antes de retirar al miembro: la política evita nuevas autorizaciones después de la retirada, pero una URL firmada previa puede seguir siendo válida hasta expirar. El runtime actual solicita 3600 segundos; medir el riesgo y decidir una duración menor antes de activar grupos. No afirmar revocación instantánea.
- La apertura de un grupo no invoca `vanluc_get_chat_peer()`, ni muestra ni activa llamadas de audio/vídeo directas.
- Cambiar rápidamente entre un chat directo y un grupo no mezcla mensajes, participantes, canales Realtime ni estados de carga.

## 6. Criterios para detener el despliegue

No avanzar a producción si ocurre cualquiera de estos casos:

- SQL no compila en el proyecto desechable.
- Owner, `BYPASSRLS`, privilegios o ACL no están demostrados.
- Un no-miembro o sesión anónima puede obtener información del grupo.
- Se altera el listado o las llamadas directas.
- Una operación concurrente deja roles/membresías inconsistentes.
- La revocación de acceso no se comporta como se espera.
- No hay procedimiento de reversión probado y no destructivo.

## 7. Reversión y activación

La reversión se prueba primero en el entorno desechable. Debe retirar solo los objetos nuevos de la propuesta, en orden de dependencias, sin borrar conversaciones, mensajes ni datos preexistentes. La interfaz de Grupos permanece deshabilitada hasta que backend, autorización, regresiones y cliente estén probados de extremo a extremo.

**Resultado actual:** plan documentado; pruebas todavía pendientes. Ningún SQL ha sido ejecutado y el proyecto Supabase compartido permanece sin cambios.
