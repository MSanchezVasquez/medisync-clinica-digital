-- Deriva registros recientes guardados antes de que existiera la integración.
-- Los ingresos ya atendidos, incluso si egresaron, conservan su estado.
WITH altas AS (
  SELECT t.*
  FROM "Triaje" t
  WHERE t."urgencia" = 'ALTA' AND NOT t."simulado"
    AND t."fecha" >= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '24 hours'
    AND NOT EXISTS (SELECT 1 FROM "IngresoUci" i WHERE i."triajeId" = t.id)
), pendientes AS (
  INSERT INTO "IngresoUci" ("id", "triajeId", "pacienteDni", "estado", "origen", "creadoEn")
  SELECT gen_random_uuid()::text, a."id",
    CASE WHEN a."dni" ~ '^[0-9]{8}$' THEN a."dni" END,
    'PENDIENTE', 'TRIAJE_ALTA', a."fecha"
  FROM altas a
  ON CONFLICT DO NOTHING
  RETURNING id, "triajeId"
), detalles AS (
  SELECT p.id, a."medicoId", a."mediciones"->>'origen' AS origen,
    a."mediciones"->'monitor' AS monitor
  FROM pendientes p JOIN altas a ON a.id = p."triajeId"
), lecturas AS (
  SELECT id, "medicoId", origen, monitor,
    CASE WHEN jsonb_typeof(monitor->'frecuenciaCardiaca') = 'number'
      THEN (monitor->>'frecuenciaCardiaca')::double precision END AS pulso,
    CASE WHEN jsonb_typeof(monitor->'temperatura') = 'number'
      THEN (monitor->>'temperatura')::double precision END AS temperatura,
    CASE WHEN jsonb_typeof(monitor->'spo2') = 'number'
      THEN (monitor->>'spo2')::double precision END AS spo2,
    CASE WHEN pg_input_is_valid(monitor->>'timestamp', 'timestamp with time zone')
      THEN (monitor->>'timestamp')::timestamptz AT TIME ZONE 'UTC' END AS tomada
  FROM detalles
)
INSERT INTO "MedicionUci" ("id", "ingresoId", "pulso", "temperatura", "spo2", "origen", "tomadaPorId", "tomadaEn", "inicial", "detalle")
SELECT gen_random_uuid()::text, id, pulso, temperatura, spo2,
  CASE WHEN origen = 'AUTOMATICA' THEN 'AUTOMATICA'::"OrigenMedicionUci"
    WHEN monitor->'fuentes' @> '{"frecuenciaCardiaca":"sensor","temperatura":"sensor","spo2":"sensor"}' THEN 'SENSOR'::"OrigenMedicionUci"
    ELSE 'MANUAL'::"OrigenMedicionUci" END,
  "medicoId", tomada, TRUE, jsonb_build_object('fuentes', monitor->'fuentes', 'estables', monitor->'estables')
FROM lecturas
WHERE pulso BETWEEN 1 AND 300 AND temperatura BETWEEN 20 AND 50 AND spo2 BETWEEN 0 AND 100 AND tomada IS NOT NULL;
