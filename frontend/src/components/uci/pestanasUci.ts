export const pestanasUci = ['Paciente', 'Signos vitales', 'Síntomas', 'Cola de ingreso'] as const;
export type PestanaUci = (typeof pestanasUci)[number];
