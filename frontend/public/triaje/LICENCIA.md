
# Personaje de triaje

`personaje.glb` es un modelo original creado mediante el generador
`frontend/scripts/generar-personaje-triaje.mjs`. La geometría, los materiales,
el esqueleto, las animaciones y los morph targets se generan localmente y
no incorporan modelos, texturas ni sonidos de terceros. El modelo y el
generador se distribuyen bajo ISC, la licencia declarada en el paquete raíz
de MediSync. Three.js, utilizado para generar y cargar el modelo, se
distribuye bajo MIT. El generador comprime las mallas con Meshoptimizer
(MIT) mediante la extensión glTF EXT_meshopt_compression. Los tonos se
sintetizan con Web Audio y forman parte del código de MediSync (ISC).
