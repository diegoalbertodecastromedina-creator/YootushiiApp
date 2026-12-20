# YootushiiApp
### Nuestra palabra, nuestra conexión.

Aplicación de mensajería instantánea nacida desde Maicao, La Guajira, con una identidad inspirada en la cultura y el territorio Wayuu.

> **De La Guajira para el mundo.**

## Identidad de marca

- **Nombre:** YootushiiApp.
- **Lema:** Nuestra palabra, nuestra conexión.
- **Lugar de origen del proyecto:** Maicao, La Guajira, Colombia.
- **Idea central:** la conversación como encuentro, vínculo y construcción de comunidad.

### Sobre el nombre y el wayuunaiki

La explicación compartida por el equipo fundador relaciona *yootushii* con “charlando” o “conversando”. Esta interpretación debe contrastarse y validarse con hablantes competentes de wayuunaiki antes de presentarla como definición lingüística oficial. La lengua y sus hablantes merecen precisión y respeto.

## Sistema visual

| Función | Color | Hex |
|---|---|---|
| Principal | Terracota / rojo guajiro | `#D94E34` |
| Secundario | Amarillo sol / ocre | `#F2A900` |
| Contraste | Azul Caribe profundo | `#0F4C81` |
| Fondo | Arena suave | `#FAF3E3` |

**Tipografía recomendada:** Nunito o Poppins para interfaces; priorizar legibilidad, tamaños cómodos y accesibilidad en móviles.

## Emblema

El archivo `logo.svg` es el emblema vectorial inicial del proyecto. Reúne:
- una burbuja de conversación como señal de encuentro;
- un marco geométrico inspirado en la estructura visual de los tejidos;
- sol, dunas, cactus y vivienda como referencias al territorio guajiro.

**Cuidado cultural:** los motivos geométricos de los tejidos Wayuu no deben tratarse como adornos genéricos ni asignárseles significados inventados. Antes de adoptar patrones tradicionales concretos, documentar su procedencia, consultar a artesanas y conocedores Wayuu, reconocer autoría y respetar permisos de uso. El emblema actual es una interpretación gráfica original, no la reproducción de un kanaasü específico.

## Principios del producto

1. Comunicación sencilla, rápida y confiable.
2. Privacidad y seguridad desde el diseño.
3. Experiencia móvil accesible y ligera.
4. Respeto por la lengua, la cultura y las personas Wayuu.
5. Construcción con la comunidad, no solamente sobre la comunidad.

## Estado de esta versión

El sitio publicado incluye ahora una pantalla de acceso conectada al proyecto de autenticación compartido de Supabase, con inicio de sesión, registro, recuperación y actualización de contraseña. El chat todavía permanece como **prototipo visual interactivo**. Los mensajes de ejemplo se mantienen en el navegador y todavía no se envían a otras personas. Contactos, notificaciones, almacenamiento multimedia y llamadas requieren integración y pruebas con el backend.

## Origen

Hecho con identidad guajira desde Maicao, Colombia. 🌵☀️

## Novedades · Estados de 24 horas

La sección Novedades permite publicar texto, imágenes y videos de hasta 180 segundos, para contactos aceptados o para la comunidad. Los estados dejan de ser visibles al cumplir 24 horas. El modo invisible impide registrar las visualizaciones de quien lo activa y oculta la lista de vistas de sus propios estados como regla recíproca.

Los archivos de estados se guardan en el bucket privado `yootushii-status-media`, con acceso limitado por RLS y audiencia del estado. El selector de contactos y la ubicación se solicitan únicamente cuando la persona toca las funciones correspondientes; el soporte de Contact Picker depende del navegador.

La integración Android nativa (Capacitor), el borrado físico programado de archivos expirados y las pruebas de aceptación entre dispositivos siguen siendo tareas separadas antes de certificar el conjunto como terminado.


## Grupos en YootushiiApp

La Sala de grupos usa invitaciones individuales a contactos aceptados. La conversación grupal se materializa al recibir la primera aceptación; cada persona invitada decide si entra. Los mensajes se guardan en `vanluc_messages` y el acceso se limita a miembros mediante RLS. Las llamadas grupales y videollamadas requieren una fase separada de infraestructura multiusuario (SFU/TURN) y pruebas en varios dispositivos.
