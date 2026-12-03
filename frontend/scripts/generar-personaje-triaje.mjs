
import { mkdir, writeFile } from 'node:fs/promises';
import {
  AnimationClip, Bone, BufferAttribute, Group, MeshStandardMaterial, Quaternion,
  QuaternionKeyframeTrack, Euler, Skeleton, SkinnedMesh, SphereGeometry, CapsuleGeometry,
  BoxGeometry, Vector3,
} from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    void blob.arrayBuffer().then(buffer => { this.result = buffer; this.onloadend?.(); });
  }
};
const objeto = new Group();
const huesos = [];
const piezaPorMaterial = new Map();
function hueso(nombre, padre, x, y, z = 0) {
  const bone = new Bone();
  bone.name = nombre;
  bone.position.set(x,y,z);
  (padre ?? objeto).add(bone);
  huesos.push(bone);
  return bone;
}
const pelvis = hueso('pelvis', null, 0, .95);
const torso = hueso('torso', pelvis, 0, .09);
const cabeza = hueso('cabeza', torso, 0, .49);
const izq = hueso('brazoI', torso, -.217, .38);
const der = hueso('brazoD', torso, .217, .38);
const anteI = hueso('anteI', izq, 0, -.258);
const anteD = hueso('anteD', der, 0, -.258);
const pierI = hueso('musloI', pelvis, -.104, -.04);
const pierD = hueso('musloD', pelvis, .104, -.04);
const pantI = hueso('pantI', pierI, 0, -.405);
const pantD = hueso('pantD', pierD, 0, -.405);
const pieI = hueso('pieI', pantI, 0, -.397);
const pieD = hueso('pieD', pantD, 0, -.397);
objeto.updateMatrixWorld(true);
const rig = new Skeleton(huesos);

const esfera = (x,y,z) => new SphereGeometry(1,14,9).scale(x,y,z);
const capsula = (radio,longitud,x=1,z=1) => new CapsuleGeometry(radio,longitud,4,12).scale(x,1,z);
function pieza(geometria, articulacion, material, x, y, z, forma) {
  const centro = articulacion.getWorldPosition(new Vector3());
  const g = geometria.index ? geometria.toNonIndexed() : geometria;
  g.translate(centro.x+x, centro.y+y, centro.z+z);
  const vertex = g.getAttribute('position');
  const indices = new Uint16Array(vertex.count * 4);
  const pesos = new Float32Array(vertex.count * 4);
  const deltas = new Float32Array(vertex.count * 3);
  for (let i=0;i<vertex.count;i++) {
    indices[i*4]=huesos.indexOf(articulacion);
    pesos[i*4]=1;
    if (forma==='Parpadeo') deltas[i*3+1]=(centro.y+y-vertex.getY(i))*.96;
    if (forma==='Mandibula') deltas[i*3+1]=-.025;
  }
  g.setAttribute('skinIndex',new BufferAttribute(indices,4));
  g.setAttribute('skinWeight',new BufferAttribute(pesos,4));
  if (forma) {
    const variacion = new BufferAttribute(deltas,3);
    variacion.name = forma;
    g.morphAttributes.position=[variacion];
    g.morphTargetsRelative=true;
  }
  const grupo=piezaPorMaterial.get(material) ?? [];
  grupo.push(g);
  piezaPorMaterial.set(material,grupo);
}
pieza(esfera(.184,.13,.121),pelvis,'pantalon',0,.015,0);
pieza(capsula(.163,.175,1.24,.68),torso,'uniforme',0,.195,0);
pieza(esfera(.094,.064,.024),torso,'cuello',0,.409,.100);
pieza(capsula(.062,.045),cabeza,'piel',0,-.012,0);
pieza(esfera(.133,.166,.121),cabeza,'piel',0,.111,0);
pieza(esfera(.140,.112,.126),cabeza,'cabello',0,.205,-.018);
for(const lado of [-1,1]) {
  pieza(esfera(.028,.041,.03),cabeza,'piel',lado*.127,.105,0);
  pieza(esfera(.023,.013,.012),cabeza,'ojos',lado*.048,.133,.108,'Parpadeo');
  pieza(esfera(.009,.010,.006),cabeza,'pupila',lado*.048,.133,.118,'Parpadeo');
  pieza(esfera(.029,.015,.010),cabeza,'mejilla',lado*.074,.086,.101);
}
pieza(esfera(.027,.032,.032),cabeza,'piel',0,.101,.113);
pieza(esfera(.044,.009,.009),cabeza,'labios',0,.054,.109,'Mandibula');
pieza(esfera(.053,.036,.029),cabeza,'menton',0,.027,.079,'Mandibula');
pieza(new BoxGeometry(.074,.047,.016),torso,'credencial',-.083,.262,.112);
for(const brazo of [izq,der]) pieza(capsula(.059,.132,1.03,.93),brazo,'uniforme',0,-.106,0);
for(const ante of [anteI,anteD]) {
  pieza(capsula(.043,.165,.96,.97),ante,'piel',0,-.108,0);
  pieza(esfera(.040,.060,.034),ante,'piel',0,-.244,.011);
}
for(const muslo of [pierI,pierD]) pieza(capsula(.079,.268,1,.94),muslo,'pantalon',0,-.172,0);
for(const pant of [pantI,pantD]) pieza(capsula(.064,.273,1,.95),pant,'pantalon',0,-.173,0);
for(const pie of [pieI,pieD]) pieza(esfera(.073,.053,.137),pie,'zapatos',0,-.010,.051);

