import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, Vector3, type Mesh } from 'three';
import { faseSensor, valorSensor, type Consulta } from '../../services/triajeEstado';
import { Caja, Rotulo } from './EntornoTriaje';
import { PersonajeTriaje } from './PersonajeTriaje';
import { coloresPulsera } from './coloresPulsera';
import {
  anclas,
  destinos,
  escalaPersonaje,
  escenaEn,
  obstaculos,
  placaTallimetro,
  puertas,
  type Punto,
} from './navegacionTriaje';

function transicion(a: Punto, b: Punto, t: number): Punto {
  const avance = MathUtils.smoothstep(t, 0, 1);
  return [
    MathUtils.lerp(a[0], b[0], avance),
    MathUtils.lerp(a[1], b[1], avance),
    MathUtils.lerp(a[2], b[2], avance),
  ];
}

function Camilla({ pos, giro }: { pos: Punto; giro: number }) {
  return (
    <group position={pos} rotation={[0, giro, 0]}>
      <Caja posicion={[0, 0.5, 0]} tamano={[0.82, 0.1, 2.05]} color="#dceeea" />
      <Caja posicion={[0, 0.59, -0.63]} tamano={[0.61, 0.13, 0.48]} color="#f8fffc" />
      <Caja posicion={[0, 0.43, 0]} tamano={[0.87, 0.12, 2.12]} color="#347883" metal={0.5} />
      <Caja posicion={[0, 0.27, 0]} tamano={[0.49, 0.34, 0.72]} color="#6e8895" metal={0.51} />
      <Caja posicion={[0, 1.08, -1.09]} tamano={[0.58, 0.056, 0.08]} color="#507681" metal={0.4} />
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
  const manoPaciente = useRef(new Vector3());
  const progresoPulsera = reducido || derivar ? 1 : MathUtils.smoothstep(t, 0.2, 0.76);
  const pulsera =
    mostrarResultado && resultado
      ? { urgencia: resultado.urgencia, progreso: progresoPulsera }
      : undefined;
  const colocandoPulsera = !reducido && etapa === 'resultado' && !!pulsera && t < 0.8;
  const perspectiva = escenaEn(consulta, reducido);
  const avatar = perspectiva.paciente;
  const cama = perspectiva.camilla;
  const camillero = perspectiva.camillero;
  const pacientePos = avatar?.posicion ?? anclas.asiento;
  const escala = escalaPersonaje(paciente.altura);
  const placa = placaTallimetro(reducido ? 4 : t, paciente.altura);
  const contando = entrevista && voz && avatar?.gesto === 'sentado';
  const temp = faseSensor(consulta, 'temperatura');
  const oxi = faseSensor(consulta, 'spo2');
  const sentado = entrevista && avatar?.gesto === 'sentado';
  const colocandoOxi = sentado && oxi === 'colocando';
  const termometroActivo = sentado && temp !== 'sin_sensor' && temp !== 'estable' && t < 3.9;
  const fiebre = /\bfiebre\b/i.test(consulta.sintomas) && temp === 'estable';
  const pulso = valorSensor(consulta, 'frecuenciaCardiaca');
  const enfermera = perspectiva.enfermera;
  const asistiendo =
    (llegada && t > 2.8) ||
    colocandoOxi ||
    termometroActivo ||
    evaluar ||
    Boolean(identificacion && consulta.errorDni);
  const uniforme =
    paciente.sexo === 'Femenino'
      ? '#645387'
      : paciente.sexo === 'Masculino'
        ? '#465d85'
        : '#524e77';
  return (
    <>
      {Object.entries(anclas).map(([nombre, posicion]) => (
        <group key={nombre} name={nombre} position={posicion} />
      ))}
      {[
        ...obstaculos.filter((caja) => caja.nombre.startsWith('jamba')),
        ...puertas(perspectiva.entrada, perspectiva.emergencia),
      ].map((caja) => (
        <Caja
          key={caja.nombre}
          posicion={caja.centro}
          tamano={caja.tamaño}
          color={caja.nombre.startsWith('jamba') ? '#456c78' : '#83aeb5'}
        />
      ))}
      <PersonajeTriaje
        posicion={enfermera.posicion}
        giro={enfermera.giro}
        gesto={asistiendo || colocandoPulsera ? 'señalar' : enfermera.gesto}
        papel="enfermería"
        objetivoMano={colocandoPulsera ? manoPaciente : undefined}
        pausa={pausa}
        ritmo={enfermera.ritmo * ritmo}
        uniforme="#267d77"
        negar={Boolean(
          (evaluar && consulta.errorEvaluacion) || (identificacion && consulta.errorDni)
        )}
      />
      {perspectiva.personas.map((persona, i) => (
        <PersonajeTriaje
          key={persona.nombre}
          papel="personal de fondo"
          posicion={persona.posicion}
          giro={persona.giro}
          gesto={persona.gesto}
          fase={i * 0.76 + 0.22}
          ritmo={persona.ritmo}
          uniforme={['#894d50', '#846840', '#53567a'][i]}
          piel={['#b78966', '#d7aa89', '#955f51'][i]}
          pausa={pausa}
        />
      ))}
      {avatar && (
        <PersonajeTriaje
          posicion={avatar.posicion}
          papel="paciente"
          pulsera={pulsera ? { ...pulsera, destino: manoPaciente } : undefined}
          giro={avatar.giro}
          escala={escala}
          gesto={contando ? 'hablar_gesticulando' : avatar.gesto}
          uniforme={uniforme}
          voz={contando}
          pausa={pausa}
          ritmo={avatar.ritmo * ritmo}
          fiebre={fiebre}
          postura={fiebre ? 0.055 : 0}
        />
      )}
      {cama && camillero && (
        <>
          <Camilla pos={cama.posicion} giro={cama.giro} />
          <PersonajeTriaje
            posicion={camillero.posicion}
            papel="camillero"
            giro={camillero.giro}
            gesto={camillero.gesto}
            uniforme="#388199"
            pausa={pausa}
            ritmo={camillero.ritmo * ritmo}
            manos={[1.08, 0.34]}
          />
          {cama.paciente && (
            <group position={cama.posicion} rotation={[0, cama.giro, 0]}>
              <group position={anclas.colchon} rotation={[-Math.PI / 2, 0, 0]}>
                <PersonajeTriaje
                  posicion={[0, 0, 0]}
                  escala={escala}
                  papel="paciente"
                  pulsera={pulsera}
                  uniforme={uniforme}
                  gesto="acostarse"
                  pausa={pausa}
                  fiebre={fiebre}
                  fijarPose
                />
              </group>
            </group>
          )}
        </>
      )}
      {identificacion && (ocupado || (Boolean(paciente.nombreCompleto) && t < 1.48)) && (
        <group>
          <Caja posicion={[-3.18, 0.8, -0.42]} tamano={[0.17, 0.017, 0.112]} color="#eaf3eb" />
          <mesh position={[-3.18 + Math.sin(t * 3) * 0.071, 0.91, -0.42]}>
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
          <Caja posicion={placa.centro} tamano={placa.tamaño} color="#557682" metal={0.35} />
          {paciente.peso !== undefined && (
            <Rotulo
              titulo={
                MathUtils.lerp(paciente.peso * 0.82, paciente.peso, Math.min(1, t / 3.95)).toFixed(
                  1
                ) + ' kg'
              }
              detalle="Balanza"
              posicion={[0.23, 1.38, 0.49]}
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
          {sentado && oxi !== 'sin_sensor' && (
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
      {mostrarResultado && resultado && progresoPulsera > 0.8 && (
        <>
          <Rotulo
            titulo={resultado.urgencia}
            detalle="Clasificación de triaje"
            posicion={
              derivar
                ? [destinos[resultado.urgencia][0], 2.25, destinos[resultado.urgencia][2] + 0.1]
                : [1.78, 1.75, -0.31]
            }
            ancho={derivar ? 1.45 : 1.23}
            color={coloresPulsera[resultado.urgencia]}
          />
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
