import { mkdir, writeFile } from 'node:fs/promises';
import {
  AnimationClip,
  Bone,
  BufferAttribute,
  Group,
  MeshStandardMaterial,
  Quaternion,
  QuaternionKeyframeTrack,
  Euler,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  CapsuleGeometry,
  BoxGeometry,
  Vector3,
} from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    void blob.arrayBuffer().then((buffer) => {
      this.result = buffer;
      this.onloadend?.();
    });
  }
};
const objeto = new Group();
const huesos = [];
const piezaPorMaterial = new Map();
function hueso(nombre, padre, x, y, z = 0) {
  const bone = new Bone();
  bone.name = nombre;
  bone.position.set(x, y, z);
  (padre ?? objeto).add(bone);
  huesos.push(bone);
  return bone;
}
const pelvis = hueso('pelvis', null, 0, 0.95);
const torso = hueso('torso', pelvis, 0, 0.09);
const cabeza = hueso('cabeza', torso, 0, 0.49);
const izq = hueso('brazoI', torso, -0.217, 0.38);
const der = hueso('brazoD', torso, 0.217, 0.38);
const anteI = hueso('anteI', izq, 0, -0.258);
const anteD = hueso('anteD', der, 0, -0.258);
const pierI = hueso('musloI', pelvis, -0.104, -0.04);
const pierD = hueso('musloD', pelvis, 0.104, -0.04);
const pantI = hueso('pantI', pierI, 0, -0.405);
const pantD = hueso('pantD', pierD, 0, -0.405);
const pieI = hueso('pieI', pantI, 0, -0.397);
const pieD = hueso('pieD', pantD, 0, -0.397);
objeto.updateMatrixWorld(true);
const rig = new Skeleton(huesos);

const esfera = (x, y, z) => new SphereGeometry(1, 14, 9).scale(x, y, z);
const capsula = (radio, longitud, x = 1, z = 1) =>
  new CapsuleGeometry(radio, longitud, 4, 12).scale(x, 1, z);
function pieza(geometria, articulacion, material, x, y, z, forma) {
  const centro = articulacion.getWorldPosition(new Vector3());
  const g = geometria.index ? geometria.toNonIndexed() : geometria;
  g.translate(centro.x + x, centro.y + y, centro.z + z);
  const vertex = g.getAttribute('position');
  const indices = new Uint16Array(vertex.count * 4);
  const pesos = new Float32Array(vertex.count * 4);
  const deltas = new Float32Array(vertex.count * 3);
  for (let i = 0; i < vertex.count; i++) {
    indices[i * 4] = huesos.indexOf(articulacion);
    pesos[i * 4] = 1;
    if (forma === 'Parpadeo') deltas[i * 3 + 1] = (centro.y + y - vertex.getY(i)) * 0.96;
    if (forma === 'Mandibula') deltas[i * 3 + 1] = -0.025;
  }
  g.setAttribute('skinIndex', new BufferAttribute(indices, 4));
  g.setAttribute('skinWeight', new BufferAttribute(pesos, 4));
  if (forma) {
    const variacion = new BufferAttribute(deltas, 3);
    variacion.name = forma;
    g.morphAttributes.position = [variacion];
    g.morphTargetsRelative = true;
  }
  const grupo = piezaPorMaterial.get(material) ?? [];
  grupo.push(g);
  piezaPorMaterial.set(material, grupo);
}
pieza(esfera(0.184, 0.13, 0.121), pelvis, 'pantalon', 0, 0.015, 0);
pieza(capsula(0.163, 0.175, 1.24, 0.68), torso, 'uniforme', 0, 0.195, 0);
pieza(esfera(0.094, 0.064, 0.024), torso, 'cuello', 0, 0.409, 0.1);
pieza(capsula(0.062, 0.045), cabeza, 'piel', 0, -0.012, 0);
pieza(esfera(0.133, 0.166, 0.121), cabeza, 'piel', 0, 0.111, 0);
pieza(esfera(0.14, 0.112, 0.126), cabeza, 'cabello', 0, 0.205, -0.018);
for (const lado of [-1, 1]) {
  pieza(esfera(0.028, 0.041, 0.03), cabeza, 'piel', lado * 0.127, 0.105, 0);
  pieza(esfera(0.023, 0.013, 0.012), cabeza, 'ojos', lado * 0.048, 0.133, 0.108, 'Parpadeo');
  pieza(esfera(0.009, 0.01, 0.006), cabeza, 'pupila', lado * 0.048, 0.133, 0.118, 'Parpadeo');
  pieza(esfera(0.029, 0.015, 0.01), cabeza, 'mejilla', lado * 0.074, 0.086, 0.101);
}
pieza(esfera(0.027, 0.032, 0.032), cabeza, 'piel', 0, 0.101, 0.113);
pieza(esfera(0.044, 0.009, 0.009), cabeza, 'labios', 0, 0.054, 0.109, 'Mandibula');
pieza(esfera(0.053, 0.036, 0.029), cabeza, 'menton', 0, 0.027, 0.079, 'Mandibula');
pieza(new BoxGeometry(0.074, 0.047, 0.016), torso, 'credencial', -0.083, 0.262, 0.112);
for (const brazo of [izq, der])
  pieza(capsula(0.059, 0.132, 1.03, 0.93), brazo, 'uniforme', 0, -0.106, 0);
