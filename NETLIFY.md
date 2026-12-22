# Deploy Encore to Netlify

Connect the GitHub repository as a Git-based project, select `main`, and use the repository root as the base directory. Do not upload `dist` or use a static-site preset: Encore requires server-side API routes. `netlify.toml` selects the native Next.js production build and `.next` publish directory; Netlify's Next.js adapter handles the server functions.

## Runtime settings

Configure the following variables in Netlify's project environment settings for server functions in the intended deploy context. Do not commit their values, expose them with a `NEXT_PUBLIC_` prefix, or paste them into build logs.

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `LIVEKIT_URL`
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`
- `ENCORE_SWEEP_SECRET`

The home page and local tour can load without credentials. Live sign-in and matching require working services. `/api/config` exposes only the public Supabase URL/key and a configured flag. The other credentials remain server-side.

Before enabling real users, apply and verify all required database migrations, including 008–011 for the saved international update, as described in `DEPLOYMENT.md`. Add the exact Netlify origin to Supabase Auth's allowed redirect URLs, review Google OAuth settings, and configure the signed LiveKit webhook and secret-protected maintenance watchdog for the actual hosting endpoint. Do not move production traffic or repoint the existing watchdog until the new host has been verified.

## Verification

Trigger a clean deploy after connecting GitHub. Open `/`, `/login`, `/api/config`, and `/favicon.svg`. The config response must use `Cache-Control: no-store`; an unauthenticated POST to `/api/internal/sweep` must return 401. Refer to the Netlify deploy log if the build fails, and never print environment values while troubleshooting.
