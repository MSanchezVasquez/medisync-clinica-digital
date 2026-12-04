# UCI virtual de MediSync Perú

Para abrir una compilación actual en el puerto 5192, ejecuta `pnpm --dir frontend run preview:local`. Detén la vista previa anterior antes de compilar. El script inicia el servidor al terminar la compilación correctamente.

## Flujo de atención

1. Al guardar un triaje de urgencia **ALTA**, MediSync registra un ingreso pendiente y ofrece **Continuar en la UCI**. Un profesional revisa el caso antes de asignar cama.
2. En el historial de un triaje **MEDIA**, un médico o enfermero puede seleccionar **Proponer ingreso a UCI**. El origen de la propuesta queda en la cola. **BAJA** y **NULA** quedan fuera de este flujo.
3. La cola ordena los pendientes de urgencia alta primero y después por hora de llegada. **Ingresar a cama** propone la primera libre y permite elegir otra. Con la sala llena, el pendiente queda en **Esperando cama**.
4. Después de confirmar, la escena reproduce la llegada, la transferencia lateral con la baranda baja y la conexión de los sensores. Si ya había un ingreso activo al abrir la página, la cama aparece ocupada directamente. El enlace `/uci-virtual?triaje=<id>` abre la cama o destaca el registro pendiente.
5. **Paciente** muestra la ficha y la aceptación. **Síntomas** muestra el texto original, los chips y la hora de triaje. **Signos vitales** muestra la lectura reciente, los cambios desde el ingreso y el historial persistido. **Cola de ingreso** muestra los casos pendientes.
6. **Volver a medir** inicia una solicitud compartida entre la escena y el panel. Se registra la primera captura recibida de esa cama con hora estrictamente posterior a la solicitud. A los 15 segundos se habilita el registro manual de pulso, temperatura y SpO₂. La pantalla muestra la hora y la fuente. El historial conserva el profesional responsable.
7. **Egresar de la UCI** solicita confirmación y libera la cama. El historial del ingreso permanece accesible por su identificador en la API. La opción de eliminar el triaje conserva el contrato anterior y elimina sus relaciones por cascada una vez que el paciente ha egresado. El backend rechaza la eliminación durante una ocupación activa.

Los perfiles **MEDICO** y **ENFERMERO** gestionan ingresos, mediciones y egresos. **ADMIN** consulta la sala y administra el personal. El monitor 3D muestra nombre, edad y DNI parcial. El DNI completo está en el panel autenticado. Los dispositivos reciben identificadores técnicos y signos asociados a las camas ocupadas.

## Migración y configuración

La migración `backend/prisma/migrations/20261203190000_ingresos_uci/migration.sql` crea las tablas `IngresoUci` y `MedicionUci`. Incluye restricciones de estado, cama, DNI e ingresos activos. Para instalarla en una base configurada para MediSync, ejecutar desde el backend `pnpm exec prisma migrate deploy` y `pnpm exec prisma generate`. Los triajes anteriores conservan sus datos y se cursan por el flujo vigente cuando corresponde.

| Variable | Proceso | Efecto |
| --- | --- | --- |
| `UCI_CAMAS` | API | Capacidad de 1 a 4. Valor predeterminado 4. Configurar antes de ocupar camas. |
| `IOT_UCI_TOKEN` | API y equipo | Credencial compartida para consultar las asignaciones y publicar capturas. |
| `IOT_UCI_INPUT` | Puente IoT | Ruta al JSON leído por el puente. Cada clave es un identificador `DISP-UCI-01` a `DISP-UCI-04`. |
| `IOT_API_URL` | Puente IoT | URL de `/api/sensores`. Si no se define, usa la API local en puerto 3000. |
| `UCI_PERMITIR_EMULADOR`, `UCI_EMULADOR_TOKEN` | API y emulador de pruebas | Emulador de banco, requiere `NODE_ENV=test` y autorización explícita. Ejecutar el puente contra `localhost` o loopback con `UCI_PERMITIR_EMULADOR=1`. |
| `VITE_UCI_UMBRALES_VISUALES` | Frontend | Con `1` activa bandas visuales orientativas. El valor predeterminado es desactivado. |