for (const ante of [anteI, anteD]) {
  pieza(capsula(0.043, 0.165, 0.96, 0.97), ante, 'piel', 0, -0.108, 0);
  pieza(esfera(0.04, 0.06, 0.034), ante, 'piel', 0, -0.244, 0.011);
}
for (const muslo of [pierI, pierD])
  pieza(capsula(0.079, 0.268, 1, 0.94), muslo, 'pantalon', 0, -0.172, 0);
for (const pant of [pantI, pantD])
  pieza(capsula(0.064, 0.273, 1, 0.95), pant, 'pantalon', 0, -0.173, 0);
for (const pie of [pieI, pieD]) pieza(esfera(0.073, 0.053, 0.137), pie, 'zapatos', 0, -0.01, 0.051);

const paleta = {
  piel: '#d7aa89',
  menton: '#d7aa89',
  cabello: '#27282d',
  uniforme: '#1a6a73',
  pantalon: '#263747',
  cuello: '#d9f6ed',
  labios: '#854d49',
  ojos: '#f4f7ec',
  pupila: '#283842',
  mejilla: '#ca8b73',
  zapatos: '#202f34',
  credencial: '#dff4e9',
};
for (const [nombre, partes] of piezaPorMaterial) {
  const geometria = mergeGeometries(partes);
  if (geometria.morphAttributes.position)
    geometria.morphAttributes.position[0].name = ['ojos', 'pupila'].includes(nombre)
      ? 'Parpadeo'
      : 'Mandibula';
  const material = new MeshStandardMaterial({
    name: nombre,
    color: paleta[nombre],
    roughness: 0.84,
  });
  const skin = new SkinnedMesh(geometria, material);
  skin.name = nombre;
  skin.bind(rig);
  objeto.add(skin);
}

