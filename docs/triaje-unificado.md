# Triaje unificado de MediSync Perú

En Inicio, selecciona **Nueva consulta**. Las siete páginas guían la llegada, identificación, antropometría, entrevista, evaluación, resultado y derivación. El operador ingresa el DNI, verifica la ficha y escribe o dicta los síntomas.

## Captura y evaluación

- El backend genera y guarda una captura con peso, talla, pulso, temperatura y SpO₂. La antropometría revela el peso y la talla cuando se completa la animación. La entrevista muestra cada signo cuando se estabiliza y marca el origen **Automático**.
- La recarga conserva la captura y el borrador en la sesión de la pestaña. **Atrás** restaura la etapa y elimina los datos que dependen de una etapa posterior. Volver a la etapa de captura o repetirla solicita valores nuevos.
- La IA recibe síntomas, edad, peso, talla y signos. La pantalla conserva el borrador ante errores del proveedor y permite reintentar. La clave y los modelos se configuran en el backend. `GET /api/estado-ia` devuelve su estado.
- Resultado muestra urgencia, especialidad y recomendación. El paciente recibe la pulsera del color de urgencia. En Derivación se guarda la ficha y se ofrece el PDF. El historial permite editar el mismo registro o eliminarlo de acuerdo con su estado.
- **ALTA** se agrega automáticamente a la cola de UCI. **MEDIA** permite una propuesta por el equipo. **Continuar en la UCI** para una urgencia alta asigna la primera cama libre con los roles Administrador, Médico o Enfermero.

## Componentes

| Componente | Función |
| --- | --- |
| `Triaje.tsx` y `HojaTriaje.tsx` | Páginas, acciones, confirmaciones y datos de solo lectura. |
| `triajeEstado.ts` y `triajeApi.ts` | Borrador, transiciones, captura, persistencia y conexión con la API. |
| `mediciones.service.ts` y `triaje.controller.ts` | Generación, origen, hora y valores canónicos de la captura. |
| `EstacionTriaje3D.tsx`, `CoreografiaTriaje.tsx` y `navegacionTriaje.ts` | Escena, recorridos, sensores de la escena y colocación de la pulsera. |

La interfaz está vinculada a los ingresos de la [UCI virtual](ta5-uci-virtual.md). El detalle del despliegue local, las pruebas, las licencias y las medidas de ejemplo se documentan allí.
