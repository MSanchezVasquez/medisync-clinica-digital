
# Triaje unificado de MediSync Perú

## Cambios por archivo

| Archivo o componente | Cambio |
| --- | --- |
| frontend/src/pages/Triaje.tsx y App.tsx | Una ruta y siete páginas. Controlan navegación, confirmación de salida, cancelación de solicitudes y reevaluación. |
| frontend/src/services/triajeEstado.ts | Valida cada etapa, conserva la fuente y la hora de cada signo y restaura los snapshots de datos y escena. |
| frontend/src/services/triajeApi.ts | Consulta DNI, solicita evaluación con síntomas y mediciones y crea o actualiza el registro al derivar. |
| frontend/src/components/HojaTriaje.tsx y ControlesTriaje.tsx | Tarjeta por etapa con acciones fijas, resumen compacto, hoja completa y controles sobre la escena. |
| frontend/src/components/ProtectedRoute.tsx y frontend/src/triaje.css | Cabina ajustada al espacio disponible debajo de la cabecera, con desplazamiento interno de la tarjeta. |
| frontend/src/hooks/useEstacionTriaje.ts y backend/src/controllers/estacion.controller.ts | Arrendamiento temporal de DISP-TRIAJE-01 por consulta, autenticación del publicador y descarte de lecturas de otras sesiones. |
| iot-device/iot-simulador.js | El puente de la estación reenvía los valores que suministra el dispositivo. El publicador de Cama 4 sigue separado. |
| frontend/src/pages/UciVirtual.tsx y frontend/src/hooks/useSenalUci.ts | Cama 5 recibe la captura del registro de origen y mantiene la misma lectura al cortar, reconectar o recargar. |
| frontend/src/components/uci/EstacionTriaje3D.tsx, EfectosTriaje.tsx y EntornoTriaje.tsx | Resolución a DPR del dispositivo, color sRGB, posprocesado a resolución nativa y texturas de pantalla de mayor resolución. |
| frontend/src/components/uci/navegacionTriaje.ts, CoreografiaTriaje.tsx y MarcadoresSala.tsx | Anclas, trayectorias, cápsulas, puertas, recorrido curvo de la camilla y visualización de colisiones. |
| backend/src/env.ts, backend/src/ai/aiService.ts y backend/src/controllers/ia.controller.ts | Carga estable de entorno, respuesta estructurada, verificación remota y reporte seguro de causas. |
| backend/src/controllers/dni.controller.ts y triaje.controller.ts | El fallo de DNI abre la captura manual. El registro conserva la procedencia y la hora de cada medición. |
| frontend/scripts/triaje-estado.test.mjs, triaje-colisiones.test.mjs y triaje-navegador.mjs | Casos de prueba del reductor, colisiones y flujo completo con navegador e infraestructura local. |

## Causa raíz de Gemini

En la instancia anterior, GET /api/estado-ia devolvía HTTP 503 con {"activo":false}. POST /api/triaje devolvía HTTP 503 con código CONFIGURACION y el mensaje «El servidor no tiene configurada la API key de Gemini». El archivo backend/.env y la variable GEMINI_API_KEY estaban ausentes en el entorno de ejecución. La solicitud se detenía antes de llamar a Google, por lo que no había un error remoto que atribuir a una clave, modelo o cuota.

