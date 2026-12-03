# Guía de Inicio Local: Backend y Frontend — Nautilus UMC

**Backend:** NestJS + Prisma + PostgreSQL | **Frontend:** React + Vite + Tailwind CSS v4 | **Entorno:** Desarrollo Local

> Para ejecutar **Nautilus UMC** en tu equipo necesitas mantener **dos terminales abiertas en paralelo**: una ejecutando el servidor **Backend** (API y base de datos) y otra ejecutando el servidor de desarrollo del **Frontend** (interfaz web).

---

## 1. Requisitos Previos

Antes de encender los servidores, verifica que tu equipo cuente con lo siguiente:

- **Node.js y npm:** instalados y disponibles en la terminal (puedes comprobarlo con `node -v` y `npm -v`).
- **PostgreSQL activo:** el servicio de base de datos debe estar encendido (ya sea instalado localmente en tu sistema operativo o mediante contenedor Docker).
- **Archivo de entorno del Backend:** asegúrate de tener configurado el archivo `.env` en la raíz del proyecto Backend con la cadena de conexión `DATABASE_URL` y la clave `JWT_SECRET`.

---

## 2. Paso 1: Encender el Servidor Backend (NestJS + Prisma)

El Backend debe iniciarse primero para que la interfaz web pueda autenticarse y consultar datos desde el primer momento.

1. Abre una terminal y ubícate dentro de la carpeta del proyecto Backend:

```bash
cd [ruta-carpeta-backend]
```

2. **Solo la primera vez** (o después de hacer `git pull` con nuevos paquetes), instala las dependencias y sincroniza Prisma con la base de datos:

```bash
npm install
npx prisma generate
npx prisma migrate dev
```

3. Enciende el servidor en modo desarrollo (con recarga automática al guardar cambios):

```bash
npm run start:dev
```

**Verificación:** cuando la consola muestre que la aplicación NestJS inició sin errores, el servidor estará escuchando en `http://localhost:3000`. **No cierres esta terminal.**

---

## 3. Paso 2: Encender el Servidor Frontend (React + Vite)

Con el Backend ya corriendo, abre una **segunda terminal** independiente para levantar la aplicación web.

1. Ubícate dentro de la carpeta del proyecto Frontend:

```bash
cd [ruta-carpeta-frontend]
```

2. **Solo la primera vez** (o cuando se agreguen nuevas librerías), instala las dependencias:

```bash
npm install
```

3. Enciende el servidor de desarrollo de Vite:

```bash
npm run dev
```

**Verificación:** Vite imprimirá la dirección local en consola (por defecto `http://localhost:5173`). Abre esa URL en tu navegador para ingresar a **Nautilus UMC**.

---

## 4. Referencia Rápida de Servicios y Comandos

| Servicio | Comando de Inicio | URL Local | Para Detenerlo |
| :--- | :--- | :--- | :--- |
| **Backend (API)** | `npm run start:dev` | `http://localhost:3000` | Presionar `Ctrl + C` en su terminal |
| **Frontend (Web)** | `npm run dev` | `http://localhost:5173` | Presionar `Ctrl + C` en su terminal |
| **Prisma Studio** *(Opcional)* | `npx prisma studio` | `http://localhost:5555` | Visor visual de tablas en PostgreSQL |

---

## 5. Solución de Problemas Frecuentes

| Síntoma / Error | Causa Probable | Cómo Resolverlo |
| :--- | :--- | :--- |
| `ERR_CONNECTION_REFUSED` en el navegador | El Backend está apagado o en otro puerto. | Verifica que la terminal del Backend siga abierta y corriendo en el puerto `3000`. |
| `Can't reach database server` al iniciar NestJS | PostgreSQL no está iniciado o `DATABASE_URL` es incorrecta. | Inicia el servicio de PostgreSQL en tu equipo y comprueba usuario, clave y puerto en el archivo `.env`. |
| `EADDRINUSE: address already in use :::3000` | Ya existe otra instancia del Backend corriendo en el puerto 3000. | Cierra la terminal anterior donde dejaste el servidor encendido o detén el proceso previo antes de volver a ejecutar `npm run start:dev`. |
| Errores de campos inexistentes en Prisma | El cliente de Prisma está desactualizado tras un cambio de esquema. | Detén el Backend, ejecuta `npx prisma generate` y `npx prisma migrate dev`, y vuelve a encender con `npm run start:dev`. |
