# Eventsfeed

Centro de operaciones para eventos de fútbol con hasta 10 equipos y 22 camisetas por equipo (2 de portero y 20 de campo). La web tiene acceso público por URL; los datos reales requieren un código de administrador, equipo o speaker.

## Flujo del evento

1. Antonio entra con su código y crea un evento con nombre, fecha y campo.
2. Importa el CSV de inscritos: en Google Sheets, **Archivo → Descargar → Valores separados por comas**. La importación permite revisar y asignar las columnas. También puede leer un enlace exportable sin autenticación. No es necesario hacer pública una hoja privada.
3. En **Check-in**, marca **Asiste** a quienes han venido. Elige de 2 a 10 equipos y pulsa **Cerrar check-in y organizar**: los pendientes pasan a **No asiste** y se reparten solo los presentes. Cuando ya no hay pendientes, el botón se llama **Organizar equipos**. También puedes mover a un jugador manualmente después. Los nuevos jugadores entran como pendientes. Se pueden añadir y editar fichas manualmente.
4. En **Accesos de las tablets**, genera un PIN numérico de 4 cifras por equipo y otro para el speaker. Cada dispositivo abre la misma web e introduce su código. No necesita cuenta de ChatGPT.
5. Cada entrenador ve solo a los jugadores presentes de su equipo, registra comentarios, notas de 1 a 10 en Físico, Imagen, Técnico y Táctico, y una categoría recomendada. **Guardar valoración** la envía a la base compartida.
6. Los entrenadores registran goles, partidos sin encajar y noticias redactadas para megafonía. El speaker ve la cola y marca cada noticia como anunciada.
7. Antonio exporta un CSV con los resultados, cierra el evento y puede crear el siguiente conservando el histórico.

Las 11 categorías solicitadas están incluidas. La categoría de inscripción y la recomendada son campos distintos. Una valoración completa tiene cuatro notas y categoría; se pueden guardar valoraciones parciales.

## Campo 4-3-3 por equipo

En **Equipos**, Antonio selecciona una tarjeta de equipo y el entrenador accede directamente al suyo. El campo muestra los jugadores presentes compatibles con cada uno de los once puestos del 4-3-3. Tocar un nombre abre la misma ficha de valoración.

Es una vista de disponibilidad por puesto: un DFC aparece en ambos puestos de central, un MC/MCO en ambos interiores y una posición múltiple como `LI / EI` en ambos puestos. Las posiciones específicas, como `central izquierdo`, conservan su lado. Los jugadores con posiciones vacías o no reconocidas aparecen en **Posición por revisar**, donde se puede abrir la ficha y corregirlas. Las actualizaciones de posición, asistencia y equipo se reflejan con la sincronización habitual.

## Sincronización y permisos

- Actualización de datos desde el servidor cada **3 segundos**; requiere internet.
- El navegador no guarda registros reales en localStorage. Un formulario abierto conserva su borrador en memoria si falla el envío. No hay cola de escrituras sin conexión; no cierres la ficha o recargues hasta guardar.
- Los formularios de valoración requieren guardar explícitamente. La asistencia y el equipo se guardan al cambiar su selector.
- Control de versión en fichas y valoraciones para evitar sobrescribir cambios concurrentes. Las valoraciones acompañan al jugador al cambiar de equipo.
- El entrenador puede editar posición y dorsal. Antonio puede editar los datos de inscripción y la asignación.
- El speaker no recibe teléfonos, fichas personales ni comentarios de evaluación. Solo las noticias redactadas para anunciar.
- Códigos y sesiones almacenados con SHA-256; PIN aleatorios de 4 cifras, sin coincidencias entre accesos existentes ni con el código de administrador; cookies HttpOnly y SameSite=Strict, Secure en HTTPS, sesiones de 12 horas y límite de intentos de inicio de sesión. Renovar un código revoca las sesiones de ese equipo en el evento.
- El modo de ejemplo es ficticio, de solo lectura, y no utiliza los datos de la hoja de referencia.
- Importación adicional: omite coincidencias de nombre normalizado y año sin sobrescribir datos ni valoraciones. Si hay dos jugadores con el mismo nombre y año, añádelos manualmente con una distinción en el nombre.

## Desarrollo

Node.js >=22.13; las pruebas usan `node:sqlite` (Node 24 recomendado).

```sh
npm ci
npm run typecheck
npm test
npm run build
```

Crea un `.dev.vars` **ignorado por Git** con `ADMIN_PASSWORD=<código largo y aleatorio>`. El administrador de producción se configura como secreto en el hosting, separado del archivo local.

