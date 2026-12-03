# Triaje unificado de MediSync Perú

## Mapa de implementación

- `pages/Triaje.tsx` monta la consulta única y convierte los enlaces de práctica anteriores.
- `components/TriajeDePractica.tsx` se retira como pantalla. La recepción y los sensores pasan al flujo compartido.
- `services/flujoTriajeUci.ts` conserva los contratos de las rutas y la compatibilidad con casos anteriores.
- `ResumenTriaje` y `MedicionesTriaje` se reutilizan dentro de la hoja y la UCI.
- `pages/Dashboard.tsx` muestra la sala y el estado de sesión de la consulta.
- `pages/UciVirtual.tsx` recibe los signos de ingreso en Cama 5.
- `EscenaUci`, `ControlesUci` y `LimiteEscena` mantienen la interacción de la UCI. El límite también protege la nueva recepción.
- `useSimulacionSenal` y `useTelemetriaIoT` conservan las fuentes de Cama 5 y Cama 4, respectivamente.
- Los signos simulados son para demostración. La clasificación y el contexto deben quedar identificados en el resultado.

## Componentes y contratos

| Archivo | Función en el recorrido |
| --- | --- |
| frontend/src/pages/Triaje.tsx | Pantalla para paciente real, demostración y edición. Controla reproducción, solicitudes y navegación. |
| frontend/src/services/triajeEstado.ts | Máquina de estados con transcripción y sensores en paralelo. Guarda checkpoints, horas de estabilización y contexto de ingreso. |
| frontend/src/services/triajeApi.ts | Identificación, evaluación con contexto, guardado idempotente y actualización de registros. |
| frontend/src/components/HojaTriaje.tsx | Ficha con identidad, antropometría, transcripción, sensores, clasificación y destino. |
| frontend/src/components/MedicionesTriaje.tsx | Mediciones de ingreso con horas individuales cuando están disponibles. |
| frontend/src/hooks/useDictadoTriaje.ts y useSonidoTriaje.ts | Dictado en español de Perú, escritura manual y tonos sintetizados con activación explícita. |
| frontend/src/components/uci/EstacionTriaje3D.tsx y LimiteEscena.tsx | Carga diferida, calidad adaptativa, movimiento reducido y alternativa HTML. |
| frontend/src/components/uci/CamaraTriaje.tsx y CoreografiaTriaje.tsx | Planos por etapa, cámara libre, colocación de sensores y recorrido a los cuatro destinos. |
| frontend/src/components/uci/EntornoTriaje.tsx y EfectosTriaje.tsx | Sala, iluminación, sombras, monitor dibujado en vivo y postprocesado. |
| frontend/src/components/uci/PersonajeTriaje.tsx | Carga Meshopt, esqueletos por instancia, mezcla de clips y movimiento facial. |
| frontend/scripts/generar-personaje-triaje.mjs | Genera localmente el GLB con 13 huesos y 11 clips. |
| frontend/src/pages/Dashboard.tsx | Acceso a la Sala de triaje, recuperación de consulta e historial. |
| frontend/src/pages/UciVirtual.tsx y frontend/src/services/flujoTriajeUci.ts | Enlaces anteriores, ingreso a la Cama 5 con captura de signos y compatibilidad con Cama 4. |
| backend/src/controllers/dni.controller.ts | Identifica la ficha de respaldo del proveedor. |
| backend/src/controllers/ia.controller.ts y backend/src/ai/contextoMediciones.ts | Validan y formatean las mediciones que acompañan a los síntomas. |
| backend/src/ai/aiService.ts, promptLibrary.ts y types.ts | Contexto separado en el prompt y motivo opcional en la respuesta. |
| backend/src/controllers/triaje.controller.ts | Persiste la captura y evita duplicados al reintentar la consulta. |
| backend/prisma/schema.prisma y migrations/20261203000000_captura_ingreso_triaje/migration.sql | Agregan sexo, mediciones y el indicador de simulación a PostgreSQL. |
| frontend/scripts/triaje-estado.test.mjs y triaje-navegador.mjs | Pruebas del reductor y del recorrido en Chrome con datos ficticios. |

