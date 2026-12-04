import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
const motor = process.env.MEDISYNC_PGLITE;

test(
  "relleno de UCI: recupera altas recientes sin duplicar ni reabrir egresos",
  { skip: !motor },
  async () => {
    const { PGlite } = await import(pathToFileURL(motor));
    const db = await PGlite.create();
    const migraciones = new URL("../prisma/migrations/", import.meta.url);
    const nombreRelleno = "20261204050000_rellenar_uci";
    const previas = (await readdir(migraciones, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && entry.name < nombreRelleno)
      .map((entry) => entry.name)
      .sort();
    const lote = randomUUID() + ":";
    const ids = [
      "antiguo",
      "egresado",
      "ficticio",
      "hora",
      "media",
      "reciente",
    ].map((nombre) => lote + nombre);
    const migracion = await readFile(
      new URL(
        "../prisma/migrations/20261204050000_rellenar_uci/migration.sql",
        import.meta.url,
      ),
      "utf8",
    );
    const monitor = {
      frecuenciaCardiaca: 80,
      temperatura: 37,
      spo2: 97,
      timestamp: new Date().toISOString(),
    };
    const perfiles = [
      ["ALTA", 25, false, null],
      ["ALTA", 0, false, null],
      ["ALTA", 0, true, null],
      ["ALTA", 0, false, { monitor: { ...monitor, timestamp: "inválida" } }],
      ["MEDIA", 0, false, null],
      ["ALTA", 0, false, { origen: "AUTOMATICA", monitor }],
    ];
    try {
      for (const nombre of previas)
        await db.exec(
          await readFile(
            new URL(nombre + "/migration.sql", migraciones),
            "utf8",
          ),
        );
      for (const [
        i,
        [urgencia, horas, simulado, mediciones],
      ] of perfiles.entries()) {
        await db.query(
          `
        INSERT INTO "Triaje" (id,dni,sintomas,urgencia,especialidad,recomendacion,fecha,simulado,mediciones)
        VALUES ($1,'90000001','Control QA',$2,'QA','QA',
          (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - make_interval(hours => $3),$4,$5)
      `,
          [ids[i], urgencia, horas, simulado, mediciones],
        );
      }
      await db.query(
        `INSERT INTO "IngresoUci" (id,"triajeId",estado,origen,"ingresadoEn","egresadoEn") VALUES ($1,$2,'EGRESADO','TRIAJE_ALTA',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        [lote + "registro", ids[1]],
      );
      await db.exec(migracion);
      await db.exec(migracion);
      const { rows } = await db.query(
        `
      SELECT split_part(t.id, ':', 2) AS caso, i.estado, m.origen, m.pulso, m.temperatura, m.spo2
      FROM "Triaje" t LEFT JOIN "IngresoUci" i ON i."triajeId"=t.id
      LEFT JOIN "MedicionUci" m ON m."ingresoId"=i.id WHERE t.id = ANY($1) ORDER BY t.id
    `,
        [ids],
      );
      assert.deepEqual(
        rows.map(({ caso, estado }) => [caso, estado]),
        [
          ["antiguo", null],
          ["egresado", "EGRESADO"],
          ["ficticio", null],
          ["hora", "PENDIENTE"],
          ["media", null],
          ["reciente", "PENDIENTE"],
        ],
      );
      assert.equal(
        rows.find(({ caso }) => caso === "reciente").origen,
        "AUTOMATICA",
      );
      assert.equal(rows.find(({ caso }) => caso === "hora").origen, null);
      console.log(JSON.stringify(rows));
    } finally {
      await db.close();
    }
  },
);
