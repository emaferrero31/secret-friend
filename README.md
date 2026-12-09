# Amigo Invisible 🎁

App web mobile para organizar un amigo invisible: creás un grupo, compartís el link por WhatsApp, cada uno pone su nombre y, cuando el organizador hace el sorteo, cada persona entra y ve a quién le regala.

- Sin registro ni contraseñas: todo funciona con links secretos.
- El sorteo se hace en la base de datos: **ni el organizador puede ver los resultados de los demás**.
- Exclusiones opcionales (por ejemplo, que una pareja no se toque entre sí).
- Next.js en Vercel + Supabase (Postgres).

## Cómo funciona

| Link | Quién lo tiene | Para qué |
|---|---|---|
| `/admin/<token>` | Solo el organizador | Ver participantes, quitar gente, exclusiones, sortear o deshacer |
| `/g/<código>` | Todo el grupo | Sumarse poniendo el nombre |
| `/p/<token>` | Cada participante (el suyo) | Ver a quién le tocó |

Los links se guardan en el navegador del celu, así que al volver a la página principal aparecen en "Mis grupos". Cada participante tiene un botón para mandarse su link por WhatsApp por si cambia de celu.

**Cuenta opcional** (email + contraseña, en `/cuenta`): funciona como un llavero. Al iniciar sesión, los grupos del dispositivo se vinculan a la cuenta y aparecen en cualquier otro donde entres. Al cerrar sesión se quitan del dispositivo, pero siguen en la cuenta. Tener cuenta no da acceso a nada extra: el organizador sigue sin ver los resultados de los demás.

## Probar en local sin Supabase (modo demo)

```bash
npm install
npm run demo
```

Abrí http://localhost:3000, o desde el celu `http://<IP-de-tu-compu>:3000`. La base de datos corre dentro de la app con [PGlite](https://pglite.dev) y el mismo SQL de `supabase/migrations`, y se guarda en `.demo-db/` (borrala para empezar de cero). El login funciona igual, pero no se mandan mails: el link de "olvidé mi contraseña" aparece en la terminal.

## Puesta en marcha

### 1. Supabase

1. Creá un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecutá **en orden** los archivos de [`supabase/migrations/`](supabase/migrations/):
   - `20261209000000_init.sql`: grupos, participantes y sorteo.
   - `20261209010000_accounts.sql`: cuentas opcionales.

   (Con la CLI de Supabase podés usar `supabase db push`.)
3. En **Project Settings → API**, copiá la **Project URL** y la **anon / publishable key**.
4. Configuración del login (email + contraseña):
   - **Authentication → Sign In / Providers → Email**: dejá activado *Email* y **desactivá "Confirm email"**, así la gente entra apenas se registra, sin esperar un mail.
   - **Authentication → URL Configuration**: en *Site URL* poné la URL de Vercel (`https://tu-app.vercel.app`) y agregá `https://tu-app.vercel.app/reset` en *Redirect URLs*. Ahí cae el link del mail de "olvidé mi contraseña".

### 2. Local

```bash
cp .env.example .env.local   # y completá los dos valores
npm install
npm run dev
```

Abrí http://localhost:3000. Para probarlo en el celu dentro de la misma red, usá la IP de tu compu (`http://192.168.x.x:3000`).

### 3. Vercel

1. Subí el repo a GitHub e importalo en [vercel.com](https://vercel.com).
2. Cargá las variables `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_KEY`.
3. Deploy.

## Seguridad

Las tablas tienen RLS activado sin policies, así que con la key pública no se pueden leer ni modificar directamente. Todo pasa por funciones `SECURITY DEFINER`, que piden el token correspondiente y devuelven solo lo que esa persona puede ver.