## Suposiciones

- Los tres perfiles de demostración tienen mediciones objetivo fijas. La recepción en modo paciente real calcula peso, talla y signos simulados a partir del DNI. En una ficha de respaldo, la edad y el sexo también son simulados. Cuando la ficha de un proveedor real llega incompleta, el operador consigna los datos demográficos faltantes.
- La pestaña conserva la consulta, el resultado y la captura de ingreso en sessionStorage. Al recargar una animación se vuelve al checkpoint anterior. Una evaluación interrumpida por una recarga vuelve a la entrevista con los síntomas y las mediciones conservados.
- «Ir a observación» confirma la llegada a ese destino dentro del recorrido. Cama 5 permite seguimiento de prioridad media y es el destino de urgencia alta. La acción del panel abre la UCI a partir de la captura. La telemetría de la Cama 4 proviene del emulador existente.
- Chrome con renderizado por software utiliza la calidad básica. Los demás equipos ajustan los efectos según el tipo de dispositivo y el rendimiento observado. Los objetivos de 60 fps en escritorio y 30 fps en móvil se deben medir en hardware físico.

## Backend y despliegue

- Aplicar la migración aditiva con Prisma antes de desplegar la API sobre una base existente. Los registros anteriores siguen siendo compatibles con campos de captura ausentes.
- La verificación local usa la API de demostración, un doble de búsqueda y clasificación para el escenario ficticio de paciente real, y guardado real en una base temporal. Queda por validar el proveedor de DNI y Gemini con credenciales del entorno de destino. El flujo de demostración con texto personalizado requiere Gemini configurado.
- Una integración con sensores reales y las reglas opcionales de escalamiento requieren validación clínica.

## Licencias de los recursos

- El personaje, el rig, los clips, la geometría de la sala, los rótulos, los monitores y los tonos se generaron con código de MediSync, bajo ISC.
- Three.js y Meshoptimizer usan MIT. El archivo GLB usa compresión Meshopt sin pérdida y pesa 607 012 bytes. [Especificación EXT_meshopt_compression](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Vendor/EXT_meshopt_compression)
- La procedencia se detalla en frontend/public/triaje/LICENCIA.md.

## Verificación local

Con el frontend, la API, el emulador y una base de pruebas disponibles, ejecutar desde la raíz. La cuenta de prueba se toma del seed de la base de pruebas.

~~~powershell
node --test frontend/scripts/triaje-estado.test.mjs
pnpm --dir frontend lint
pnpm --dir frontend build
pnpm --dir backend test

$env:MEDISYNC_WEB = 'http://127.0.0.1:5190'
$env:MEDISYNC_API = 'http://127.0.0.1:3026/api'
$env:MEDISYNC_QA = 'ruta-de-salida-de-las-capturas'
node frontend/scripts/triaje-navegador.mjs
~~~

Se puede indicar un Chrome instalado mediante MEDISYNC_CHROME. El informe resultado-e2e.json y las capturas documentan Inicio, las siete etapas, los cuatro destinos, la continuidad tras cortar la señal en Cama 5, la telemetría de Cama 4 y la alternativa móvil.

La ejecución del 3 de diciembre de 2026 completó cinco pruebas del reductor y dieciséis de la API. Pasaron ESLint, TypeScript y la compilación de producción. Vite informó que algunos paquetes JavaScript superan 500 kB minificados.

Chrome completó BAJA, NULA y ALTA con los tres DNI ficticios del backend, y MEDIA en modo paciente real con respuestas de prueba para DNI e IA. El navegador verificó inicio de sesión, recargas, descarga PDF, actualización del mismo registro, eliminación tras reevaluación NULA, telemetría simulada de las dos camas y finalización móvil sin WebGL ni micrófono.