El puente `node iot-device/iot-simulador.js` mantiene la estación de triaje y puede enviar lecturas de UCI. La entrada del equipo se indexa por dispositivo. Cada lectura contiene `ingresoId`, `timestamp` ISO 8601, `pulso`, `temperatura` y `spo2`. La API valida que la lectura pertenezca al ingreso activo de esa cama y que su hora sea posterior o igual al ingreso. Admite hasta 2 s de desfase hacia el futuro para relojes sincronizados. Conserva hasta 30 muestras recientes por ingreso en memoria. Las mediciones iniciales y solicitadas quedan en la base de datos.

## Referencias visuales y tiempos

Las bandas visuales son ejemplos pendientes de validación clínica. Se pueden ajustar en `frontend/src/services/presentacionUci.ts`. La banda de atención abarca los valores de su intervalo que quedan fuera del intervalo normal.

| Lectura | Banda normal de ejemplo | Banda de atención de ejemplo | Rango de entrada |
| --- | --- | --- | --- |
| Pulso | 60–100 lpm | 45–125 lpm | 1–300 lpm |
| Temperatura | 36,0–37,5 °C | 35,0–39,0 °C | 20–50 °C |
| SpO₂ | 95–100 % | 91–100 % | 0–100 % |

La señal se marca **desactualizada** a los 15 s y **sin conexión con el dispositivo** a los 45 s. En ambos casos se conserva la última lectura disponible. El plazo para registro manual es de 15 s. El movimiento del termómetro dura aproximadamente 3 s y la fase de pulsioxímetro y pulso dura 8 s desde la colocación, incluidos los 3 s en que coincide con el termómetro.

