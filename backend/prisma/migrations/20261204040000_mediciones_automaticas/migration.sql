ALTER TYPE "OrigenMedicionUci" ADD VALUE 'AUTOMATICA';

CREATE TABLE "CapturaMedicion" (
  "id" TEXT PRIMARY KEY,
  "usuarioId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "edad" INTEGER NOT NULL CHECK ("edad" BETWEEN 0 AND 130),
  "datos" JSONB NOT NULL,
  "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "CapturaMedicion_usuarioId_idx" ON "CapturaMedicion" ("usuarioId");
