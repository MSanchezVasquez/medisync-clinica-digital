ALTER TABLE "Triaje"
    ADD COLUMN "sexo" TEXT,
    ADD COLUMN "mediciones" JSONB,
    ADD COLUMN "simulado" BOOLEAN NOT NULL DEFAULT false;
