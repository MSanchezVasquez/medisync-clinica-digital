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
