# Catálogos de idioma de YootushiiApp

Los catálogos de interfaz se guardan en esta carpeta y usan códigos BCP 47:

- `es.json`: español, idioma base y respaldo.
- `en.json`: inglés.
- `guc.json`: catálogo Wayuunaiki; conserva literalmente las expresiones aportadas y validadas por el usuario.
- `ar.json`: árabe estándar moderno (العربية), con presentación de derecha a izquierda.
- `guc-review-queue.json`: cola de claves pendientes de traducción y revisión comunitaria. No se carga en la aplicación.

## Estado de cobertura Wayuunaiki

En la comparación actual hay 517 textos de origen en español. El catálogo Wayuunaiki contiene 126 claves coincidentes y quedan 391 claves pendientes de traducción y validación. La cola de revisión se genera desde `es.json`; no representa traducciones y no debe copiarse al catálogo de producción como si fueran equivalencias.

La aplicación todavía utiliza el español como respaldo cuando falta una clave Wayuunaiki. Por eso, la localización Wayuunaiki no está completa y no debe anunciarse como terminada.

## Reglas editoriales

1. La selección cambia únicamente la interfaz de YootushiiApp. No traduce mensajes escritos por las personas, nombres ni contenido de conversaciones.
2. No inventar traducciones ni convertir automáticamente el texto español en Wayuunaiki. Las claves pendientes deben ser traducidas y revisadas por hablantes/sabedores.
3. Conservar la ortografía, los apóstrofos, los diacríticos y las distinciones gramaticales aportadas por la comunidad.
4. No añadir traducciones culturales o religiosas por suposición. Los términos locales deben validarse con hablantes.
5. El catálogo árabe es una primera base en árabe estándar moderno. Antes de declararlo definitivo, debe revisarse con hablantes de la comunidad árabe de Maicao y La Guajira, incluyendo sus preferencias de vocabulario y registro.

Los selectores se sincronizan entre las pantallas y la preferencia se conserva localmente en el dispositivo.