function clip(nombre, tiempo, poses) {
  const momentos = tiempo.map((t) => t * poses.duracion);
  const tracks = Object.entries(poses.bones).map(([bone, rotaciones]) => {
    const valores = rotaciones.flatMap(([x, y, z]) =>
      new Quaternion().setFromEuler(new Euler(x, y, z)).toArray()
    );
    return new QuaternionKeyframeTrack(bone + '.quaternion', momentos, valores);
  });
  return new AnimationClip(nombre, poses.duracion, tracks);
}
const centro = [0, 0, 0];
const r = (x = 0, y = 0, z = 0) => [x, y, z];
const neutro = {
  torso: r(),
  cabeza: r(),
  brazoI: r(0, 0, -0.12),
  brazoD: r(0, 0, 0.12),
  anteI: r(),
  anteD: r(),
  musloI: r(),
  musloD: r(),
  pantI: r(),
  pantD: r(),
  pieI: r(),
  pieD: r(),
};
const todos = (pose) => ({ ...neutro, ...pose });
const sentado = todos({
  torso: r(0.035),
  musloI: r(-1.48, 0, 0.05),
  musloD: r(-1.48, 0, -0.05),
  pantI: r(1.46),
  pantD: r(1.46),
  brazoI: r(-0.25, 0, -0.16),
  brazoD: r(-0.22, 0, 0.14),
  anteI: r(-0.7),
  anteD: r(-0.65),
});
const caminar = (lado) =>
  todos({
    torso: r(0.053, 0.07 * lado),
    cabeza: r(-0.033, -0.044 * lado),
    brazoI: r(0.49 * lado, 0, -0.1),
    brazoD: r(-0.49 * lado, 0, 0.1),
    anteI: r(-0.18 - Math.max(0, lado) * 0.18),
    anteD: r(-0.18 - Math.max(0, -lado) * 0.18),
    musloI: r(-0.52 * lado),
    musloD: r(0.52 * lado),
    pantI: r(0.08 + Math.max(0, -lado) * 0.5),
    pantD: r(0.08 + Math.max(0, lado) * 0.5),
    pieI: r(0.14 * lado),
    pieD: r(-0.14 * lado),
  });
const piernasCamilla = todos({
  cabeza: r(-0.06),
  brazoD: r(-0.12, 0, 0.05),
  brazoI: r(-0.12, 0, -0.05),
});
const hacer = (nombre, duracion, momentos, poses) =>
  clip(nombre, momentos, {
    duracion,
    bones: Object.fromEntries(
      Object.keys(neutro).map((key) => [key, poses.map((p) => p[key] ?? centro)])
    ),
  });
