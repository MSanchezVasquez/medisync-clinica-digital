import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, type Mesh } from 'three';
import {
  faseSensor,
  plazos,
  valorSensor,
  type Consulta,
  type Urgencia,
} from '../../services/triajeEstado';
import { Caja, Rotulo } from './EntornoTriaje';
import { PersonajeTriaje, type Gesto } from './PersonajeTriaje';

type Punto = [number, number, number];
const colores: Record<Urgencia, string> = {
  ALTA: '#ed5d5e',
  MEDIA: '#e9ad45',
  BAJA: '#48c188',
  NULA: '#98a7af',
};
const partida: Punto = [-7.25, 0, 1.63];
const mostrador: Punto = [-3.4, 0, 0.43];
const plataforma: Punto = [-0.57, 0.13, 0.56];
const silla: Punto = [1.54, -0.39, 0.34];
const planta: Punto = [1.54, 0, 0.34];
const finalRuta: Record<Urgencia, Punto> = {
  ALTA: [6.42, 0, -3.87],
  MEDIA: [4.33, 0, -3.11],
  BAJA: [-5.63, -0.39, -2.98],
  NULA: [-7.12, 0, 1.42],
};

function transicion(a: Punto, b: Punto, t: number): Punto {
  const avance = MathUtils.smoothstep(t, 0, 1);
  return [
    MathUtils.lerp(a[0], b[0], avance),
    MathUtils.lerp(a[1], b[1], avance),
    MathUtils.lerp(a[2], b[2], avance),
  ];
}

function Camilla({ pos }: { pos: Punto }) {
  return (
    <group position={pos}>
      <Caja posicion={[0, 0.77, 0]} tamano={[0.82, 0.16, 2.05]} color="#dceeea" />
      <Caja posicion={[0, 0.86, -0.63]} tamano={[0.61, 0.13, 0.48]} color="#f8fffc" />
      <Caja posicion={[0, 0.68, 0]} tamano={[0.87, 0.12, 2.12]} color="#347883" metal={0.5} />
      <Caja posicion={[0, 0.36, 0]} tamano={[0.49, 0.51, 0.72]} color="#6e8895" metal={0.51} />
      {[-1, 1].flatMap((lado) =>
        [-1, 1].map((extremo) => (
          <group key={lado + ',' + extremo} position={[lado * 0.35, 0.123, extremo * 0.76]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.117, 0.117, 0.091, 16]} />
              <meshStandardMaterial color="#304751" roughness={0.72} />
            </mesh>
            <Caja
              posicion={[0, 0.18, 0]}
              tamano={[0.048, 0.33, 0.062]}
              color="#a6b9be"
              metal={0.65}
            />
          </group>
        ))
      )}
    </group>
  );
}

function PulsoVisual({ pulso, activo, pausa }: { pulso: number; activo: boolean; pausa: boolean }) {
  const halo = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!halo.current || pausa) return;
    const golpe = Math.pow(
      Math.max(0, Math.sin((clock.elapsedTime * Math.PI * 2 * pulso) / 60)),
      6
    );
    halo.current.scale.setScalar(0.68 + golpe * 0.46);
  });
  return (
    <mesh ref={halo} visible={activo} position={[1.65, 0.95, 0.49]} rotation={[0, 0.65, 0]}>
      <ringGeometry args={[0.07, 0.085, 24]} />
      <meshBasicMaterial color="#49f8b8" transparent opacity={0.65} depthWrite={false} />
    </mesh>
  );
}