El backend ahora busca el archivo .env de backend y, como respaldo, el de la raíz por ruta relativa al módulo. El entorno del proceso mantiene prioridad. La comprobación de arranque consulta los metadatos del modelo con credenciales, exige que admita generateContent y cachea el resultado por 60 segundos. Una evaluación efectiva también actualiza ese estado. La respuesta de error incluye el motivo y, cuando existe, el código HTTP y el estado canónico del proveedor. El servidor usa el modelo predeterminado indicado en backend/.env.example y permite sobrescribirlo mediante GEMINI_MODEL. [Catálogo oficial de modelos](https://ai.google.dev/gemini-api/docs/models)

La instancia actual devuelve explícitamente motivo sin_clave. El entorno aislado de pruebas comprueba disponibilidad y genera resultados mediante un proveedor controlado. Queda pendiente verificar con una clave válida en backend/.env y el proyecto de Google que usará la aplicación.

## Causas de la imagen borrosa

La versión anterior reducía el pixel ratio del compositor a 0,85, reducía el DPR en móviles y renderizado por software y usaba mapas de monitor de 768 × 460. También aplicaba una viñeta y usaba un umbral de bloom que afectaba más áreas. Ahora el renderer y el compositor comparten DPR, el diseño observa dimensiones enteras del contenedor y el monitor se dibuja desde 1024 × 512 por DPR con mipmaps y anisotropía. La escena usa NeutralToneMapping y sRGB. Se mantuvo el mapa de sombras de 2048 y se redujo el radio. El render por software reduce la frecuencia y los efectos antes de reducir la resolución por FPS críticos.

## Suposiciones y pendientes

- El operador revisa la evaluación antes de confirmar la derivación. Los rangos del formulario validan entradas y mediciones del dispositivo. No se implementó un protocolo clínico autónomo.
- Cada instancia de backend opera una estación física con reloj sincronizado. El puente admite un archivo de salida del dispositivo. Hace falta configurar el equipo y su token para probarlo con pacientes y hardware de destino.
- El arrendamiento del dispositivo tiene vigencia corta y vive en memoria. Para varias réplicas de backend, se requiere almacenamiento compartido de las sesiones de estación.
- Cama 5 retiene la lectura de ingreso y su procedencia. La recepción de lecturas posteriores necesita un dispositivo propio asociado a la cama y al ingreso.
- Se conservó la compatibilidad de registros históricos. Una reevaluación exige capturas nuevas cuando la ficha anterior contiene valores históricos generados por versiones de prueba.
- La escena mantiene el modelo y las animaciones originales, licenciados según frontend/public/triaje/LICENCIA.md.

## Reproducción de la verificación

~~~powershell
node --test frontend/scripts/triaje-estado.test.mjs frontend/scripts/triaje-colisiones.test.mjs
pnpm --dir frontend lint
pnpm --dir frontend build
pnpm --dir backend test
~~~

La prueba de colisiones recorre la misma descripción de escena que el render y muestrea posiciones a intervalo fijo. Compara cápsulas contra cajas, comprueba separación entre personajes y verifica los límites de cámara. El modo /triaje?debug=colisiones superpone las cajas, anclas, recorridos y cápsulas.

La prueba de navegador se ejecuta contra una base temporal que contiene el seed del proyecto. El script frontend/scripts/triaje-proveedor-qa.mjs se importa **solo** en el proceso local de pruebas. Intercepta los proveedores externos y valida que la solicitud a Gemini contenga mediciones. El navegador conserva la API real de Express y las escrituras de PostgreSQL. Se pueden pasar MEDISYNC_WEB, MEDISYNC_API, MEDISYNC_QA e IOT_TRIAJE_TOKEN al script frontend/scripts/triaje-navegador.mjs.

Pasaron 21 pruebas de backend y 9 del frontend. Chrome verificó el alta por estación y por captura manual, el cambio de urgencia por reevaluación con el mismo identificador, la respuesta de cuota y su reintento, el historial, el PDF, la eliminación y la reconexión de Cama 5. Vite emitió avisos de tamaño de algunos módulos y completó la compilación.

La matriz visual cubre las siete páginas a 1366 × 768, 1920 × 1080 y 390 × 844, con los perfiles DPR 1 y 2. El informe de capturas registra el DPR efectivo del canvas. El perfil de captura fija el DPR para revisar la nitidez. La ejecución con calidad adaptativa confirmó que el render por software puede bajar de DPR 2 a 1,25 cuando se sostiene un rendimiento crítico.
