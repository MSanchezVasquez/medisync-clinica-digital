import { useAnimatedTraslado } from '../../hooks/useAnimatedTraslado';
import { PersonajeTriaje } from './PersonajeTriaje';
import { PacienteEscena, RuedasUci } from './PacienteEscenaUci';
import { CajaUci } from './EntornoUci';
import {
  centroCama,
  centroZ,
  lateralCama,
  recorrerUci,
  rutaCamilla,
  suavizar,
  tiemposTraslado,
} from './navegacionUci';
import type { TrasladoUci } from './tiposEscenaUci';

export function TrasladoEscenaUci({ traslado }: { traslado: TrasladoUci }) {
  const t = useAnimatedTraslado(traslado);
  if (t >= tiemposTraslado.fin) return null;
  const entrando = traslado.tipo === 'ingreso';
  const x = centroCama(traslado.cama);
  const lateral = lateralCama(traslado.cama);
  const ruta = rutaCamilla(traslado.cama);
  const ocupando = t >= tiemposTraslado.asistencia && t < tiemposTraslado.colchón;
  const avance =
    t < tiemposTraslado.llegada
      ? (t - tiemposTraslado.puerta) / (tiemposTraslado.llegada - tiemposTraslado.puerta)
      : t < tiemposTraslado.conexion
        ? 1
        : 1 - (t - tiemposTraslado.conexion) / (tiemposTraslado.fin - tiemposTraslado.conexion);
  const { posicion, giro, distancia } = recorrerUci(ruta, avance);
  const moviendose = t < tiemposTraslado.llegada || t >= tiemposTraslado.conexion;
  const caminando =
    (t >= tiemposTraslado.puerta && t < tiemposTraslado.llegada) || t >= tiemposTraslado.conexion;
  const fraccion = suavizar(
    (t - tiemposTraslado.asistencia) / (tiemposTraslado.colchón - tiemposTraslado.asistencia)
  );
  const pacienteEnPantalla = entrando
    ? t < tiemposTraslado.colchón
    : t >= tiemposTraslado.asistencia;
  const pacienteX = ocupando
    ? lateral + (x - lateral) * (entrando ? fraccion : 1 - fraccion)
    : posicion[0];
  const pacienteZ = ocupando ? centroZ : posicion[2];
  const levantar = ocupando ? Math.sin(fraccion * Math.PI) * 0.18 : 0;
  const rota = moviendose ? giro + (t >= tiemposTraslado.conexion ? Math.PI : 0) : Math.PI / 2;
  const paso = Math.max(0.75, distancia / 6.1);
  const ladoCamillero = Math.cos(rota) * 0.94;
  return (
    <group>
      <group position={posicion} rotation={[0, moviendose ? giro : 0, 0]}>
        <CajaUci pos={[0, 0.66, 0]} tam={[0.96, 0.2, 2.49]} color="#78949b" />
        <CajaUci pos={[0, 0.8, 0]} tam={[0.91, 0.145, 2.44]} color="#d0e5d9" />
        <CajaUci pos={[0, 0.93, 1.24]} tam={[1.08, 0.055, 0.062]} color="#d3dfda" />
        <CajaUci pos={[0, 0.35, 0]} tam={[0.78, 0.12, 1.91]} color="#618389" />
        <RuedasUci ancho={0.38} largo={1.01} />
      </group>
      {pacienteEnPantalla && (
        <group position={[pacienteX, levantar, pacienteZ]} rotation={[0, moviendose ? giro : 0, 0]}>
          <PacienteEscena
            ingreso={traslado.ingreso}
            respaldo={0}
            suave={false}
            conectado={false}
            pulso={traslado.ingreso.mediciones[0]?.pulso}
          />
        </group>
      )}
      <PersonajeTriaje
        posicion={[posicion[0] + Math.sin(rota) * -0.97, 0, posicion[2] - ladoCamillero]}
        giro={rota}
        escala={0.98}
        uniforme="#31697f"
        papel="camillero"
        gesto={caminando ? 'empujar_camilla' : 'señalar'}
        ritmo={paso}
        manos={caminando ? [0.93, 0.33] : undefined}
      />
      {!caminando && (
        <PersonajeTriaje
          posicion={[lateral + 0.03, 0, centroZ + 1.43]}
          giro={0.55}
          escala={0.93}
          uniforme="#327777"
          papel="enfermería"
          gesto={ocupando ? 'señalar' : 'idle_respirando'}
          manos={ocupando ? [1.11, 0.33] : undefined}
        />
      )}
    </group>
  );
}
