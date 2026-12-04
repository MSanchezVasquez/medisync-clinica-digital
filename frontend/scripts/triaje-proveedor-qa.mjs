const original = globalThis.fetch;
globalThis.fetch = async (input, opciones) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.hostname === 'generativelanguage.googleapis.com') {
    if (opciones?.method === 'GET')
      return Response.json({ supportedGenerationMethods: ['generateContent'] });
    const body = JSON.parse(opciones?.body ?? '{}');
    const texto = body.contents?.[0]?.parts?.[0]?.text ?? '';
    const urgencia = /QA (ALTA|MEDIA|BAJA|NULA)\b/.exec(texto)?.[1];
    if (!urgencia)
      return Response.json({ error: { status: 'RESOURCE_EXHAUSTED' } }, { status: 429 });
    const signos = /<mediciones>([\s\S]+)<\/mediciones>/.exec(texto)?.[1] ?? '';
    if (
      !['Temperatura', 'SpO₂', 'Pulso', 'Peso', 'Talla'].every((nombre) => signos.includes(nombre))
    )
      return Response.json({ error: { status: 'INVALID_ARGUMENT' } }, { status: 400 });
    await new Promise((ok) => setTimeout(ok, 2400));
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  urgencia,
                  especialidad: 'Especialidad de control QA',
                  recomendacion: 'Salida del proveedor de pruebas.',
                  motivo: 'Caso controlado para pruebas de integración.',
                }),
              },
            ],
          },
        },
      ],
    });
  }
  if (url.hostname === 'eldni.com') return new Response('', { status: 503 });
  if (['127.0.0.1', 'localhost'].includes(url.hostname)) return original(input, opciones);
  throw new Error('El proceso de pruebas solo permite conexiones locales.');
};