const paleta = {
  piel:'#d7aa89', menton:'#d7aa89', cabello:'#27282d', uniforme:'#1a6a73', pantalon:'#263747',
  cuello:'#d9f6ed', labios:'#854d49', ojos:'#f4f7ec', pupila:'#283842', mejilla:'#ca8b73',
  zapatos:'#202f34', credencial:'#dff4e9',
};
for(const [nombre,partes] of piezaPorMaterial) {
  const geometria=mergeGeometries(partes);
  if (geometria.morphAttributes.position) geometria.morphAttributes.position[0].name =
    ['ojos','pupila'].includes(nombre) ? 'Parpadeo' : 'Mandibula';
  const material=new MeshStandardMaterial({ name:nombre, color:paleta[nombre], roughness:.84 });
  const skin=new SkinnedMesh(geometria,material);
  skin.name=nombre;
  skin.bind(rig);
  objeto.add(skin);
}

function clip(nombre, tiempo, poses) {
  const momentos=tiempo.map(t=>t*poses.duracion);
  const tracks=Object.entries(poses.bones).map(([bone,rotaciones]) => {
    const valores=rotaciones.flatMap(([x,y,z])=>new Quaternion().setFromEuler(new Euler(x,y,z)).toArray());
    return new QuaternionKeyframeTrack(bone+'.quaternion',momentos,valores);
  });
  return new AnimationClip(nombre,poses.duracion,tracks);
}
const centro=[0,0,0];
const r=(x=0,y=0,z=0)=>[x,y,z];
const neutro={torso:r(),cabeza:r(),brazoI:r(0,0,-.12),brazoD:r(0,0,.12),anteI:r(),anteD:r(),musloI:r(),musloD:r(),pantI:r(),pantD:r(),pieI:r(),pieD:r()};
const todos=(pose)=>({...neutro,...pose});
const sentado=todos({torso:r(.035),musloI:r(-1.48,0,.05),musloD:r(-1.48,0,-.05),pantI:r(1.46),pantD:r(1.46),brazoI:r(-.25,0,-.16),brazoD:r(-.22,0,.14),anteI:r(-.70),anteD:r(-.65)});
const caminar=(lado)=>todos({
  torso:r(.053,.07*lado),cabeza:r(-.033,-.044*lado),brazoI:r(.49*lado,0,-.10),brazoD:r(-.49*lado,0,.10),
  anteI:r(-.18-Math.max(0,lado)*.18),anteD:r(-.18-Math.max(0,-lado)*.18),
  musloI:r(-.52*lado),musloD:r(.52*lado),
  pantI:r(.08+Math.max(0,-lado)*.50),pantD:r(.08+Math.max(0,lado)*.50),
  pieI:r(.14*lado),pieD:r(-.14*lado),
});
const piernasCamilla=todos({cabeza:r(-.06),brazoD:r(-.12,0,.05),brazoI:r(-.12,0,-.05)});
const hacer=(nombre,duracion,momentos,poses)=>clip(nombre,momentos,{
  duracion,bones:Object.fromEntries(Object.keys(neutro).map(key=>[key,poses.map(p=>p[key]??centro)])),
});
const animaciones=[
  hacer('idle_respirando',3.1,[0,.5,1],[neutro,todos({torso:r(.035),cabeza:r(-.025)}),neutro]),
  hacer('caminar',.91,[0,.25,.5,.75,1],[caminar(1),caminar(0),caminar(-1),caminar(0),caminar(1)]),
  hacer('girar',1,[0,.5,1],[neutro,todos({torso:r(.05,.26),cabeza:r(.03,.40)}),neutro]),
  hacer('sentarse',1.35,[0,.65,1],[neutro,todos({torso:r(.24),musloI:r(-1.10),musloD:r(-1.10),pantI:r(1),pantD:r(1)}),sentado]),
  hacer('levantarse',1.2,[0,.55,1],[sentado,todos({torso:r(.30),musloI:r(-.74),musloD:r(-.74),pantI:r(.65),pantD:r(.65)}),neutro]),
  hacer('hablar_gesticulando',2.8,[0,.26,.59,.80,1],[sentado,{...sentado,cabeza:r(.04,.11),brazoD:r(-.77,0,.30),anteD:r(-.75)},{...sentado,cabeza:r(-.08,-.16),brazoI:r(-.51,0,-.26),anteI:r(-1.03)},sentado,sentado]),
  hacer('sentado',2.7,[0,.5,1],[sentado,{...sentado,torso:r(.06),cabeza:r(-.04)},sentado]),
  hacer('señalar',1.85,[0,.43,.8,1],[neutro,todos({torso:r(.08,.19),brazoD:r(-1.18,0,.28),anteD:r(-.48),cabeza:r(-.10)}),todos({brazoD:r(-.85,0,.20),anteD:r(-.75)}),neutro]),
  hacer('entregar_documento',1.9,[0,.5,1],[neutro,todos({torso:r(.1,.14),brazoD:r(-.95,0,.15),anteD:r(-.64),cabeza:r(.17)}),neutro]),
  hacer('acostarse',1.6,[0,.5,1],[sentado,todos({torso:r(.21),musloI:r(-.66),musloD:r(-.66),pantI:r(.6),pantD:r(.6)}),piernasCamilla]),
  hacer('empujar_camilla',.94,[0,.5,1],[caminar(1),caminar(-1),caminar(1)].map(p=>({...p,brazoI:r(-1.12,0,-.14),brazoD:r(-1.12,0,.14),anteI:r(-.44),anteD:r(-.44)}))),
];
const exporter = new GLTFExporter();
const glb = await exporter.parseAsync(objeto,{binary:true,animations:animaciones});
const destino = new URL('../public/triaje/',import.meta.url);
await mkdir(destino,{recursive:true});
await writeFile(new URL('personaje.glb',destino),Buffer.from(glb));
console.log('Rig humanoide generado · '+glb.byteLength+' bytes');
