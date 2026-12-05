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
* **IoT Emulator:** Node.js Edge Script que publica pulso, temperatura y SpO₂ para los ingresos activos.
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

Configura el puente y sus credenciales según la [guía de UCI](docs/ta5-uci-virtual.md). Para iniciarlo:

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

En Inicio, abre **Nueva consulta**. Identifica a la persona por DNI y completa su edad. El backend genera una captura automática de peso, talla y signos para la consulta. Los valores se revelan durante la antropometría y la entrevista. La evaluación usa los síntomas confirmados y la captura completa del prototipo.

**Consultar DNI** requiere una sesión activa y recupera el nombre del triaje más reciente con ese DNI. Para consultar un DNI que todavía no figura en el historial, configura `DNI_API_TOKEN` en las variables del backend en Render o en `backend/.env` para desarrollo. Guarda solo el token del proveedor. La consulta externa se puede habilitar con una cuenta autorizada. Si el servicio está desactivado o no encuentra el DNI, el formulario permite ingresar el nombre manualmente. [Documentación de la API de DNI](https://decolecta.gitbook.io/docs/servicios/integrations-2).

Los triajes de urgencia alta llegan a la cola de UCI. Los de urgencia media requieren una propuesta del personal. **Continuar en la UCI** y **Confirmar ingreso** asignan la primera cama libre. El comando `pnpm --dir frontend run preview:local` compila y sirve la interfaz en el puerto 5192. Consulta la configuración de los equipos en la [guía de UCI](docs/ta5-uci-virtual.md).

## 🧪 Pruebas de Automatización e Integración

1. **Monitoreo IoT:** Inicia el emulador y selecciona una cama ocupada en la UCI virtual. Pulso, temperatura y SpO₂ se actualizan con cada lectura.
2. **Flujo de Triaje IA:** Envía un caso sintomático desde el frontend o mediante el flujo automatizado de correo en **Make.com** para recibir la clasificación de urgencia.
3. **Extracción RPA:** Ejecuta el comando `npx tsx rpa-bot/bot_reporte.ts` para presenciar la automatización del navegador completando credenciales y descargando informes clínicos.

---
## Configuración de Gemini

Copia backend/.env.example a backend/.env y configura GEMINI_API_KEY en el archivo local. GEMINI_MODEL elige el modelo principal. GEMINI_FALLBACK_MODEL permite indicar otro modelo disponible en tu proyecto para el único reintento ante un fallo temporal. Con un modelo alternativo, el primer intento dispone de la mitad del plazo total. AI_TIMEOUT_MS controla ese plazo, con un valor predeterminado de 65 segundos. Las variables del proceso tienen prioridad sobre el archivo local.

GET /api/estado-ia comprueba el modelo en Gemini y responde con su estado y el motivo del fallo. La evaluación solicita JSON estructurado y registra códigos del proveedor sin guardar la clave ni imprimir la respuesta original. La clave local se mantiene fuera de Git.

