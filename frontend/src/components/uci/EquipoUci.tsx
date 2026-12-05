import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  type Group,
} from 'three';
import { cifra, constantes, dniParcial, formatoHora } from '../../services/presentacionUci';
import { faseTexto, tiemposUci } from '../../services/remedicionUci';
import { BarraUci, CajaUci } from './EntornoUci';
import { suavizar } from './navegacionUci';
import type { CamaEscenaUci, EstadoDatosSala, MedicionEscenaUci } from './tiposEscenaUci';

const colores = ['#9de996', '#ffd795', '#84e4f4'];
const avisos = {
  EN_ESPERA: 'Esperando dispositivo',
  ACTIVA: 'Señal activa',
  DESACTUALIZADA: 'Señal desactualizada',
  SIN_CONEXION: 'Sin conexión',
};

function trazo(ctx: CanvasRenderingContext2D, pulso: number, tiempo: number, factor: number) {
  ctx.beginPath();
  for (let x = 0; x <= 910; x += 4) {
    const fase = (((x / 180 - (tiempo * pulso) / 60) % 1) + 1) % 1;
    const altura =
      (Math.exp(-((fase - 0.2) ** 2) / 0.0013) -
        0.44 * Math.exp(-((fase - 0.267) ** 2) / 0.002) +
        0.3 * Math.exp(-((fase - 0.51) ** 2) / 0.013)) *
      32 *
      factor;
    if (!x) ctx.moveTo(56, 425 - altura);
    else ctx.lineTo(56 + x, 425 - altura);
  }
  ctx.strokeStyle = '#80d8a9';
  ctx.lineWidth = 3;
  ctx.stroke();
}

