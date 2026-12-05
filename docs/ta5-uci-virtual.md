# UCI virtual de MediSync Perú

La aplicación local está en `http://127.0.0.1:5192/uci-virtual`. Para iniciar otra compilación, activa el backend, configura `VITE_API_URL` para esa API y ejecuta `pnpm --dir frontend run preview:local`. El comando inicia Vite después de una compilación satisfactoria. En una base administrada por Prisma, aplica las migraciones y regenera el cliente con `pnpm --dir backend exec prisma migrate deploy` y `pnpm --dir backend exec prisma generate`.

## Flujo del operador

1. En Inicio, abre **Nueva consulta**, ingresa el DNI y verifica la ficha. El triaje obtiene una captura del backend y revela peso y talla durante la antropometría. En entrevista, escribe o dicta los síntomas. La temperatura, el pulso y la SpO₂ aparecen cuando termina cada animación.
2. Confirma los síntomas y evalúa. El modelo recibe los síntomas, la edad, el peso, la talla y los signos generados. La enfermera coloca la pulsera del color de la clasificación. Al derivar se guarda la ficha y queda disponible el informe PDF.
3. Un triaje **ALTA** crea un pendiente de UCI. **Continuar en la UCI** asigna la primera cama libre y abre el traslado del paciente. Los casos **MEDIA** llegan a la cola mediante **Proponer ingreso a UCI** en Resultado, Derivación o el historial. **BAJA** y **NULA** quedan fuera de la cola.
4. **Confirmar ingreso** asigna la primera cama libre desde la cola. La sala tiene cuatro camas. Cuando todas están ocupadas, la cola conserva los pendientes por urgencia y hora. El recuento se sincroniza al entrar y cada cinco segundos.
5. La pestaña **Paciente** contiene la ficha y el origen de la clasificación. **Signos vitales** reúne valores actuales, diferencia respecto al ingreso, hora, señal, tendencias e historial. **Síntomas** conserva la transcripción y sus chips. **Cola** muestra pendientes y disponibilidad.
6. **Volver a medir** solicita una medición por cama. Enfermería llega, coloca los sensores y obtiene los valores del backend. La temperatura se estabiliza unos tres segundos después de colocarlos y la SpO₂ y el pulso a los ocho segundos. El panel y el monitor muestran el resultado. El historial guarda hora, origen y profesional. El modo de movimiento reducido mantiene la secuencia mediante texto y un cambio visual suave.
7. **Liberar cama UCI** abre la confirmación de alta simulada del paciente seleccionado. Al confirmar, se guardan signos en rango normal y síntomas resueltos en la simulación. La cama queda disponible y se muestra un resumen de alta que se conserva al recargar. El historial mantiene los síntomas y las lecturas de ingreso. **MEDICO** y **ENFERMERO** gestionan la atención. El rol **ADMIN** puede consultar la sala, confirmar ingresos, registrar altas simuladas y gestionar personal.

## Datos y telemetría

`POST /api/mediciones/generar` requiere sesión. Devuelve talla en centímetros, peso en kilogramos, temperatura, SpO₂ y pulso, con identificador de captura, hora y origen **AUTOMATICA**. El backend conserva una captura por identificador y profesional. El triaje recupera sus valores canónicos cuando guarda o actualiza el registro. Una recarga conserva la captura de la consulta. Volver a la etapa de antropometría o entrevista, o repetirla, activa la toma de una captura nueva.

La migración `20261204050000_rellenar_uci` lleva a la cola los triajes **ALTA** de las últimas 24 horas que carecen de ingreso. Conserva las mediciones históricas válidas y los egresos. Los registros de ejemplo históricos quedan excluidos. La migración de relleno usa PostgreSQL 16 o posterior.

