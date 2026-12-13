# YootushiiApp — revisión estática de los borradores SQL de Grupos

**Fecha:** 13-12-2026  
**Estado:** revisión de código/documentación; no es validación de PostgreSQL.  
**Alcance:** `GROUPS-MVP-SQL-REVIEW-DRAFT.sql` y `GROUPS-MVP-MANAGEMENT-RPCS-REVIEW-DRAFT.sql`.

## Resultado

Los dos borradores mantienen una separación razonable entre chats directos y grupos, conservan las membresías existentes y usan RPC específicas para las operaciones grupales. La lectura estática no sustituye compilación, pruebas con JWT ni pruebas de concurrencia.

## Comprobaciones que sí pasan en lectura estática

- La tabla auxiliar `vanluc_conversation_member_roles` usa la PK compuesta de membresías existente como FK y elimina únicamente la fila de rol al eliminar una membresía (`ON DELETE CASCADE`).
- La columna `updated_at` existe en la definición propuesta de la tabla auxiliar y coincide con la transferencia de administración.
- Las referencias a `profiles.user_id` y `profiles.display_name` coinciden con las columnas auditadas en el esquema real.
- La comprobación de contacto aceptado usa las dos direcciones recíprocas que produce el flujo actual de aceptación de contactos.
- La creación y las operaciones de administración comprueban `auth.uid()`; las funciones limitan las operaciones a conversaciones `is_group = true`.
- Los RPC nuevos revocan ejecución a `PUBLIC/anon` y la conceden a `authenticated`; la tabla de roles no concede acceso directo a los roles cliente.
- Las operaciones que modifican membresías o roles bloquean primero la fila de conversación, serializando las operaciones que siguen ese mismo protocolo.
- El listado nuevo de chats directos conserva el contrato de salida esperado por el cliente y excluye grupos; el listado de grupos es independiente.
- El borrador no cambia la firma ni el cuerpo de `vanluc_list_my_conversations()` ni modifica el flujo de llamadas directas.

## Corrección incorporada durante la revisión

El primer SQL inicialmente exigía dos contactos adicionales para crear un grupo, mientras el contrato y la matriz de pruebas admitían un grupo de dos personas (creador + un contacto). El mínimo se corrigió a un contacto adicional: **2 participantes en total**. El máximo de 50 continúa siendo provisional y no debe tratarse como decisión de producto.

## Riesgos y decisiones que siguen abiertos

1. **Owner y RLS de SECURITY DEFINER:** el propietario real de cada función nueva debe verificarse en un proyecto desechable. Que las funciones existentes pertenezcan a `postgres` y tengan `BYPASSRLS` no demuestra que el proceso de despliegue de estas nuevas funciones vaya a usar el mismo propietario o privilegios.
2. **Invariante de administrador único:** el borrador valida el número de administradores en la transferencia y bloquea las operaciones de grupo, pero la tabla propuesta no tiene una restricción independiente que impida dos filas `admin`. La seguridad depende de que todas las escrituras sigan pasando por RPC revisadas y el bloqueo de la conversación. Revisar si se requiere una garantía adicional en base de datos antes de producción.
3. **Compilación SQL pendiente:** la lectura visual no detecta todos los errores de parser, resolución de tipos, ACL o comportamiento de Postgres. Ninguno de los dos archivos se ha compilado ni ejecutado.
4. **Concurrencia pendiente:** se necesitan pruebas reales de add/remove/transfer/leave concurrentes, incluidas dos sesiones con JWT diferentes.
5. **Contrato del cliente pendiente:** el cliente actual todavía usa `vanluc_list_my_conversations()`. La transición a `vanluc_list_my_direct_conversations()` y el nuevo listado de grupos requiere un cambio de cliente coordinado y pruebas de regresión; no está implementado aquí.
6. **Realtime pendiente:** no se han creado políticas ni canales privados. El diseño de notificaciones y revocación debe probarse aparte.
7. **Parámetros de producto provisionales:** máximo de 50 participantes y nombre de 2–60 caracteres requieren decisión explícita.

## Próxima secuencia segura

1. Conseguir un entorno Supabase desechable, separado del proyecto compartido.
2. Reproducir allí el esquema mínimo, RLS, grants y funciones dependientes.
3. Compilar primero la tranche uno y luego la tranche dos; no continuar si hay errores.
4. Verificar propietario, privilegios efectivos y ACL de cada RPC.
5. Ejecutar la matriz de pruebas con dos miembros, un no-miembro y sesión anónima, más pruebas concurrentes y regresiones de chats/llamadas.
6. Solo después preparar una propuesta de despliegue y solicitar autorización específica.

## Protección de producción

No se ejecutó SQL. No se modificaron Supabase, Auth, RLS, Storage, Realtime, tablas, funciones, permisos, datos ni archivos de la aplicación. El PR #14 permanece abierto como borrador y no se ha fusionado.