La UCI virtual registra la aceptación del profesional. El mapeo entre urgencias de MediSync y prioridades de emergencia requiere validación institucional. [Priorización de la atención en El Peruano](https://elperuano.pe/noticia/300002-cuando-acudir-a-emergencias-conozca-como-se-prioriza-la-atencion-medica) · [Guía SCCM de ingreso, egreso y triaje en UCI](https://www.sccm.org/clinical-resources/guidelines/guidelines/icu-admission%2C-discharge%2C-and-triage-guidelines).

Usar los tiempos de interfaz para el desarrollo. La frecuencia de monitorización clínica corresponde al servicio que atiende al paciente. Los datos personales requieren el tratamiento y los controles de acceso que determine el responsable del proyecto. [Royal College of Physicians, NEWS2](https://www.rcp.ac.uk/media/mrllczrj/news2-chart-4_clinical-response-to-news-trigger-thresholds_0.pdf) · [Ley 29733](https://www.gob.pe/institucion/congreso-de-la-republica/normas-legales/243470).

## Cambios por archivo

| Archivos | Cambio |
| --- | --- |
| `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261203190000_ingresos_uci/migration.sql` | Ingresos, mediciones, relaciones y unicidad parcial. |
| `backend/src/app.ts`, `routes/uci.routes.ts`, `services/uci.service.ts` | Rutas de sala, propuesta, aceptación, ficha, re-medición, cancelación y egreso con roles y transacciones. |
| `backend/src/controllers/triaje.controller.ts`, `services/triajeUci.service.ts`, `controllers/usuario.controller.ts` | Cola automática en altas, sincronización durante edición y alta de personal de Enfermería. |
| `backend/src/controllers/sensor.controller.ts`, `routes/sensor.routes.ts`, `services/telemetriaUci.service.ts`, `iot-device/iot-simulador.js` | Credencial, vínculo entre dispositivo e ingreso, últimas muestras por cama y puente. |
| `frontend/src/pages/Dashboard.tsx`, `components/HojaTriaje.tsx`, `components/ModalGestionUsuarios.tsx` | Indicador de ocupación, continuidad desde el historial y Gestión Personal. |
| `frontend/src/pages/UciVirtual.tsx`, `components/ProtectedRoute.tsx`, `uci.css` | Cabina sin desplazamiento de página, asignación, pestañas, cámaras, visor WebXR cuando es compatible y pies de acción. |
| `frontend/src/components/uci/PanelUci.tsx`, `pestanasUci.ts`, `MedicionUciPanel.tsx`, `services/presentacionUci.ts` | Ficha, síntomas, deltas, señales, historial y registro alternativo. |
| `frontend/src/services/uciApi.ts`, `services/remedicionUci.ts`, `hooks/useSalaUci.ts`, `hooks/useRemedicionUci.ts`, `hooks/useBipUci.ts` | Sesión, consultas periódicas, fases compartidas y bip del termómetro. |
| `frontend/src/components/uci/EscenaUci.tsx`, `EntornoUci.tsx`, `EquipoUci.tsx`, `PacienteEscenaUci.tsx`, `PersonajeTriaje.tsx` | Sala, instrumental, monitor, cuerpo articulado, manta y personal. |
| `frontend/src/components/uci/TrasladoEscenaUci.tsx`, `ControlesUci.tsx`, `CamaraUci.tsx`, `navegacionUci.ts`, `tiposEscenaUci.ts`, `hooks/useAnimatedTraslado.ts` | Rutas, traslado y egreso, control del encuadre y animaciones. |
| `backend/scripts/uci-api.test.mjs`, `frontend/scripts/uci-flujo.test.mjs`, `uci-colisiones.test.mjs` y `uci-navegador.mjs` | API, fases, colisiones y pruebas de navegador. |

## Suposiciones de implementación

- La cama se asigna después de la aceptación en la cola. Una URL de triaje pendiente abre el caso para que el personal elija.
- El trazo del monitor se sincroniza con el pulso disponible. El equipo transmite signos escalares. Integrar una forma de onda de diagnóstico requeriría un contrato de hardware adicional.
- Se emplea el esqueleto local de MediSync. La visualización ajusta talla, complexión y tres variantes de edad de forma aproximada. La interfaz muestra sexo cuando está presente en los datos.
- El acceso desde dispositivos físicos, la equivalencia de categorías clínicas y la frecuencia de actualización deben validarse con el equipo a cargo antes del uso en atención.

## Comprobación

- `node --test frontend/scripts/uci-colisiones.test.mjs frontend/scripts/uci-flujo.test.mjs` prueba las rutas de ida y vuelta, el paso sobre la baranda, los huesos de las piernas y las fases de medición.
- `node --test backend/scripts/uci-api.test.mjs` usa una API aislada con `UCI_TEST_API` y `UCI_TEST_EQUIPO` para las pruebas de roles, concurrencia y captura.
- `node frontend/scripts/uci-navegador.mjs` usa el frontend y la API locales mediante `MEDISYNC_WEB`, `MEDISYNC_API` e `IOT_UCI_TOKEN`. La prueba utiliza el proveedor controlado de triaje y guarda sus capturas y el resultado en `MEDISYNC_QA` o `test-results/uci-v3`.

La verificación local completó el recorrido de triaje ALTA a egreso con un perfil de Enfermería, el registro por sensor, la vía manual, el cambio de cama con cancelación, la propuesta MEDIA desde el historial y la cola con las cuatro camas ocupadas. Se comprobó el panel móvil de 390 × 844 y la navegación de login, recarga, edición, PDF y eliminación. Las pruebas automáticas muestrearon 4 816 posiciones del recorrido de enfermería y camilla, además de la transferencia y los huesos de ambas piernas.

Playwright usó una base aislada, datos de control y WebGL por software. En una prueba adicional, Chrome con aceleración NVIDIA GeForce RTX 4050 Laptop promedió 117,7 fps durante 3,5 s, con cuatro camas ocupadas, vista general y resolución de 1366 × 818. La validación con sensores físicos, visor y otros equipos queda pendiente.

La carpeta de evidencias contiene `01-cola.png`, `02-traslado.png`, `03-cama-ocupada.png`, `04-midiendo.png`, `05-resultado.png`, `06-sala-llena.png`, `07-movil.png` y los resultados `navegador.json`, `colisiones.txt`, `backend-uci.txt`, `emulador.txt` y `rendimiento.json`.