El historial y la ficha individual pueden leer registros de versiones previas del esquema. Si faltan columnas, se muestran los campos que ya existían en la base. En Render, verifica que el `DATABASE_URL` del backend apunte al proyecto y esquema correctos de Supabase. Ejecuta `pnpm exec prisma migrate status` desde el backend para revisar el estado. En una base administrada por Prisma con migraciones pendientes, ejecuta `pnpm exec prisma migrate deploy` con esa misma conexión para habilitar las mediciones y los ingresos de UCI.

Si la API de UCI falla, la escena conserva las camas físicas con estado **Sin confirmar**. Si hubo una lectura previa de la sala, el panel la muestra como desactualizada. La aplicación vuelve a consultar automáticamente y ofrece **Reintentar conexión**. La asignación, las nuevas mediciones y el alta se habilitan cuando se confirma el estado de la sala.

El puente consulta `GET /api/uci/sala` con la credencial de dispositivo y publica en `POST /api/sensores` con `ingresoId`, dispositivo, hora y signos. La API exige que la cama y el ingreso sigan asociados. La señal pasa a desactualizada a los 15 s y a sin conexión a los 45 s. Las lecturas de señal se conservan en memoria hasta 30 muestras por ingreso. Las capturas de ingreso y de enfermería se guardan en PostgreSQL.

| Variable | Uso |
| --- | --- |
| `UCI_CAMAS` | Capacidad de la API. Predeterminado 4. |
| `IOT_UCI_TOKEN` | Credencial de API y del equipo físico. |
| `IOT_UCI_INPUT` | Archivo del puente físico con lecturas indexadas por identificador de dispositivo, derivado del número de cama. |
| `IOT_API_URL` | URL de publicación del puente. Por defecto, la API local en el puerto 3000. |
| `UCI_PERMITIR_EMULADOR`, `UCI_EMULADOR_TOKEN` | Habilitación explícita y credencial independiente. Usar entorno de pruebas o backend de desarrollo enlazado a loopback. |
| `VITE_UCI_UMBRALES_VISUALES` | Con `0` desactiva el indicador de valores de ejemplo. |

`node iot-device/iot-simulador.js` inicia el puente con esas variables. En modo emulado, la API produce una variación pequeña a partir de la última medición guardada y el puente emite solo para camas ocupadas. El DNI completo queda en el panel autenticado. El monitor imprime el DNI enmascarado y el equipo recibe únicamente la asignación y los signos.

## Correcciones comprobadas

| Hallazgo | Causa y corrección |
| --- | --- |
| Sala anterior sin pacientes del triaje | La versión que mostraba la captura de referencia tenía paneles por cama fija y un caso genérico. El recorrido actual consulta ingresos persistidos, asigna una cama libre y pinta la ficha de la persona. Se añadió el relleno para registros de las últimas 24 horas. |
| Error del módulo en el puerto 5192 | El servidor anterior respondía **200 con text/html** al pedir `/assets/UciVirtual-BGt5JElM.js`. Era un nombre de una compilación anterior y el servidor aplicaba el fallback de navegación al recurso. En v4 el recurso ausente devuelve **404**, el HTML usa `no-cache` y los módulos con hash son `immutable`. Un fallo de precarga permite una recarga automática por ruta y muestra el aviso en español si persiste. |
| Círculo del cuello | El GLB tenía una elipse denominada `cuello` de color `#d9f6ed` al frente del torso en el mismo nivel que la unión con la cabeza. Procedía del modelo. Se retiró y se amplió el volumen de piel unido a la cabeza para formar la unión continua. `?debug=escena` lista el grafo y señala geometrías a 25 cm o menos. |
| Pulsera | El toro anterior estaba en una coordenada de la escena calculada a partir de la posición del paciente. Al mover el brazo, esa posición quedaba independiente de la muñeca. La banda nueva rodea `anteI` a 20,35 cm del codo y tiene 2,5 cm de ancho. La animación cierra la banda y revela el color al clasificar. Se conserva en derivación, camilla y cama. |

## Archivos de la entrega v4