Para aplicar el esquema a la base local, primero construye y ejecuta:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_public_rogue.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_damp_reaper.sql
npm run dev
```

El servidor se inicia en la URL local indicada por Vinext. La base local y la de producción son independientes.

## Arquitectura y publicación

React 19 + TypeScript, Vinext/Vite y Cloudflare Workers con D1. Las migraciones versionadas están en `drizzle/`; el esquema está en `db/schema.ts`; las operaciones y permisos en `lib/server.ts`. El código está preparado para GitHub; el servidor y la base compartida requieren un hosting que ejecute Workers. **GitHub Pages por sí solo no ejecuta este backend.**

La publicación inicial se gestiona con Sites. `.openai/hosting.json` conserva el identificador de la web y el binding `DB`. Los helpers de Sites empaquetan el build y publican las migraciones. GitHub conserva el código; un push a GitHub por sí solo no publica en Sites.

No se deben subir datos de jugadores, exportaciones, contraseñas ni `.dev.vars` al repositorio. La hoja de ejemplo solo se inspeccionó para reconocer cabeceras; no está copiada en este código.

## Validación

`npm test` ejecuta el servidor contra SQLite en memoria y comprueba acceso anónimo, permisos entre equipos/eventos, privacidad del speaker, persistencia de valoraciones, conflictos de edición, reasignaciones, renovación de accesos, cierre de eventos, importaciones y exportación CSV segura. El test solo usa jugadores ficticios.

## Icono de pantalla de inicio

El símbolo de campo y balón tiene versiones PNG opacas para iPhone/iPad (`apple-touch-icon`, 180 px), navegador (32 px) y otras instalaciones (192/512 px y versión maskable). El manifiesto define el nombre Eventsfeed y la apertura independiente. El SVG original está en `public/icons/eventsfeed-mark-v3.svg`; `node scripts/generate-icons.mjs` regenera las versiones PNG usando Sharp, disponible en el entorno del proyecto.

En un iPhone con un acceso anterior, elimina ese acceso y vuelve a añadir la dirección pública desde Safari → Compartir → Añadir a pantalla de inicio para que el acceso nuevo use el icono configurado.

## Organización automática por posiciones

Antonio marca a los asistentes, elige de **2 a 10 equipos** y pulsa **Cerrar check-in y organizar**. Los inscritos pendientes se marcan como **No asiste** en esa misma operación. La sugerencia usa aproximadamente 20 jugadores por equipo: 50 presentes → 3 equipos (17/17/16), 80 → 4 de 20 y 100 → 5 de 20. El número elegido siempre lo decide Antonio. No se aplica ningún reparto por sí solo al desplegar esta función.

El algoritmo de flujo de coste mínimo asigna a cada asistente exactamente una vez y fija tamaños con diferencia máxima de un jugador. Busca cubrir los once puestos del 4-3-3 con jugadores distintos, prioriza los porteros y penaliza acumular jugadores en un mismo puesto. Respeta posiciones específicas y usa a los polivalentes donde ayudan al reparto; conserva la posición original de la ficha. Se muestran puestos sin cubrir y posiciones desconocidas, cuyos jugadores se distribuyen por tamaño. El equilibrio se basa en posiciones y número de jugadores, sin asumir un nivel deportivo que no se haya evaluado.

El servidor comprueba que el evento esté abierto y que la revisión del check-in siga vigente. El cierre explícito (`closeCheckin: true`) convierte los pendientes en no asistentes y guarda el reparto y el número de equipos en una sola transacción. Las llamadas sin cierre explícito siguen rechazando listas con pendientes. Si cambia la lista durante el cálculo o falla el guardado, no aplica un reparto parcial. La migración añade el número de equipos (4 por defecto para eventos existentes) y la revisión de la lista; no modifica jugadores ni valoraciones.

Los equipos nuevos tienen su propio acceso desde **Accesos de las tablets**. Los códigos y sesiones de los equipos eliminados se revocan; los de equipos que siguen existiendo se conservan. Se puede utilizar un móvil o una tablet por entrenador. Las valoraciones permanecen asociadas al jugador al reorganizar o moverlo manualmente.

`npm test` incluye pruebas de tamaños, cobertura, porteros escasos, polivalencia, concurrencia, rollback de la transacción, permisos, conservación de valoraciones y revocación de accesos. `node tests/local-smoke.mjs` prueba el flujo completo contra la base **local**, usando solo jugadores ficticios.

Si llega un jugador después del cierre del check-in, Antonio puede cambiarlo de **No asiste** a **Asiste** y asignarle un equipo, o volver a organizar. No hace falta reabrir el check-in.

## PIN de las tablets

Los nuevos accesos de entrenadores y speaker usan **4 cifras**, entre 1000 y 9999. En la pantalla de entrada, **PIN del equipo** abre el teclado numérico. **Antonio / otro código** permite usar el código de administrador o un código anterior sin limitarlo a cuatro cifras. Las sesiones siguen durando 12 horas; el PIN continúa siendo válido para volver a entrar hasta que Antonio lo renueve o elimine ese equipo.

Los códigos ya generados continúan funcionando. Para cambiarlos, Antonio entra en **Accesos de las tablets**, elige **Generar PIN** (o **Renovar PIN** mientras lo tiene visible) y comparte el nuevo PIN. La renovación cierra las sesiones del equipo correspondiente. Los PIN se generan con aleatoriedad criptográfica y la base comprueba que estén libres entre todos los accesos existentes; una colisión no borra el código ni las sesiones anteriores.

## Formularios de salida por evento

En **Equipos → Formularios de salida**, el entrenador ve a los asistentes de su equipo con estado **Pendiente**, **Borrador** o **Completado**. Abre el formulario de cada jugador y le entrega la tablet. El formulario está separado de la valoración deportiva y se puede guardar como borrador para continuar más tarde. Solo un envío con todos los apartados respondidos se marca como completado.

Incluye equipo y liga actuales, peso (kg), altura (cm), inglés estimado (Sin nivel/B1/B2/C1), carrera deseada, seis notas medias (3.º/4.º ESO, 1.º/2.º Bachillerato y 1.º/2.º FP), disponibilidad de vídeo y presupuesto máximo anual en euros. Cada nota admite **No cursado** o **No lo recuerdo**; las notas numéricas van de 0 a 10. Si no hay equipo, liga o carrera decidida, se puede indicar expresamente en el campo.

Antonio puede revisar todos los asistentes en la vista general y exportar las respuestas de los presentes del evento a CSV. Las respuestas se guardan en `exit_forms`, vinculadas al registro del jugador en ese evento, y acompañan al jugador si cambia de equipo. El speaker no tiene acceso; cada entrenador solo puede consultar y guardar formularios de los jugadores presentes de su equipo. Al cerrar el evento se permite la consulta, pero hace falta reabrirlo para guardar cambios. Las sesiones de tablet mantienen sus PIN actuales.

La lista se actualiza con la sincronización habitual de la app. Una edición simultánea o un cambio de equipo durante el guardado devuelve un conflicto y conserva la versión guardada. Los borradores requieren conexión y pulsar **Guardar borrador**; no se guardan automáticamente. El modo ejemplo permite probar el flujo con respuestas ficticias en memoria.

## Dorsales y entrega de camisetas

Al cerrar el check-in y organizar automáticamente, cada equipo recibe dorsales únicos: **1 y 13 para porteros**, y **2–12 y 14–22 para jugadores de campo**. La lista se reinicia en cada equipo. Dentro de cada grupo se asignan por nombre, con desempate por identificador. Los porteros se identifican con los alias de posición de la app; una posición polivalente que incluya POR sigue usando dorsal de portero. Los puestos sin reconocer reciben números de campo.

El reparto respeta simultáneamente tamaños equilibrados, un máximo de dos porteros y un máximo de veinte jugadores de campo por equipo. Si no caben con esos dorsales, el reparto se rechaza antes de cerrar pendientes o modificar datos, indicando cuántos equipos hacen falta. Reorganizar vuelve a asignar equipos y dorsales; conserva valoraciones, formularios y datos de inscripción. Los no asistentes quedan sin dorsal.

En **Equipos → Entrega de camisetas** se muestra la lista ordenada por dorsal. Las fichas, el campo, las tablets y el CSV de resultados usan ese mismo número. Al mover manualmente un jugador o registrar una llegada tardía, se conserva su número si sigue válido y libre; en caso contrario se asigna otro del mismo tipo. Si no queda ninguno, se rechaza el movimiento y se pide otro equipo. La edición manual del dorsal también rechaza números reservados o duplicados; la comprobación se repite al guardar para evitar colisiones entre tablets.

## Descargar y borrar eventos

Antonio dispone de **Mis eventos** en la cabecera de las pantallas. Cada evento tiene dos descargas independientes en CSV: **Descargar formularios** y **Descargar valoraciones**, compatibles con Excel y Google Sheets. Los nombres de archivo incluyen fecha, evento, identificador y tipo de datos. Cada descarga toma un listado completo y actualizado del evento desde el servidor, sin aplicar los filtros de pantalla: incluye asistentes, ausentes y pendientes, con estados explícitos para borradores o datos sin rellenar. Los formularios no contienen comentarios deportivos y las valoraciones no incluyen las respuestas académicas o económicas. Los eventos cerrados también se pueden descargar.

**Borrar evento** solicita escribir su nombre exacto y lo envía a la **Papelera**. No elimina físicamente los registros: conserva jugadores, equipos, dorsales, noticias, formularios y valoraciones para poder usar **Restaurar evento**. El borrado retira el evento de la lista activa y cierra las sesiones del evento; sus PIN no permiten entrar mientras esté en la papelera. Después de restaurarlo, los PIN existentes vuelven a servir para iniciar una sesión nueva. Antonio también puede descargar sus datos desde la papelera. No hay un borrado definitivo automático.

Los endpoints de gestión, exportación, papelera y restauración están restringidos a Antonio. La columna nullable `events.deleted_at` permite la retirada reversible sin tocar los datos anteriores. El modo ejemplo permite comprobar descargas con jugadores ficticios y simular el borrado/restauración en la ventana de gestión.

## Fichas USA automáticas de una hoja

La vista general une los datos de inscripción, las valoraciones del entrenador y los formularios del mismo jugador/evento. Muestra tres grupos: **Performance · 2027**, **Premium · 2028** y **Revisar datos**. Se usan primero los estudios actuales del formulario y, si faltan, los de inscripción. **1.º Bachillerato** y **1.º FP de grado medio** salen en agosto de 2028; los demás cursos indicados, en agosto de 2027. El año previsto de finalización y las notas no deciden el grupo. Un curso vacío o ambiguo requiere completar la ficha; nunca se interpreta el vacío como 2027.

Antonio abre **Preparar ficha**, confirma **Sí, se convalida** o **No se convalida** para la carrera según su revisión ya realizada y, solo en 2028, introduce el coste anual mínimo y máximo. **Vista previa** genera un PDF sin guardar; **Guardar y descargar ficha** guarda esas decisiones y genera el archivo. El resto del contenido se prepara automáticamente sin API de IA. El servidor recalcula las reglas a partir de las fuentes, y rechaza cambios simultáneos o fuentes antiguas. Los eventos cerrados permiten trabajar en las fichas y la papelera conserva sus registros. Solo administración accede a estos datos y decisiones.

La ficha es una única página A4: cabecera personal, salida, coste anual después de beca, feedback deportivo redactado a partir del entrenador y sus notas, fútbol, convalidación de la carrera, inglés, tiempos, honorarios, alojamiento/comida, seguro, empleo y comparativa con España. Los nombres de los programas no aparecen en el PDF, sus metadatos ni el nombre descargado. En 2027 siempre se muestra la referencia general de 8.000–12.000 €/año, sin garantía individual. En 2028 se imprime únicamente la horquilla de Antonio. Los honorarios son independientes del coste anual: dos pagos de 1.996,50 €, el segundo solo al aceptar una oferta, o 3.993 € iniciales según el grupo.

El importador detecta CSV sin cabeceras, conserva su primer jugador y permite corregir la detección con «La primera fila contiene títulos de columnas». La vista previa muestra los estudios que se importarán y avisa si no se ha seleccionado esa columna. El CSV de inscripción admite **Estudios / curso actual**, **Carrera deseada** e **Inglés estimado**. Una reimportación puede completar estos campos si estaban vacíos, solo mediante coincidencia exacta y única de nombre completo y año de nacimiento; no reemplaza respuestas existentes ni crea nuevos inscritos por esa actualización. La ficha de jugador permite corregir esos campos. El formulario nuevo pide los estudios actuales y los registros antiguos siguen disponibles.

El inglés es una orientación desde el nivel declarado, con prueba de práctica y puntuación de destino por confirmar. El feedback utiliza un vocabulario deportivo controlado para identificar fortalezas y prioridades de mejora, sin copiar el comentario original. Reconoce negaciones y convierte expresiones coloquiales en objetivos de trabajo. No traslada juicios sobre el cuerpo, lesiones o lenguaje despectivo. Si no reconoce observaciones concretas, se apoya en las puntuaciones deportivas (sin convertir «imagen» en una aptitud); si la participación fue insuficiente, lo indica. Antonio ve el texto y puede desplegar la nota original privada antes de descargar. No se usa un modelo de IA ni se envían datos a terceros. La convalidación impresa refleja una decisión de Antonio, ya revisada por la agencia. Las antiguas decisiones de recomendación requieren confirmar este nuevo criterio antes de descargar. El seguro médico deportivo y extradeportivo se indica incluido en todas las ofertas, según instrucción de la agencia. Los importes de empleo y España se identifican como referencias de agencia procedentes de los PDF aportados. No se descuentan ingresos de trabajo garantizados del coste anual. El alojamiento se concreta en cada oferta.

Fuentes de los textos comunes: PDF de propuestas aportados por el usuario; para el límite de empleo F-1, USCIS https://www.uscis.gov/policy-manual/volume-2-part-f-chapter-6 ; para la interpretación de niveles DET, Duolingo https://blog.englishtest.duolingo.com/duolingo-test-aligned-with-cefr/ . Se conserva la comparativa orientativa aportada: 6.900 €/año viviendo en casa y 12.300 € con habitación, sin atribuirla a una estadística INE actual verificada.

`npm test` comprueba ambos grupos, alias de cursos, datos faltantes, decisión de convalidación, rangos, permisos, versiones, combinación de fuentes, importación de datos académicos y PDF de exactamente una página. Los ejemplos ficticios se escriben en `outputs/onepage/`, excluidos del repositorio.

La gráfica de costes usa una misma escala anual en euros: universidad USA sin beca ≈30.000 €, horquilla USA después de beca y referencias españolas de 6.900 € / 12.300 €. La zona clara de la barra USA muestra la amplitud de la horquilla, con el máximo marcado. El porcentaje de reducción compara con 30.000 € y se omite si la horquilla no queda por debajo de esa referencia. No se fuerza un ahorro frente a España ni se descuentan ingresos de empleo.

## Ranking de valoraciones

Solo Antonio dispone de **Ranking** en el menú, también accesible desde **Valoraciones → Ver ranking**. Usa únicamente asistentes del evento seleccionado con cuatro notas numéricas válidas. La media da el mismo peso a físico, imagen, técnico y táctico (25 % cada uno); se ordena con el valor exacto y se muestra con dos decimales. Los empates comparten puesto (1, 1, 3) y se muestran por nombre, sin un desempate deportivo inventado. También se puede ordenar por un apartado, filtrar por equipo y buscar nombre, posición o dorsal. Los filtros conservan el puesto dentro del evento. Las notas incompletas quedan en una lista aparte, sin rellenarlas con ceros. Cada fila permite abrir la valoración y se actualiza con la sincronización habitual. Entrenadores y speaker conservan sus accesos existentes.

## Viabilidad y próximos pasos

La vista **Viabilidad**, exclusiva de Antonio y presente también en la vista general, cruza los estudios y carrera, presupuesto del formulario, valoración del mismo jugador/evento y decisiones revisadas de Antonio. **Viable** exige carrera confirmada convalidable y presupuesto positivo igual o superior al mínimo de la estimación deportiva individual; cubrir solo parte de la horquilla es un encaje condicionado a encontrar una oferta dentro de presupuesto. Por debajo del mínimo o con una carrera confirmada no convalidable, el proyecto no encaja en sus condiciones actuales. **0 €, sin respuesta o datos pendientes** permanecen en duda: nunca se interpretan como presupuesto confirmado ni como rechazo por presupuesto. El inglés no interviene en la clasificación.

Antonio puede guardar análisis incompletos sin descargar un PDF, marcar manualmente prioridad de reunión o mantener un caso en duda. La prioridad no cambia la viabilidad. Las estimaciones internas se introducen para ambos años; en 2027 siguen sin imprimirse como oferta individual (se conserva la referencia general de 8.000–12.000 €), mientras en 2028 se imprime la horquilla individual. Se conservan las decisiones de carrera ya revisadas y las horquillas previas de 2028, sin inventar estimaciones para los demás. Cambios en las fuentes obligan a revisar el análisis.

El informe A4 abre con el encaje del proyecto, carrera y presupuesto; incluye inglés, NJCAA/NCAA DII/NAIA, alojamiento/comidas/seguros y plan de pagos por fecha. La app prepara un borrador de mensaje distinto para viables, ajustes académicos/económicos y confirmación de presupuesto. **Copiar mensaje** no lo envía a nadie. Todos los borradores y filtros son privados de administración.
