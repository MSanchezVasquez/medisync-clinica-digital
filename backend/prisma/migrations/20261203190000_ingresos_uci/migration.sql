
CREATE TYPE "EstadoIngresoUci" AS ENUM ('PENDIENTE', 'EN_CAMA', 'EGRESADO');
CREATE TYPE "OrigenIngresoUci" AS ENUM ('TRIAJE_ALTA', 'PROPUESTO_MANUAL');
CREATE TYPE "OrigenMedicionUci" AS ENUM ('SENSOR', 'MANUAL');

CREATE TABLE "IngresoUci" (
  "id" TEXT PRIMARY KEY,
  "triajeId" TEXT NOT NULL REFERENCES "Triaje"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "pacienteDni" TEXT,
  "estado" "EstadoIngresoUci" NOT NULL DEFAULT 'PENDIENTE',
  "origen" "OrigenIngresoUci" NOT NULL,
  "cama" INTEGER,
  "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ingresadoEn" TIMESTAMP(3),
  "egresadoEn" TIMESTAMP(3),
  "aceptadoPorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "solicitudId" TEXT,
  "solicitadaEn" TIMESTAMP(3),
  "solicitadaPorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "IngresoUci_cama_rango" CHECK ("cama" IS NULL OR "cama" BETWEEN 1 AND 4),
  CONSTRAINT "IngresoUci_estado_cama" CHECK (
    ("estado" = 'EN_CAMA' AND "cama" IS NOT NULL AND "ingresadoEn" IS NOT NULL AND "egresadoEn" IS NULL)
    OR ("estado" = 'PENDIENTE' AND "cama" IS NULL AND "ingresadoEn" IS NULL AND "egresadoEn" IS NULL)
    OR ("estado" = 'EGRESADO' AND "cama" IS NULL AND "ingresadoEn" IS NOT NULL AND "egresadoEn" IS NOT NULL)
  )
);

CREATE TABLE "MedicionUci" (
  "id" TEXT PRIMARY KEY,
  "ingresoId" TEXT NOT NULL REFERENCES "IngresoUci"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "pulso" DOUBLE PRECISION NOT NULL,
  "temperatura" DOUBLE PRECISION NOT NULL,
  "spo2" DOUBLE PRECISION NOT NULL,
  "origen" "OrigenMedicionUci" NOT NULL,
  "tomadaPorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "tomadaEn" TIMESTAMP(3) NOT NULL,
  "inicial" BOOLEAN NOT NULL DEFAULT false,
  "detalle" JSONB,
  "solicitudId" TEXT
);

CREATE UNIQUE INDEX "IngresoUci_activo_triaje" ON "IngresoUci" ("triajeId") WHERE "estado" IN ('PENDIENTE', 'EN_CAMA');
CREATE UNIQUE INDEX "IngresoUci_ocupado_cama" ON "IngresoUci" ("cama") WHERE "estado" = 'EN_CAMA';
CREATE UNIQUE INDEX "IngresoUci_ocupado_paciente" ON "IngresoUci" ("pacienteDni") WHERE "estado" = 'EN_CAMA' AND "pacienteDni" IS NOT NULL;
CREATE UNIQUE INDEX "MedicionUci_una_inicial" ON "MedicionUci" ("ingresoId") WHERE "inicial";
CREATE UNIQUE INDEX "MedicionUci_solicitudId_key" ON "MedicionUci" ("solicitudId");
CREATE INDEX "IngresoUci_triajeId_idx" ON "IngresoUci" ("triajeId");
CREATE INDEX "IngresoUci_estado_creadoEn_idx" ON "IngresoUci" ("estado", "creadoEn");
CREATE INDEX "MedicionUci_ingresoId_tomadaEn_idx" ON "MedicionUci" ("ingresoId", "tomadaEn");
