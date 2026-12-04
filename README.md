# MediSync Perú - Sistema de Triaje & Telemetría UCI 🚀

> **Plataforma de apoyo al triaje** para la automatización de triajes hospitalarios, procesamiento asistido por Inteligencia Artificial, monitoreo IoT de constante vital biométrica y bots RPA de extracción masiva de reportes.

---

## 🛠️ Tecnologías y Arquitectura

### **Frontend & UI**
* **React 19** con **TypeScript** y **Vite**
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

### 4. Sala de triaje y UCI virtual

En Inicio, abre **Nueva consulta**. La sala se divide en siete páginas. Identifica al paciente por DNI, completa su edad y, si el proveedor de identidad no devuelve el nombre, escríbelo en la ficha. Registra peso y talla antes de la entrevista. La evaluación requiere síntomas confirmados y temperatura, SpO₂ y pulso capturados.

La estación **DISP-TRIAJE-01** toma una sesión exclusiva al abrir Entrevista. El equipo de medición publica una lectura para esa sesión con el encabezado Authorization Bearer configurado en IOT_TRIAJE_TOKEN. Pasado el tiempo de espera, se habilita el ingreso manual. El JWT de la sesión y el token del equipo son distintos.

El puente Node de la estación admite IOT_TRIAJE_INPUT, la ruta a un archivo JSON que debe actualizar el dispositivo con frecuenciaCardiaca, temperatura, spo2 y timestamp ISO 8601. El puente solo reenvía capturas posteriores al inicio de la sesión.

~~~powershell
$env:IOT_API_URL = 'http://localhost:3000/api/sensores'
$env:IOT_TRIAJE_INPUT = 'C:\ruta\lectura-estacion.json'
node iot-device/iot-simulador.js
~~~

El emulador de **Cama 4** sigue enviando telemetría al mismo endpoint. En **Cama 5**, el caso de triaje conserva los valores y las horas de captura al cortar y recuperar la señal. Una vez derivado el paciente, puedes abrir la UCI desde el historial.

## 🧪 Pruebas de Automatización e Integración

1. **Monitoreo IoT:** Inicia el emulador y abre el monitor de Cama 4 en la UCI virtual. Pulso, temperatura y SpO₂ se actualizan con cada lectura.
2. **Flujo de Triaje IA:** Envía un caso sintomático desde el frontend o mediante el flujo automatizado de correo en **Make.com** para recibir la clasificación de urgencia.
3. **Extracción RPA:** Ejecuta el comando `npx tsx rpa-bot/bot_reporte.ts` para presenciar la automatización del navegador completando credenciales y descargando informes clínicos.

---
## Configuración de Gemini

Copia backend/.env.example a backend/.env y configura GEMINI_API_KEY en el archivo local. GEMINI_MODEL permite elegir el modelo disponible para tu proyecto y AI_TIMEOUT_MS controla el tiempo máximo de espera. Las variables del proceso tienen prioridad sobre el archivo local.

GET /api/estado-ia comprueba el modelo en Gemini y responde con su estado y el motivo del fallo. La evaluación solicita JSON estructurado y registra códigos del proveedor sin guardar la clave ni imprimir la respuesta original. La clave local se mantiene fuera de Git.