export function MonitorUci({
  cama,
  medicion,
  pendiente,
  suave,
  estadoSala,
}: {
  cama: CamaEscenaUci;
  medicion?: MedicionEscenaUci;
  pendiente: boolean;
  suave: boolean;
  estadoSala: EstadoDatosSala;
}) {
  const gl = useThree((estado) => estado.gl);
  const dibujo = useMemo(() => {
    const escala = Math.min(2, Math.max(1, Math.ceil(gl.getPixelRatio())));
    const canvas = document.createElement('canvas');
    canvas.width = 1024 * escala;
    canvas.height = 512 * escala;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(escala, escala);
    const textura = new CanvasTexture(canvas);
    textura.colorSpace = SRGBColorSpace;
    textura.minFilter = LinearMipmapLinearFilter;
    textura.magFilter = LinearFilter;
    textura.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return { ctx, textura };
  }, [gl]);
  const dibujoRef = useRef<typeof dibujo | null>(null);
  useEffect(() => {
    dibujoRef.current = dibujo;
    return () => {
      dibujoRef.current = null;
      dibujo.textura.dispose();
    };
  }, [dibujo]);

  const anterior = useRef(-1);
  const ultimaPantalla = useRef('');
  const momentoResultado = useRef<number | undefined>(undefined);
  const { ingreso, lectura, senal, numero } = cama;
  const fija = ingreso?.mediciones[0];
  const activo = !pendiente && !!ingreso;
  const alta = ingreso?.estado === 'EGRESADO' && fija?.detalle?.tipo === 'ALTA_SIMULADA';
  const fase = medicion?.fase;
  const resultado = medicion?.resultado;
  const vivo = lectura && (!fija || lectura.timestamp > fija.tomadaEn) ? lectura : null;
  const signos = fase === 'RESULTADO' && resultado ? resultado : (vivo ?? fija);
  const etapaMidiendo = fase === 'MIDIENDO' || fase === 'COLOCANDO_SENSORES';
  const senalActiva = estadoSala === 'vigente' && senal === 'ACTIVA';
  useFrame(({ clock }) => {
    const tiempo = clock.elapsedTime;
    if (tiempo - anterior.current < 0.13 && anterior.current !== -1) return;
    anterior.current = tiempo;
    if (fase === 'RESULTADO') momentoResultado.current ??= tiempo;
    else momentoResultado.current = undefined;
    const giro =
      momentoResultado.current === undefined || suave
        ? 1
        : suavizar((tiempo - momentoResultado.current) / 0.34);
    const frame = dibujoRef.current;
    if (!frame) return;
    const lecturaFresca = vivo?.timestamp ?? fija?.tomadaEn;
    const paso = medicion?.transcurrido ?? 0;
    const estabilizadas = etapaMidiendo
      ? Number(paso >= tiemposUci.temperatura) + Number(paso >= tiemposUci.oxigenoPulso)
      : 2;
    const firma = [
      numero,
      activo,
      alta,
      pendiente,
      estadoSala,
      ingreso?.id,
      ingreso?.triaje.nombreCompleto,
      ingreso?.triaje.edad,
      ingreso?.triaje.dni,
      senal,
      fase,
      lecturaFresca,
      resultado?.id,
      estabilizadas,
    ].join('|');
    const graficar = estadoSala === 'vigente' && signos && (senalActiva || etapaMidiendo);
    const animada = !suave && activo && (graficar || giro < 1);
    if (!animada && ultimaPantalla.current === firma) return;
    ultimaPantalla.current = firma;
    const ctx = frame.ctx;
    ctx.fillStyle = '#101d22';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = '#213c43';
    ctx.fillRect(0, 0, 1024, 104);
    ctx.fillStyle = '#eaf6f1';
    ctx.font = '700 40px system-ui';
    ctx.fillText('CAMA ' + String(numero).padStart(2, '0'), 51, 65);
    ctx.textAlign = 'right';
    ctx.font = '600 29px system-ui';
    ctx.fillStyle = activo && (senalActiva || alta) ? '#a1f0c4' : '#f9db99';
    ctx.fillText(
      estadoSala === 'sin-datos'
        ? 'Estado sin confirmar'
        : estadoSala === 'desactualizada'
          ? 'Últimos datos'
          : pendiente
            ? 'Conectando sensores'
            : !activo
              ? 'En espera'
              : etapaMidiendo || fase === 'RESULTADO'
                ? faseTexto[fase!]
                : alta
                  ? 'Alta simulada'
                  : avisos[senal],
      971,
      63,
      665
    );
    ctx.textAlign = 'left';

    if (!activo) {
      ctx.fillStyle = '#d5e8ec';
      ctx.font = '700 68px system-ui';
      const mensaje =
        estadoSala !== 'vigente' ? 'Sin confirmar' : pendiente ? 'Preparando cama' : 'Cama libre';
      ctx.fillText(mensaje, 51, 256, 917);
    } else {
      const paciente = ingreso.triaje;
      ctx.fillStyle = '#f2f5ec';
      ctx.font = '700 43px system-ui';
      ctx.fillText(paciente.nombreCompleto || 'Paciente', 51, 166, 920);
      ctx.font = '500 28px system-ui';
      ctx.fillStyle = '#b9d0d0';
      ctx.fillText(
        (paciente.edad === null ? '' : paciente.edad + ' años · ') +
          'DNI ' +
          dniParcial(paciente.dni),
        54,
        205,
        920
      );
      constantes.forEach(({ clave, nombre, unidad }, i) => {
        const x = 53 + i * 310;
        ctx.fillStyle = colores[i];
        ctx.font = '600 30px system-ui';
        ctx.fillText(nombre + ' · ' + unidad, x, 264, 290);
        const bloqueado =
          etapaMidiendo &&
          (medicion?.transcurrido ?? 0) <
            (clave === 'temperatura' ? tiemposUci.temperatura : tiemposUci.oxigenoPulso);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, 275, 300, 83);
        ctx.clip();
        ctx.globalAlpha = 0.25 + 0.75 * giro;
        ctx.font = '700 71px ui-monospace, monospace';
        ctx.fillText(bloqueado ? '···' : cifra(signos?.[clave]), x, 338 + (1 - giro) * 60, 290);
        ctx.restore();
      });
      ctx.strokeStyle = '#325057';
      ctx.lineWidth = 2;
      for (let x = 54; x < 977; x += 36) ctx.strokeRect(x, 373, 36, 70);
      if (graficar)
        trazo(
          ctx,
          signos.pulso,
          suave ? 0 : tiempo,
          etapaMidiendo ? 0.65 + Math.sin(tiempo * 5) * 0.2 : 1
        );
      ctx.fillStyle = '#bfd3d7';
      ctx.font = '500 25px system-ui';
      const fecha =
        fase === 'RESULTADO' && resultado
          ? resultado.tomadaEn
          : (vivo?.timestamp ?? fija?.tomadaEn);
      ctx.fillText('Última medición ' + formatoHora(fecha), 54, 482, 850);
    }
    frame.textura.needsUpdate = true;
  });
  return (
    <group position={[1.08, 1.94, -1.74]} rotation={[-0.1, -0.13, 0]}>
      <CajaUci pos={[0, 0, 0]} tam={[1.36, 0.73, 0.122]} color="#314b4c" />
      <mesh position={[0, 0, 0.063]}>
        <planeGeometry args={[1.27, 0.636]} />
        <meshBasicMaterial map={dibujo.textura} toneMapped={false} />
      </mesh>
      <CajaUci
        pos={[0.53, -0.342, 0.071]}
        tam={[0.045, 0.018, 0.018]}
        color={senalActiva ? '#47d294' : '#d0aa63'}
        brillo
      />
      <BarraUci pos={[0.49, -0.74, -0.28]} alto={1.15} radio={0.062} color="#a9bdb7" />
      <group rotation={[0, 0.42, 0]} position={[0.32, -0.41, -0.16]}>
        <CajaUci pos={[0, 0, 0]} tam={[0.58, 0.09, 0.113]} color="#aac1b5" />
        <BarraUci pos={[-0.24, 0.03, 0]} alto={0.17} radio={0.075} />
      </group>
    </group>
  );
}