const animaciones = [
  hacer(
    'idle_respirando',
    3.1,
    [0, 0.5, 1],
    [neutro, todos({ torso: r(0.035), cabeza: r(-0.025) }), neutro]
  ),
  hacer(
    'caminar',
    0.91,
    [0, 0.25, 0.5, 0.75, 1],
    [caminar(1), caminar(0), caminar(-1), caminar(0), caminar(1)]
  ),
  hacer(
    'girar',
    1,
    [0, 0.5, 1],
    [neutro, todos({ torso: r(0.05, 0.26), cabeza: r(0.03, 0.4) }), neutro]
  ),
  hacer(
    'sentarse',
    1.35,
    [0, 0.65, 1],
    [
      neutro,
      todos({ torso: r(0.24), musloI: r(-1.1), musloD: r(-1.1), pantI: r(1), pantD: r(1) }),
      sentado,
    ]
  ),
  hacer(
    'levantarse',
    1.2,
    [0, 0.55, 1],
    [
      sentado,
      todos({ torso: r(0.3), musloI: r(-0.74), musloD: r(-0.74), pantI: r(0.65), pantD: r(0.65) }),
      neutro,
    ]
  ),
  hacer(
    'hablar_gesticulando',
    2.8,
    [0, 0.26, 0.59, 0.8, 1],
    [
      sentado,
      { ...sentado, cabeza: r(0.04, 0.11), brazoD: r(-0.77, 0, 0.3), anteD: r(-0.75) },
      { ...sentado, cabeza: r(-0.08, -0.16), brazoI: r(-0.51, 0, -0.26), anteI: r(-1.03) },
      sentado,
      sentado,
    ]
  ),
  hacer(
    'sentado',
    2.7,
    [0, 0.5, 1],
    [sentado, { ...sentado, torso: r(0.06), cabeza: r(-0.04) }, sentado]
  ),
  hacer(
    'señalar',
    1.85,
    [0, 0.43, 0.8, 1],
    [
      neutro,
      todos({ torso: r(0.08, 0.19), brazoD: r(-1.18, 0, 0.28), anteD: r(-0.48), cabeza: r(-0.1) }),
      todos({ brazoD: r(-0.85, 0, 0.2), anteD: r(-0.75) }),
      neutro,
    ]
  ),
  hacer(
    'entregar_documento',
    1.9,
    [0, 0.5, 1],
    [
      neutro,
      todos({ torso: r(0.1, 0.14), brazoD: r(-0.95, 0, 0.15), anteD: r(-0.64), cabeza: r(0.17) }),
      neutro,
    ]
  ),
  hacer(
    'acostarse',
    1.6,
    [0, 0.5, 1],
    [
      sentado,
      todos({ torso: r(0.21), musloI: r(-0.66), musloD: r(-0.66), pantI: r(0.6), pantD: r(0.6) }),
      piernasCamilla,
    ]
  ),
  hacer(
    'empujar_camilla',
    0.94,
    [0, 0.5, 1],
    [caminar(1), caminar(-1), caminar(1)].map((p) => ({
      ...p,
      brazoI: r(-1.12, 0, -0.14),
      brazoD: r(-1.12, 0, 0.14),
      anteI: r(-0.44),
      anteD: r(-0.44),
    }))
  ),
];
const exporter = new GLTFExporter();
const original = Buffer.from(
  await exporter.parseAsync(objeto, { binary: true, animations: animaciones })
);
const jsonLength = original.readUInt32LE(12);
const documento = JSON.parse(original.toString('utf8', 20, 20 + jsonLength));
const datos = original.subarray(28 + jsonLength);
const extension = 'EXT_meshopt_compression';
const accesores = new Map(documento.accessors.map((acceso) => [acceso.bufferView, acceso]));
const partes = [];
let offset = 0;
await MeshoptEncoder.ready;
for (const [indice, vista] of documento.bufferViews.entries()) {
  const inicio = vista.byteOffset ?? 0;
  const datosVista = datos.subarray(inicio, inicio + vista.byteLength);
  const cantidad = accesores.get(indice)?.count;
  const paso = vista.byteLength / cantidad;
  const candidato =
    cantidad && paso % 4 === 0 && paso <= 256 && vista.target !== 34963
      ? MeshoptEncoder.encodeGltfBuffer(datosVista, cantidad, paso, 'ATTRIBUTES')
      : datosVista;
  const comprimir = candidato.byteLength < datosVista.byteLength;
  const contenido = comprimir ? candidato : datosVista;
  if (comprimir) {
    vista.buffer = 1;
    vista.extensions = {
      [extension]: {
        buffer: 0,
        byteOffset: offset,
        byteLength: contenido.byteLength,
        byteStride: paso,
        count: cantidad,
        mode: 'ATTRIBUTES',
      },
    };
  } else {
    vista.byteOffset = offset;
  }
  const relleno = Buffer.alloc((4 - (contenido.byteLength % 4)) % 4);
  partes.push(contenido, relleno);
  offset += contenido.byteLength + relleno.byteLength;
}
documento.extensionsUsed = [...(documento.extensionsUsed ?? []), extension];
documento.extensionsRequired = [...(documento.extensionsRequired ?? []), extension];
documento.buffers = [
  { byteLength: offset },
  { byteLength: documento.buffers[0].byteLength, extensions: { [extension]: { fallback: true } } },
];
const json = Buffer.from(JSON.stringify(documento));
const jsonRelleno = Buffer.alloc((4 - (json.byteLength % 4)) % 4, 0x20);
const cabecera = Buffer.alloc(20);
cabecera.write('glTF');
cabecera.writeUInt32LE(2, 4);
cabecera.writeUInt32LE(28 + json.byteLength + jsonRelleno.byteLength + offset, 8);
cabecera.writeUInt32LE(json.byteLength + jsonRelleno.byteLength, 12);
cabecera.write('JSON', 16);
const bin = Buffer.alloc(8);
bin.writeUInt32LE(offset);
bin.writeUInt32LE(0x004e4942, 4);
const glb = Buffer.concat([cabecera, json, jsonRelleno, bin, ...partes]);
const destino = new URL('../public/triaje/', import.meta.url);
await mkdir(destino, { recursive: true });
await writeFile(new URL('personaje.glb', destino), glb);
console.log('Rig humanoide Meshopt · ' + glb.byteLength + ' bytes');
