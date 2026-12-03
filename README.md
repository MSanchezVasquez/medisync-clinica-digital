# MediSync Perú - Sistema de Triaje & Telemetría UCI 🚀

> **Plataforma médica de grado clínico** para la automatización de triajes hospitalarios, procesamiento asistido por Inteligencia Artificial, monitoreo IoT de constante vital biométrica y bots RPA de extracción masiva de reportes.

---

## 🛠️ Tecnologías y Arquitectura

### **Frontend & UI**
* **React 18** con **TypeScript** y **Vite**
* **Tailwind CSS** + **Framer Motion** (Micro-interacciones y UI en modo oscuro/claro)
* **Sonner** (Notificaciones flotantes en tiempo real)

### **Backend & Servicios**
* **Node.js** + **Express.js** + **TypeScript**
* **Supabase** (PostgreSQL Relacional en la Nube con ACID Compliance)
* **Docker** & **Docker Compose** (Contenedorización multi-servicio)

### **Automatización, IoT & IA**
* **RPA Bot:** Playwright (Extracción autónoma e interacción con interfaz web)
* **IoT Emulator:** Node.js Edge Script (`DISP-UCI-04` emitiendo HR, Temp, SpO2 cada 5s)
* **No-Code / Low-Code:** Make.com (Canal automatizado de triaje por correo electrónico)
* **Laboratorio IA:** Streamlit + Python (Auditoría de respuestas del modelo)

---

## Estructura del Monorepositorio

```bash
medisync-peru/
├── backend/          # REST API con Express, TypeScript y conexión Supabase
├── frontend/         # Dashboard en React, Tailwind CSS, Notificaciones y Perfil
├── rpa-bot/          # Bot RPA autónomo con Playwright (bot_reporte.ts)
├── iot-device/       # Emulador de telemetría IoT biométrica (iot-simulador.js)
├── streamlit/        # Módulo de laboratorio y auditoría de IA en Python
├── docker-compose.yml # Orquestación local multi-servicio con hot-reload
└── README.md         # Documentación principal del sistema

```

---

## Guía de Instalación y Despliegue Local

### 1️. Clonar el Repositorio

```bash
git clone [https://github.com/MSanchezVasquez/medisync-clinica-digital.git](https://github.com/MSanchezVasquez/medisync-clinica-digital.git)
cd medisync-peru

```

### 2️. Despliegue con Docker Compose (Recomendado)

Asegúrate de tener **Docker Desktop** abierto y ejecuta en la raíz del proyecto:

```bash
docker compose up -d --build

```

*Esto levantará el backend, frontend y servicios acoplados con **Hot-Reload habilitado** mediante `CHOKIDAR_USEPOLLING=true`.*

---

## Comandos Principales de Ejecución

Ejecuta los siguientes comandos desde la raíz del repositorio.

### 1. Bot RPA de Extraer Reportes (Playwright)

Para ejecutar el bot de automatización robótica de procesos que interactúa de forma autónoma con la plataforma web:

```bash
npx tsx rpa-bot/bot_reporte.ts

```

> **Nota:** La primera vez que lo ejecutes en un nuevo entorno, asegúrate de instalar los navegadores de Playwright:
> ```bash
> npx playwright install
> 
> ```
> 
> 

### 2. Emulador de Telemetría IoT en Tiempo Real

Para iniciar la transmisión continua de constantes vitales (Cama 4 - `DISP-UCI-04`):

```bash
node iot-device/iot-simulador.js

```

### 3. Entorno de Auditoría IA (Streamlit)

Para ejecutar la interfaz de prueba de modelos de Inteligencia Artificial:

```bash
pip install -r streamlit/requirements.txt
streamlit run streamlit/app.py

```

---

### 4. UCI virtual (TA5)

Para seguir el recorrido completo, entra a **Triaje → Practicar con un caso ficticio**. Usa uno de los DNI de práctica, recibe al paciente y escribe sus síntomas. La ficha, el peso, la talla y los signos vitales se completan automáticamente. **Evaluar triaje** usa Gemini si está configurado. Sin Gemini, los síntomas de ejemplo de cada paciente permiten ejecutar una evaluación de demostración. La **Cama 5** parte de las mismas mediciones de ingreso.

Desde **Monitoreo IoT → Entrar a la UCI virtual**, puedes recorrer la sala, consultar el emulador IoT de la **Cama 4** y practicar la pérdida y recuperación de señal en la **Cama 5**. La vista ofrece un modo inmersivo con un visor WebXR compatible.

Para enviar lecturas a la Cama 4, ejecuta el simulador desde PowerShell con el backend local disponible en el puerto 3000. El ejercicio de la Cama 5 genera sus propias lecturas en el navegador.

```powershell
$env:IOT_API_URL = 'http://localhost:3000/api/sensores'
node iot-device/iot-simulador.js
```

Sin `IOT_API_URL`, el simulador usa su destino desplegado. Para preparar la evidencia, consulta el [avance de la memoria técnica U5](docs/ta5-uci-virtual.md).

## 🧪 Pruebas de Automatización e Integración

1. **Monitoreo IoT:** Inicia el emulador IoT y abre `http://localhost:5173/dashboard`. Verás cómo los valores de *Pulso Cardíaco, Temperatura y SpO2* se actualizan dinámicamente cada 5 segundos.
2. **Flujo de Triaje IA:** Envía un caso sintomático desde el frontend o mediante el flujo automatizado de correo en **Make.com** para recibir la clasificación de urgencia.
3. **Extracción RPA:** Ejecuta el comando `npx tsx rpa-bot/bot_reporte.ts` para presenciar la automatización del navegador completando credenciales y descargando informes clínicos.

---
# Configuración de Gemini

Copia backend/.env.example a backend/.env y configura GEMINI_API_KEY en el archivo local. GEMINI_MODEL permite elegir el modelo disponible para tu proyecto y AI_TIMEOUT_MS controla el tiempo máximo de espera. Las variables del proceso tienen prioridad sobre el archivo local.

GET /api/estado-ia comprueba el modelo en Gemini y responde con su estado y el motivo del fallo. La evaluación solicita JSON estructurado y registra códigos del proveedor sin guardar la clave ni imprimir la respuesta original. La clave local se mantiene fuera de Git.

