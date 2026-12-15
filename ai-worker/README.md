# Asistente con IA de Calculadoras MX (Worker de Cloudflare)

Pequeño Worker que recibe el resultado de una calculadora desde el sitio (GitHub Pages) y le pide a la **API gratuita de Gemini (Google AI Studio)** una explicación en español. La clave de Gemini **solo existe como secreto del Worker**: no está en el sitio, ni en el repositorio, ni en los logs.

```
Navegador (GitHub Pages) ──POST /api/explain──▶ Worker (Cloudflare) ──x-goog-api-key──▶ Gemini
```

## Qué hace (y qué protege)

- Solo `POST /api/explain` desde los orígenes de `ALLOWED_ORIGINS` (por defecto `https://juanma280597.github.io`).
- Topes de entrada: cuerpo ≤ 6 000 bytes, pregunta ≤ 300 caracteres, datos ≤ 1 200 y resultado ≤ 1 800 caracteres, solo 6 calculadoras reconocidas.
- Límite de uso: 6 consultas / 10 min y 20 / día por IP, y 400 / día en total (Gemini gratis permite menos, así que además hay respaldo cuando devuelve 429).
- Tiempo máximo de 9 s por modelo. Prueba `GEMINI_MODEL` en orden (por defecto `gemini-3.5-flash-lite,gemini-3.1-flash-lite`).
- **Respaldo elegante:** sin clave, sin cuota, con timeout o con error, responde `{ ok:false, fallback:true, message }` y el sitio muestra un texto útil; el cálculo nunca se ve afectado.
- No registra cuerpos de petición ni la clave. La clave viaja en el encabezado `x-goog-api-key`, nunca en la URL.

## Lo que tienes que hacer tú (Juan Manuel)

1. Crea la clave en <https://aistudio.google.com/apikey> (capa gratuita). **No la pegues en chats, issues ni en el repo.**
2. Despliega el Worker (una sola vez), desde la carpeta `ai-worker/`:
   ```bash
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put GEMINI_API_KEY    # pega la clave cuando la pida
   ```
   Alternativa en el panel: *Workers & Pages → Create → Import a repository → calculadoras-mx*, con **Root directory = `ai-worker`**; luego *Settings → Variables and Secrets → Add → tipo **Secret**, nombre `GEMINI_API_KEY`*.
3. Copia la URL del Worker (`https://calculadoras-mx-ia.<tu-subdominio>.workers.dev`) y en `ai-config.js` del sitio pon:
   ```js
   window.CALC_AI = { endpoint: "https://calculadoras-mx-ia.<tu-subdominio>.workers.dev/api/explain" };
   ```
   Mientras `endpoint` esté vacío, el asistente **no se muestra** y el sitio funciona igual que antes.
4. (Opcional) Límite compartido entre instancias: crea un KV y descomenta el bloque `kv_namespaces` de `wrangler.toml` (binding `RATE_LIMIT_KV`).

Variables no secretas opcionales: `ALLOWED_ORIGINS` (lista separada por comas), `GEMINI_MODEL` (lista separada por comas).

## Pruebas

```bash
npm test            # desde la raíz: calculadoras + Worker (con Gemini simulado)
```

Para probar localmente con un Gemini falso: `npx wrangler dev --var GEMINI_API_KEY:cualquiera GEMINI_API_BASE:http://127.0.0.1:8788 ALLOWED_ORIGINS:http://localhost:8000`.

## Privacidad

Con la capa gratuita, Google puede usar el contenido enviado para mejorar sus productos. Por eso el widget pide no escribir datos personales y `privacidad.html` lo explica. Si algún día se activa facturación en la API, ese uso cambia; revísalo antes.
