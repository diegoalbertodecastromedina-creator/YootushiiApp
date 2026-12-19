# Catálogos de idioma de YootushiiApp

Los catálogos de interfaz se guardan en esta carpeta y usan códigos BCP 47:

- `es.json`: español, idioma base y respaldo.
- `en.json`: inglés.
- `guc.json`: dialecto Wayuunaiki (código técnico de catálogo `guc`).
- `ar.json`: árabe estándar moderno (العربية), con presentación de derecha a izquierda.

## Reglas editoriales

1. La selección cambia únicamente la interfaz de YootushiiApp. No traduce mensajes escritos por las personas, nombres ni contenido de conversaciones.
2. Si una clave no está traducida, la interfaz conserva el texto en español.
3. El diccionario de dialecto Wayuunaiki entregado por el usuario es la fuente autorizada para sus expresiones. Cada forma se conserva literalmente: no se normaliza, corrige, sustituye ni completa con traducciones inventadas. Las claves sin una forma proporcionada permanecen en español.
4. El catálogo árabe es una primera base en árabe estándar moderno. Antes de declararlo definitivo, debe revisarse con hablantes de la comunidad árabe de Maicao y La Guajira, incluyendo sus preferencias de vocabulario y registro.
5. No añadir traducciones culturales o religiosas por suposición. No presentar expresiones creadas por el asistente como parte del diccionario autorizado.

Los selectores se sincronizan entre las pantallas y la preferencia se conserva localmente en el dispositivo.
