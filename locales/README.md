# Catálogos de idioma de YootushiiApp

Los catálogos de interfaz se guardan en esta carpeta y usan códigos BCP 47:

- `es.json`: español, idioma base y respaldo.
- `en.json`: inglés.
- `guc.json`: catálogo autorizado del dialecto Wayuunaiki, con las expresiones proporcionadas por el usuario conservadas literalmente.
- `ar.json`: árabe estándar moderno (العربية), con presentación de derecha a izquierda.

## Reglas editoriales

1. La selección cambia únicamente la interfaz de YootushiiApp. No traduce mensajes escritos por las personas, nombres ni contenido de conversaciones.
2. Si una clave no está traducida, la interfaz conserva el texto en español.
3. El JSON Wayuunaiki proporcionado y aprobado por el usuario es la fuente de las expresiones. Se conserva su escritura literalmente; las claves sin una forma incluida en ese JSON permanecen en español.

4. El catálogo árabe es una primera base en árabe estándar moderno. Antes de declararlo definitivo, debe revisarse con hablantes de la comunidad árabe de Maicao y La Guajira, incluyendo sus preferencias de vocabulario y registro.
5. No añadir traducciones culturales o religiosas por suposición. Las expresiones locales deben validarse con hablantes.

Los selectores se sincronizan entre las pantallas y la preferencia se conserva localmente en el dispositivo.
