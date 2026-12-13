# Extracción de mensajería desde VANLUC MUSIC

Este directorio conserva una extracción fiel de la implementación existente en VANLUC MUSIC. Es una **copia de trabajo para migración**, no un módulo listo para ejecutar aislado.

## Procedencia
- Repositorio: `diegoalbertodecastromedina-creator/vanluc-music`
- Rama fuente: `yootushii-extraction`
- Archivo fuente: `index.html`
- Código de interfaz y lógica: sección `chatSection` y bloque `VANLUC CHAT`
- Esquemas SQL originales: `supabase/vanluc-chat-v1.sql`, `supabase/vanluc-social-contacts-v1.sql`, `supabase/vanluc-chat-media-v1.sql`

## Qué contiene la base existente
- Conversaciones directas y miembros.
- Mensajes de texto y suscripciones Realtime.
- Búsqueda de personas por nombre e identificador.
- Identificadores públicos únicos.
- Solicitudes de contacto, aceptación/rechazo y lista de contactos.
- Adjuntos privados en Storage, con URL firmada.
- Envío de imágenes, vídeos, documentos y notas de voz grabadas desde el navegador.
- Compartir ubicación, contacto, encuestas y eventos mediante mensajes estructurados.

## Dependencias que deben adaptarse al separar
El runtime original depende de elementos globales de VANLUC:
- `supabaseClient`: cliente Supabase ya inicializado.
- `currentSession`: sesión autenticada actual.
- `openAuth()`: abre el inicio de sesión de VANLUC.
- `showSection()`: navegación entre secciones de VANLUC.
- Los nodos HTML identificados por los IDs del fragmento `chat-section.html`.
- CSS y componentes auxiliares de composición, emoji, cámara y menús que todavía deben desacoplarse.
- Los nombres de tablas, RPC y bucket llevan prefijo `vanluc_` y deben conservarse mientras se comparta la base de datos existente.

## Precaución de datos
Los scripts SQL se copian como referencia. **No ejecutarlos otra vez ni renombrar tablas, funciones, buckets o políticas en esta etapa.** La base de datos y sus datos actuales deben seguir siendo compatibles con VANLUC mientras se verifica la nueva aplicación.

## Llamadas: hallazgo de auditoría
El runtime original sí incluye lógica WebRTC para llamadas de voz y vídeo. Sin embargo, los SQL extraídos no contienen la tabla `vanluc_call_signals` ni la RPC `vanluc_get_chat_peer` que esa lógica necesita. Por eso las llamadas todavía no están certificadas como funcionales. Ver `AUDIT.md`.

## Próxima etapa técnica
1. Desacoplar el runtime de los globales de VANLUC mediante un adaptador de sesión y navegación.
2. Extraer y portar los estilos asociados, sustituyendo marca y colores VANLUC por el sistema visual aprobado de YootushiiApp.
3. Integrar el módulo en la aplicación destino sin tocar el repositorio original.
4. Configurar el acceso Supabase de forma segura usando la clave publicable; nunca incluir claves secretas o `service_role` en el navegador.
5. Probar dos cuentas reales, mensajes, contactos, Realtime y Storage antes de retirar cualquier función de VANLUC.
