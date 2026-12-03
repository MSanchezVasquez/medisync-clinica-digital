import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  LinearFilter,
  LinearMipmapLinearFilter,
  PMREMGenerator,
  SRGBColorSpace,
  type CanvasTexture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  faseSensor,
  listaSensores,
  sensores,
  valorSensor,
  type Consulta,
} from '../../services/triajeEstado';

type Punto = [number, number, number];
const filtroPantalla = {
  colorSpace: SRGBColorSpace,
  generateMipmaps: true,
  minFilter: LinearMipmapLinearFilter,
  magFilter: LinearFilter,
  anisotropy: 8,
};
function crearPantalla() {
  const pantalla = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  pantalla.width = Math.ceil(1024 * dpr);
  pantalla.height = Math.ceil(512 * dpr);
  return pantalla;
}
export function Caja({
  posicion,
  tamano,
  color,
  metal = 0,
  luz,
}: {
  posicion: Punto;
  tamano: Punto;
  color: string;
  metal?: number;
  luz?: number;
}) {
  return (
    <mesh position={posicion} castShadow receiveShadow>
      <boxGeometry args={tamano} />
      <meshStandardMaterial
        color={color}
        metalness={metal}
        roughness={0.52}
        emissive={luz ? color : '#000000'}
        emissiveIntensity={luz ?? 0}
      />
    </mesh>
  );
}

function SondeoAmbiente() {
  const obtenerEscena = useThree((estado) => estado.get);
  useEffect(() => {
    const { scene, gl } = obtenerEscena();
    const entorno = new RoomEnvironment();
    const pmrem = new PMREMGenerator(gl);
    const textura = pmrem.fromScene(entorno, 0.055);
    const anterior = scene.environment;
    scene.environment = textura.texture;
    scene.environmentIntensity = 0.72;
    return () => {
      scene.environment = anterior;
      textura.dispose();
      entorno.dispose();
      pmrem.dispose();
    };
  }, [obtenerEscena]);
  return null;
}

export function Rotulo({
  titulo,
  detalle,
  posicion,
  ancho = 2.25,
  color = '#133947',
}: {
  titulo: string;
  detalle?: string;
  posicion: Punto;
  ancho?: number;
  color?: string;
}) {
  const [canvas] = useState(crearPantalla);
  const textura = useRef<CanvasTexture>(null);
  useEffect(() => {
    let vigente = true;
    void document.fonts.ready.then(() => {
      const contexto = canvas.getContext('2d');
      if (!vigente || !contexto) return;
      contexto.setTransform(canvas.width / 896, 0, 0, canvas.height / 228, 0, 0);
      contexto.fillStyle = color;
      contexto.fillRect(0, 0, 896, 228);
      contexto.fillStyle = '#92f6e6';
      contexto.fillRect(0, 0, 18, 228);
      contexto.fillStyle = '#f9fffd';
      contexto.font = 'bold 67px system-ui';
      contexto.fillText(titulo, 44, 99, 805);
      if (detalle) {
        contexto.fillStyle = '#d5f1ec';
        contexto.font = '38px system-ui';
        contexto.fillText(detalle, 46, 176, 802);
      }
      if (textura.current) textura.current.needsUpdate = true;
    });
    return () => {
      vigente = false;
    };
  }, [canvas, titulo, detalle, color]);
  return (
    <mesh position={posicion}>
      <planeGeometry args={[ancho, ancho * 0.254]} />
      <meshBasicMaterial toneMapped={false} polygonOffset polygonOffsetFactor={-1}>
        <canvasTexture ref={textura} attach="map" args={[canvas]} {...filtroPantalla} />
      </meshBasicMaterial>
    </mesh>
  );
}