| Archivo o grupo | Cambio |
| --- | --- |
| `backend/src/services/mediciones.service.ts`, `routes/mediciones.routes.ts`, `controllers/triaje.controller.ts` | Generación por perfil, persistencia, consulta idempotente y verificación de la captura al guardar. |
| `backend/prisma/schema.prisma`, migraciones `20261204040000` y `20261204050000` | Tabla de capturas, origen automático y relleno de ingresos. |
| `backend/src/routes/uci.routes.ts`, `services/uci.service.ts`, `services/telemetriaUci.service.ts`, `iot-device/iot-simulador.js` | Aceptación en un paso, medición automática, egreso y telemetría por ingreso. |
| `frontend/src/pages/Triaje.tsx`, `components/HojaTriaje.tsx`, `services/triajeEstado.ts` | Antropometría y signos de solo lectura, progreso por sensor, recarga, repetición y acciones de UCI. |
| `frontend/src/pages/UciVirtual.tsx`, `components/uci/PanelUci.tsx`, `MedicionUciPanel.tsx`, `hooks/useSalaUci.ts`, `hooks/useRemedicionUci.ts` | Sala, paneles, pacientes por cama, cola, lectura registrada y sincronización. |
| `frontend/src/components/uci/SalaUci3D.tsx`, `ArquitecturaUci.tsx`, `PacienteEscenaUci.tsx`, `EquipoUci.tsx`, `ControlesUci.tsx` | Sala nueva, camas articuladas, luz cálida, cuerpo completo, manta con volumen, monitoreo y cámaras. |
| `frontend/scripts/generar-personaje-triaje.mjs`, `frontend/public/triaje/personaje.glb`, `PersonajeTriaje.tsx`, `PulseraTriaje.tsx`, `DepurarRig.tsx` | Rig corregido, muñeca articulada, animación de pulsera y diagnóstico de mallas. |
| `frontend/src/App.tsx`, `services/recargaChunk.ts`, `vite.config.ts`, `nginx.conf`, `package.json` | Recuperación del módulo perezoso, límite de recargas, cabeceras y arranque de la vista previa. |
| `frontend/scripts/uci-navegador.mjs`, `uci-carga.mjs`, `triaje-estado.test.mjs`, `backend/scripts/uci-api.test.mjs`, `uci-relleno.test.mjs` | Verificación de navegador, compatibilidad, permisos, concurrencia y migración. |

## Medidas de ejemplo y activos

Los rangos se documentan en `mediciones.service.ts`. El peso deriva de un IMC de 18,5 a 32 y de la talla generada por edad, con ajuste por sexo cuando existe. El 70 % de capturas se genera con valores de ejemplo de pulso 60–100 lpm, 36,1–37,4 °C y 95–100 % de SpO₂. El 30 % restante altera al menos un valor. La nueva medición varía hasta 3 lpm, 0,2 °C y un punto de SpO₂ por lectura. Son datos sintéticos. Los rangos de generación, el mapeo de urgencias, las bandas visuales, la frecuencia de monitoreo y el uso en atención requieren validación clínica.

La sala, el mobiliario, las texturas de pantalla y el GLB con rig se generaron dentro del proyecto. No se descargaron modelos de terceros. El paquete raíz declara licencia ISC para el código y el generador. Three.js y Meshoptimizer se distribuyen bajo MIT. Véase [licencia del personaje](../frontend/public/triaje/LICENCIA.md).

## Reproducir las pruebas

