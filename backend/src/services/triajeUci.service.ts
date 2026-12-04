
import type { Prisma, Triaje } from '@prisma/client';
import { crearIngreso, dniDePaciente, ErrorUci, lecturaInicial } from './uci.service.js';

export async function sincronizarIngresoDeTriaje(tx: Prisma.TransactionClient, triaje: Triaje) {
  const vigente = await tx.ingresoUci.findFirst({
    where: { triajeId: triaje.id, estado: { not: 'EGRESADO' } },
  });
  const dni = dniDePaciente(triaje.dni);
  if (vigente?.estado === 'EN_CAMA') {
    if (vigente.pacienteDni !== dni) throw new ErrorUci(409, 'El paciente tiene una cama asignada. El DNI no se puede cambiar durante el ingreso.');
    return;
  }
  const alta = !triaje.simulado && triaje.urgencia === 'ALTA';
  if (!vigente) {
    if (alta) await crearIngreso(tx, triaje, 'TRIAJE_ALTA');
    return;
  }
  const manualValido = !triaje.simulado && triaje.urgencia === 'MEDIA' && vigente.origen === 'PROPUESTO_MANUAL';
  if (!alta && !manualValido) {
    await tx.ingresoUci.delete({ where: { id: vigente.id } });
    return;
  }
  await tx.ingresoUci.update({ where: { id: vigente.id }, data: { pacienteDni: dni } });
  const inicial = lecturaInicial(triaje);
  await tx.medicionUci.deleteMany({ where: { ingresoId: vigente.id, inicial: true } });
  if (inicial) await tx.medicionUci.create({ data: { ...inicial, ingresoId: vigente.id } });
}