export function MonitorTriaje({ consulta, pausa }: { consulta: Consulta; pausa: boolean }) {
  const texture = useRef<CanvasTexture>(null);
  const [canvas] = useState(crearPantalla);
  const fuentesListas = useRef(false);
  useEffect(() => {
    void document.fonts.ready.then(() => {
      fuentesListas.current = true;
    });
  }, []);
  const anterior = useRef(-1);
  const ultimas = useRef(consulta.lecturas);
  useFrame(({ clock }) => {
    if (!fuentesListas.current) return;
    const tiempo = pausa ? consulta.transcurrido / 1000 : clock.elapsedTime;
    const cuadro = Math.round(tiempo * 18);
    if (cuadro === anterior.current && ultimas.current === consulta.lecturas) return;
    anterior.current = cuadro;
    ultimas.current = consulta.lecturas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(canvas.width / 768, 0, 0, canvas.height / 460, 0, 0);
    ctx.fillStyle = '#061b25';
    ctx.fillRect(0, 0, 768, 460);
    ctx.fillStyle = '#123745';
    ctx.fillRect(0, 0, 768, 87);
    ctx.fillStyle = '#dcfffa';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText('MONITOR DE TRIAJE', 32, 57);
    const pulso = valorSensor(consulta, 'frecuenciaCardiaca');
    for (let i = 0; i < 3; i++) {
      const sensor = listaSensores[i];
      const valor = valorSensor(consulta, sensor);
      ctx.fillStyle = '#92b9c3';
      ctx.font = '29px sans-serif';
      ctx.fillText(sensores[sensor].etiqueta, 32, 149 + i * 53);
      ctx.fillStyle = faseSensor(consulta, sensor) === 'estable' ? '#8df7d8' : '#f4c788';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(
        valor === undefined ? '—' : valor + ' ' + sensores[sensor].unidad,
        378,
        149 + i * 53
      );
    }
    ctx.strokeStyle = '#133743';
    ctx.lineWidth = 1;
    for (let i = 30; i < 749; i += 30) {
      ctx.beginPath();
      ctx.moveTo(i, 310);
      ctx.lineTo(i, 433);
      ctx.stroke();
    }
    for (let i = 309; i < 435; i += 25) {
      ctx.beginPath();
      ctx.moveTo(29, i);
      ctx.lineTo(742, i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#55f4ba';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= 710; x += 4) {
      const fase = (x / 152 + (tiempo * (pulso ?? 0)) / 60) % 1;
      const onda = pulso
        ? Math.exp(-Math.pow((fase - 0.24) / 0.075, 2)) * 60 -
          Math.exp(-Math.pow((fase - 0.36) / 0.045, 2)) * 19 +
          Math.exp(-Math.pow((fase - 0.59) / 0.11, 2)) * 22
        : 0;
      const y = 389 - onda;
      if (x === 0) ctx.moveTo(30 + x, y);
      else ctx.lineTo(30 + x, y);
    }
    ctx.stroke();
    if (texture.current) texture.current.needsUpdate = true;
  });
  return (
    <group position={[2.55, 1.34, -0.69]} rotation={[0, -0.1, 0]}>
      <Caja posicion={[0, 0, 0]} tamano={[1.03, 0.64, 0.09]} color="#243a45" metal={0.25} />
      <mesh position={[0, 0, 0.051]}>
        <planeGeometry args={[0.95, 0.57]} />
        <meshBasicMaterial toneMapped={false}>
          <canvasTexture ref={texture} attach="map" args={[canvas]} {...filtroPantalla} />
        </meshBasicMaterial>
      </mesh>
      <Caja posicion={[0, -0.41, 0]} tamano={[0.08, 0.28, 0.09]} color="#748c93" metal={0.4} />
    </group>
  );
}

export function SalaClinica({ altaCalidad }: { altaCalidad: boolean }) {
  return (
    <>
      <color attach="background" args={['#bacbd3']} />
      <fog attach="fog" args={['#bacbd3', 21, 38]} />
      {altaCalidad && <SondeoAmbiente />}
      <hemisphereLight args={['#edf9fc', '#5b7276', altaCalidad ? 0.83 : 1.05]} />
      <directionalLight
        position={[-2.8, 7, 5.5]}
        intensity={altaCalidad ? 1.72 : 2.1}
        color="#fff4df"
        castShadow={altaCalidad}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-normalBias={0.029}
        shadow-bias={-0.00014}
        shadow-radius={2}
      />
      <mesh position={[0, -0.065, -1]} receiveShadow>
        <boxGeometry args={[17, 0.13, 10]} />
        <meshPhysicalMaterial
          color="#a8c3c4"
          roughness={0.37}
          clearcoat={0.42}
          clearcoatRoughness={0.36}
        />
      </mesh>
      <gridHelper args={[16, 32, '#80a3a5', '#90aeb1']} position={[0, 0.001, -1]} />
      <Caja posicion={[0, 1.75, -5.1]} tamano={[17, 3.5, 0.18]} color="#d3e5e7" />
      <Caja posicion={[0, 0.44, -4.97]} tamano={[17, 0.87, 0.07]} color="#7ea6a8" />
      <Caja posicion={[0, 0.069, -4.91]} tamano={[17, 0.14, 0.071]} color="#4e7580" />
      <Caja posicion={[8.4, 1.7, -1]} tamano={[0.13, 3.4, 8.3]} color="#c1d5da" />
      <Caja posicion={[-8.4, 1.7, -1]} tamano={[0.13, 3.4, 8.3]} color="#bcd5d8" />
      {[-6, -2, 2, 6].map((x) => (
        <group key={x} position={[x, 0, -1.82]}>
          <Caja posicion={[0, 3.12, 0]} tamano={[2.48, 0.11, 0.36]} color="#9daeb3" />
          <Caja posicion={[0, 3.055, 0]} tamano={[2.35, 0.047, 0.24]} color="#e3fbff" luz={0.9} />
          <pointLight position={[0, 2.96, 0]} args={['#e5f5ff', 3.1, 7, 2]} />
        </group>
      ))}
      <Caja posicion={[-5.91, 1.9, -4.94]} tamano={[3.45, 2.1, 0.2]} color="#668794" metal={0.18} />
      <Caja
        posicion={[-5.91, 1.94, -4.79]}
        tamano={[3.23, 1.83, 0.071]}
        color="#7bafb9"
        metal={0.29}
      />
      {[-7.02, -5.93, -4.85].map((x) => (
        <Caja key={x} posicion={[x, 1.94, -4.74]} tamano={[0.055, 1.83, 0.06]} color="#dbebeb" />
      ))}
      <Caja posicion={[-3.42, 0.55, -0.76]} tamano={[2.32, 1.1, 0.82]} color="#4c8e91" />
      <Caja posicion={[-3.42, 1.12, -0.76]} tamano={[2.45, 0.11, 0.99]} color="#e1efed" />
      <Caja posicion={[-3.42, 0.16, -0.3]} tamano={[2.27, 0.16, 0.05]} color="#396571" />
      <Rotulo titulo="Admisión" detalle="Identificación y turno" posicion={[-3.45, 2.67, -4.94]} />
      <Rotulo titulo="Triaje" detalle="Entrevista y monitoreo" posicion={[1.46, 2.67, -4.94]} />
      <Rotulo
        titulo="Emergencia"
        detalle="Acceso a UCI"
        posicion={[6.47, 2.77, -4.93]}
        color="#692e41"
      />
      <Rotulo
        titulo="Observación"
        detalle="Seguimiento"
        posicion={[4.44, 2.01, -4.93]}
        color="#63472f"
        ancho={1.32}
      />
      <Rotulo
        titulo="Consulta general"
        detalle="Sala de espera"
        posicion={[-5.92, 2.77, -4.69]}
        color="#286053"
      />
      <Caja posicion={[6.48, 1.15, -4.94]} tamano={[2.19, 2.31, 0.19]} color="#53707d" />
      {[5.97, 6.99].map((x) => (
        <group key={x}>
          <Caja posicion={[x, 1.15, -4.79]} tamano={[0.969, 2.17, 0.13]} color="#607e91" />
          <Caja posicion={[x, 1.68, -4.705]} tamano={[0.36, 0.64, 0.045]} color="#adc6d1" />
          <Caja
            posicion={[x + (x < 6.5 ? 0.28 : -0.28), 1.02, -4.694]}
            tamano={[0.069, 0.25, 0.055]}
            color="#d6e1e4"
            metal={0.8}
          />
        </group>
      ))}
      {[-7.09, -6.31, -5.53, -4.75].map((x) => (
        <group key={x}>
          <Caja posicion={[x, 0.46, -2.92]} tamano={[0.67, 0.105, 0.68]} color="#447c85" />
          <Caja posicion={[x, 0.76, -3.25]} tamano={[0.67, 0.65, 0.09]} color="#548d91" />
          <Caja
            posicion={[x, 0.22, -2.93]}
            tamano={[0.52, 0.4, 0.09]}
            color="#607883"
            metal={0.4}
          />
        </group>
      ))}
      <Caja
        posicion={[-0.56, 0.061, 0.55]}
        tamano={[0.84, 0.12, 0.84]}
        color="#467883"
        metal={0.4}
      />
      <Caja posicion={[-0.57, 0.132, 0.53]} tamano={[0.76, 0.029, 0.75]} color="#a4baba" />
      <Caja
        posicion={[-0.1, 1.06, 0.26]}
        tamano={[0.054, 2.1, 0.065]}
        color="#71919c"
        metal={0.5}
      />
      <Caja posicion={[-0.1, 1.61, 0.26]} tamano={[0.39, 0.19, 0.09]} color="#254653" />
      <Caja posicion={[1.54, 0.52, 0.36]} tamano={[0.74, 0.14, 0.75]} color="#477a86" />
      <Caja posicion={[1.54, 0.97, 0.01]} tamano={[0.74, 0.88, 0.15]} color="#527d89" />
      <Caja posicion={[1.54, 0.25, 0.33]} tamano={[0.53, 0.5, 0.12]} color="#637f89" metal={0.42} />
      <Caja posicion={[2.62, 0.77, -0.6]} tamano={[0.88, 0.12, 0.69]} color="#e7f3ef" />
      <Caja posicion={[2.62, 0.3, -0.6]} tamano={[0.76, 0.64, 0.54]} color="#6b9ca1" />
      <Caja posicion={[2.63, 0.31, -0.305]} tamano={[0.31, 0.05, 0.072]} color="#3c606a" />
      <Caja posicion={[3.42, 0.93, -1.11]} tamano={[0.54, 0.058, 0.39]} color="#2e5262" />
      <Caja posicion={[3.42, 0.88, -1.12]} tamano={[0.65, 0.095, 0.48]} color="#bfd9da" />
      <Caja posicion={[6.0, 0.023, -1.42]} tamano={[0.22, 0.015, 5.34]} color="#b97c70" />
      <Caja posicion={[0.65, 0.023, 2.15]} tamano={[7.89, 0.015, 0.12]} color="#79aeae" />
    </>
  );
}