export function CoreografiaTriaje({
  consulta,
  voz,
  pausa,
  ritmo,
  reducido,
  ocupado,
}: {
  consulta: Consulta;
  voz: boolean;
  pausa: boolean;
  ritmo: number;
  reducido: boolean;
  ocupado: boolean;
}) {
  const { etapa, transcurrido, resultado, paciente } = consulta;
  const t = transcurrido / 1000;
  const llegada = etapa === 'llegada';
  const identificacion = etapa === 'identificacion';
  const antropometria = etapa === 'antropometria' && consulta.medir;
  const entrevista = etapa === 'entrevista';
  const evaluar = etapa === 'evaluando';
  const mostrarResultado = etapa === 'resultado' || etapa === 'derivacion' || etapa === 'fin';
  const derivar = etapa === 'derivacion' || etapa === 'fin';
  const camilla = derivar && resultado?.urgencia === 'ALTA';
  const avance = etapa === 'fin' || reducido ? 1 : Math.min(1, t / (plazos.derivacion / 1000));
  const escala = MathUtils.clamp((paciente?.altura ?? 170) / 173, 0.88, 1.12);
  const contando = entrevista && voz;
  const temp = faseSensor(consulta, 'temperatura');
  const oxi = faseSensor(consulta, 'spo2');
  const colocandoOxi = oxi === 'colocando';
  const termometroActivo =
    entrevista && (temp === 'colocando' || (temp === 'midiendo' && t < 1.72));
  const enfermeraPos: Punto =
    llegada || identificacion || etapa === 'espera'
      ? [-3.4, 0, -1.49]
      : derivar && resultado?.urgencia === 'MEDIA'
        ? transicion([2.69, 0, 0.1], [4.22, 0, -2.6], avance)
        : [2.72, 0, 0.34];
  let posicion: Punto = silla;
  let giro = 1.24;
  let gesto: Gesto = 'sentado';

  if (llegada) {
    posicion = transicion(partida, mostrador, reducido ? 1 : t / 4.6);
    posicion[1] += reducido ? 0 : Math.abs(Math.sin(t * 6.8)) * 0.035;
    giro = 1.66;
    gesto = reducido ? 'idle_respirando' : 'caminar';
  } else if (identificacion) {
    posicion = mostrador;
    giro = Math.PI;
    gesto = ocupado || Boolean(paciente && t < 1.9) ? 'entregar_documento' : 'idle_respirando';
  } else if (etapa === 'antropometria') {
    posicion = transicion(mostrador, plataforma, antropometria ? (reducido ? 1 : t / 1.65) : 0);
    giro = 0.55;
    gesto = antropometria && !reducido && t < 1.6 ? 'caminar' : 'idle_respirando';
  } else if (entrevista) {
    posicion = reducido || t > 0.85 ? silla : transicion(planta, silla, t / 0.85);
    gesto = !reducido && t < 0.81 ? 'sentarse' : contando ? 'hablar_gesticulando' : 'sentado';
  } else if (derivar && resultado) {
    const destino = finalRuta[resultado.urgencia];
    posicion = transicion(planta, destino, Math.max(0, (avance - 0.18) / 0.82));
    giro = resultado.urgencia === 'MEDIA' ? 2.1 : resultado.urgencia === 'BAJA' ? -2.04 : -1.59;
    gesto =
      t < 1 && !reducido && etapa !== 'fin'
        ? 'levantarse'
        : avance < 0.985
          ? 'caminar'
          : resultado.urgencia === 'BAJA'
            ? 'sentado'
            : 'idle_respirando';
  }
  const camaPos = transicion([2.24, 0, 0.83], finalRuta.ALTA, Math.max(0, (avance - 0.2) / 0.8));
  const acostado = camilla && (avance >= 0.23 || reducido);
  const pacientePos =
    camilla && !acostado ? transicion(silla, [2.13, 0.73, 0.86], avance / 0.23) : posicion;
  const puerta = MathUtils.smoothstep(t, 0, 0.92) * (1 - MathUtils.smoothstep(t, 3.55, 4.55));
  const abrir = llegada && !reducido ? puerta : 0;
  const fiebre = /\bfiebre\b/i.test(consulta.sintomas) && temp === 'estable';
  const pulso = valorSensor(consulta, 'frecuenciaCardiaca');
  const enfermeraGesto =
    (llegada && t > 2.8) ||
    colocandoOxi ||
    termometroActivo ||
    evaluar ||
    Boolean(identificacion && consulta.errorDni) ||
    Boolean(evaluar && consulta.errorEvaluacion)
      ? 'señalar'
      : derivar && resultado?.urgencia === 'MEDIA' && avance < 0.98
        ? 'caminar'
        : 'idle_respirando';
  const enfermeraGiro =
    llegada || identificacion || etapa === 'espera'
      ? consulta.errorDni
        ? Math.sin(t * 7) * 0.22
        : 0.1
      : -1.34;

  return (
    <>
      <group position={[-7.68, 1.12, 1.31]} rotation={[0, -abrir * 1.16, 0]}>
        <Caja posicion={[0.4, 0, 0]} tamano={[0.8, 2.23, 0.095]} color="#72a0a8" />
        <Caja posicion={[0.4, 0.36, 0.052]} tamano={[0.55, 0.91, 0.033]} color="#b0cdd0" />
      </group>
      <PersonajeTriaje
        posicion={enfermeraPos}
        giro={enfermeraGiro}
        gesto={enfermeraGesto}
        pausa={pausa}
        ritmo={ritmo}
        uniforme="#267d77"
      />
      <PersonajeTriaje
        posicion={[-7.05, -0.4, -3.07]}
        gesto="sentado"
        giro={0.13}
        fase={0.33}
        ritmo={0.82}
        uniforme="#894d50"
        piel="#b78966"
        pausa={pausa}
      />
      <PersonajeTriaje
        posicion={[-6.22, -0.4, -3.03]}
        gesto="sentado"
        giro={-0.14}
        fase={1.57}
        ritmo={1.09}
        uniforme="#846840"
        pausa={pausa}
      />
      <PersonajeTriaje
        posicion={[-4.75, -0.4, -3.11]}
        gesto="sentado"
        giro={0.35}
        fase={2.07}
        ritmo={0.94}
        uniforme="#53567a"
        piel="#955f51"
        pausa={pausa}
      />
      {etapa !== 'espera' && !acostado && (
        <PersonajeTriaje
          posicion={pacientePos}
          giro={giro}
          escala={escala}
          gesto={camilla ? 'acostarse' : gesto}
          uniforme="#544888"
          voz={contando}
          pausa={pausa}
          ritmo={ritmo}
          fiebre={fiebre}
          postura={fiebre ? 0.055 : 0}
        />
      )}
      {camilla && (
        <>
          <Camilla pos={camaPos} />
          <PersonajeTriaje
            posicion={[camaPos[0], 0, camaPos[2] + 1.25]}
            giro={Math.PI}
            gesto={avance < 0.98 ? 'empujar_camilla' : 'idle_respirando'}
            uniforme="#388199"
            pausa={pausa}
            ritmo={ritmo}
          />
          {acostado && (
            <group position={[camaPos[0], 0.93, camaPos[2] + 0.96]} rotation={[-Math.PI / 2, 0, 0]}>
              <PersonajeTriaje
                posicion={[0, 0, 0]}
                escala={escala}
                uniforme="#544888"
                gesto="acostarse"
                pausa={pausa}
                fiebre={fiebre}
              />
            </group>
          )}
        </>
      )}
      {identificacion && (ocupado || (Boolean(paciente) && t < 1.48)) && (
        <group>
          <Caja posicion={[-3.18, 1.205, -0.42]} tamano={[0.17, 0.017, 0.112]} color="#eaf3eb" />
          <mesh position={[-3.18 + Math.sin(t * 3) * 0.071, 1.3, -0.42]}>
            <boxGeometry args={[0.013, 0.18, 0.12]} />
            <meshBasicMaterial color="#58e4ea" transparent opacity={0.49} depthWrite={false} />
          </mesh>
        </group>
      )}
      {antropometria && (
        <>
          <Caja
            posicion={[-0.57, 0.125 - Math.sin(Math.min(1, t / 1.6) * Math.PI) * 0.027, 0.53]}
            tamano={[0.72, 0.042, 0.72]}
            color="#9cb5b6"
          />
          <Caja
            posicion={[-0.34, MathUtils.lerp(2.05, 1.71 * escala, Math.min(1, t / 3.8)), 0.55]}
            tamano={[0.5, 0.034, 0.21]}
            color="#557682"
            metal={0.35}
          />
          {paciente.peso !== undefined && (
            <Rotulo
              titulo={
                MathUtils.lerp(paciente.peso * 0.82, paciente.peso, Math.min(1, t / 3.95)).toFixed(
                  1
                ) + ' kg'
              }
              detalle="Balanza"
              posicion={[-0.03, 1.64, 0.44]}
              ancho={0.66}
            />
          )}
        </>
      )}
      {entrevista && (
        <>
          <Rotulo
            titulo="¿Qué siente?"
            detalle={contando ? 'Escuchando al paciente' : 'Entrevista'}
            posicion={[1.76, 2.06, -0.09]}
            ancho={1.26}
          />
          {oxi !== 'sin_sensor' && (
            <group>
              <Caja posicion={[2.08, 0.82, 0.56]} tamano={[0.138, 0.077, 0.11]} color="#2c6373" />
              <Caja
                posicion={[2.08, 0.841, 0.619]}
                tamano={[0.047, 0.017, 0.016]}
                color="#60ffd0"
                luz={0.9}
              />
            </group>
          )}
          {termometroActivo && (
            <group>
              <Caja posicion={[2.02, 1.31, 0.5]} tamano={[0.13, 0.072, 0.071]} color="#e2efed" />
              <mesh position={[1.9, 1.33, 0.5]} rotation={[0, 0, Math.PI / 2]}>
                <coneGeometry args={[0.036, 0.255, 16]} />
                <meshBasicMaterial color="#f0ab70" transparent opacity={0.49} depthWrite={false} />
              </mesh>
            </group>
          )}
          {pulso !== undefined && <PulsoVisual pulso={pulso} activo pausa={pausa || reducido} />}
        </>
      )}
      {evaluar && (
        <>
          <mesh position={[1.61, 1.56, 0.29]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.62, 0.022, 8, 44]} />
            <meshBasicMaterial color="#73f5dc" />
          </mesh>
          {['Síntomas', 'Signos', 'Captura'].map((etiqueta, i) => {
            const camino = transicion(
              [1.18 + i * 0.32, 1.9, 0.33],
              [3.37, 0.99, -0.88],
              Math.min(1, t * 0.58 - i * 0.12)
            );
            return <Rotulo key={etiqueta} titulo={etiqueta} posicion={camino} ancho={0.64} />;
          })}
        </>
      )}
      {mostrarResultado && resultado && (
        <>
          <Rotulo
            titulo={resultado.urgencia}
            detalle="Clasificación de triaje"
            posicion={
              derivar
                ? [finalRuta[resultado.urgencia][0], 2.25, finalRuta[resultado.urgencia][2] + 0.1]
                : [1.78, 1.75, -0.31]
            }
            ancho={derivar ? 1.45 : 1.23}
            color={colores[resultado.urgencia]}
          />
          {!acostado && (
            <mesh
              position={[pacientePos[0] + 0.26, pacientePos[1] + 1.09, pacientePos[2] + 0.24]}
              rotation={[0.38, 0, 0]}
            >
              <torusGeometry args={[0.057, 0.013, 8, 20]} />
              <meshStandardMaterial
                color={colores[resultado.urgencia]}
                emissive={colores[resultado.urgencia]}
                emissiveIntensity={0.3}
              />
            </mesh>
          )}
        </>
      )}
      {derivar && resultado?.urgencia === 'BAJA' && (
        <Caja posicion={[5.28, 0.95, -0.35]} tamano={[0.13, 0.03, 0.12]} color="#fffbe4" />
      )}
      {derivar && resultado?.urgencia === 'NULA' && (
        <Caja
          posicion={[pacientePos[0] + 0.25, 0.81, pacientePos[2] + 0.25]}
          tamano={[0.14, 0.03, 0.16]}
          color="#e2eee8"
        />
      )}
    </>
  );
}