- `node --test frontend/scripts/triaje-estado.test.mjs frontend/scripts/triaje-colisiones.test.mjs frontend/scripts/uci-colisiones.test.mjs frontend/scripts/uci-flujo.test.mjs` comprueba persistencia, retroceso, omisión, cuatro derivaciones, velocidades y 4 816 puntos del recorrido de UCI.
- `node --test backend/scripts/uci-api.test.mjs` usa una API aislada indicada en `UCI_TEST_API` y la credencial de equipo `UCI_TEST_EQUIPO`.
- `node --test backend/scripts/uci-relleno.test.mjs` usa el módulo PGlite indicado en `MEDISYNC_PGLITE` y crea una base en memoria para las pruebas SQL.
- `node frontend/scripts/uci-navegador.mjs` usa `MEDISYNC_WEB`, `MEDISYNC_API`, `MEDISYNC_QA` y `UCI_EMULADOR_TOKEN`. El proveedor `triaje-proveedor-qa.mjs` se carga solo en el backend aislado de QA. Express, PostgreSQL, autorización, emulador y navegador ejecutan el flujo completo.
- `node frontend/scripts/uci-carga.mjs` usa `MEDISYNC_WEB` y `MEDISYNC_DIST` para probar el módulo sano, el fallo recuperable y el fallo persistente. Los tres escenarios rechazan errores de página.

La evidencia se generó con pacientes de prueba. Se conserva por separado del servidor local, que sigue usando la base existente y la configuración real de Gemini. La prueba con visor y equipos físicos queda pendiente.

## Evidencia obtenida

En una ejecución aislada del 4 de diciembre de 2026, el triaje sintético de Marta Salazar QA quedó unido al ingreso desde el guardado hasta el egreso.

| Comprobación | Resultado observado |
| --- | --- |
| `GET /api/uci/sala` en otra pestaña | Ingreso `03e87156-51e5-40c3-a0cc-be417f248be5` en `PENDIENTE`, cama nula, triaje `b7fc76f4-1362-44fc-9246-351a50bd8d58`. |
| Un clic desde Derivación | Mismo ingreso en `EN_CAMA`, cama 1, con nombre, DNI, edad, síntomas y mediciones. |
| Nueva medición | Pulso 92 → 89 lpm, temperatura 36,1 → 36,2 °C y SpO₂ 98 → 97 %. Coinciden el monitor 3D, el panel y el registro SQL. Profesional de control Ana QA UCI y origen `AUTOMATICA`. |
| Publicación del emulador | Lectura del dispositivo asignado a cama 1 con el mismo `ingresoId`, 87 lpm, 36,4 °C y 98 % de SpO₂. |
| Egreso y asignación siguiente | SQL conserva el ingreso en `EGRESADO` con cama nula y dos mediciones. Una propuesta MEDIA ocupó la cama liberada con un clic desde Cola. |
| Relleno SQL | El caso ALTA reciente generó un pendiente y preservó su medición. El caso con fecha de medición inválida generó el pendiente. El ALTA antiguo, el MEDIA y el ficticio quedaron fuera. El egreso siguió registrado tras ejecutar el relleno dos veces. |
| Carga en 5192 | El módulo final devuelto por Vite respondió con HTTP 200, `text/javascript` y caché inmutable. El módulo obsoleto devolvió 404. Playwright registró 1 carga limpia, 2 intentos en la recuperación y 2 intentos con pantalla de error en el fallo persistente. Cero errores de página. |
| Gemini configurado | `GET /api/estado-ia` devolvió activo. Una evaluación técnica sintética usando la clave local respondió HTTP 200. El recorrido Playwright usó un proveedor controlado para fijar el caso ALTA. |

La matriz incluye los seis estados de UCI con ambas resoluciones y DPR 1 y 2. El script verifica las dimensiones físicas del PNG. También se conservaron las vistas lateral y cenital, el traslado, 12 acercamientos de cuello y 22 de muñeca. Chrome registró 142,8 fps en una ejecución de 4,5 s a 1366 × 768, DPR 1 y cuatro camas ocupadas sobre una NVIDIA GeForce RTX 4050 Laptop. La cifra depende del equipo y del navegador.

Las pruebas de estado y colisiones del frontend pasaron junto con las 25 pruebas de IA, las pruebas HTTP de UCI, el relleno SQL y la regresión de navegador de historial, edición, eliminación y PDF. La búsqueda en fuentes, scripts y documentación quedó sin coincidencias para los identificadores, etiquetas y modos retirados.