export function InstrumentalUci() {
  return (
    <group>
      <group position={[1.91, 0, -1.47]}>
        <BarraUci pos={[0, 1.13, 0]} alto={2.15} />
        <BarraUci pos={[0, 0.11, 0]} alto={0.22} radio={0.16} color="#587074" />
        <CajaUci pos={[0, 2.15, 0]} tam={[0.36, 0.034, 0.044]} color="#acbcbb" />
        <mesh position={[-0.13, 1.94, 0.018]} scale={[0.075, 0.155, 0.042]} castShadow>
          <sphereGeometry args={[1, 16, 10]} />
          <meshStandardMaterial color="#dcebd5" transparent opacity={0.81} roughness={0.27} />
        </mesh>
        <CajaUci pos={[-0.13, 1.81, 0.018]} tam={[0.035, 0.12, 0.029]} color="#e6eadd" />
        <CajaUci pos={[0.018, 1.33, 0.017]} tam={[0.15, 0.22, 0.102]} color="#e8eae3" />
        <CajaUci pos={[0.018, 1.38, 0.071]} tam={[0.094, 0.09, 0.017]} color="#31847c" brillo />
      </group>
      <group position={[1.1, 0, -2.35]}>
        <CajaUci pos={[0, 0.42, 0]} tam={[0.62, 0.79, 0.54]} color="#a8bab6" />
        <CajaUci pos={[0, 0.85, 0]} tam={[0.67, 0.066, 0.59]} color="#e4e9db" />
        {[0.26, 0.5, 0.72].map((alto) => (
          <CajaUci key={alto} pos={[0, alto, 0.278]} tam={[0.21, 0.031, 0.045]} color="#597579" />
        ))}
      </group>
    </group>
  );
}

export function BarandasUci({ baja }: { baja: boolean }) {
  const lateral = useRef<Group>(null);
  useFrame((_, delta) => {
    if (lateral.current)
      lateral.current.position.y +=
        ((baja ? -0.44 : 0) - lateral.current.position.y) * Math.min(1, delta * 7);
  });
  return (
    <>
      {[-1, 1].map((lado) => (
        <group key={lado} ref={lado < 0 ? lateral : undefined} position={[lado * 0.69, 0, 0]}>
          <CajaUci pos={[0, 1.13, 0.21]} tam={[0.057, 0.058, 1.94]} color="#c2cfcb" />
          <CajaUci pos={[0, 0.94, 0.21]} tam={[0.049, 0.052, 1.94]} color="#9cadaa" />
          {[-0.71, -0.11, 0.57, 1.15].map((z) => (
            <BarraUci key={z} pos={[0, 0.956, z]} alto={0.38} radio={0.021} />
          ))}
        </group>
      ))}
    </>
  );
}
