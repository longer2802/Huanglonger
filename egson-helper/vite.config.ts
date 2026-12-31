import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "egson-dev-api",
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const u = req.url ?? "";
          if (!/^\/api\/(app|webhook|health|img)(\?|$)/.test(u)) return next();
          try {
            const mod = await server.ssrLoadModule("/api/_lib/handlers.ts");
            const chunks: Buffer[] = [];
            for await (const c of req) chunks.push(c as Buffer);
            const headers = new Headers();
            for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
            const request = new Request("http://localhost" + u, { method: req.method, headers, body: req.method === "POST" ? Buffer.concat(chunks) : undefined });
            const r: Response = u.startsWith("/api/app") ? await mod.handleApp(request) : u.startsWith("/api/webhook") ? await mod.handleWebhook(request) : u.startsWith("/api/img") ? await (await server.ssrLoadModule("/api/_lib/img.ts")).handleImg(request) : await mod.handleHealth();
            res.statusCode = r.status;
            r.headers.forEach((v, k) => res.setHeader(k, v));
            res.end(Buffer.from(await r.arrayBuffer()));
          } catch (e) {
            res.statusCode = 500;
            res.end(String(e));
          }
        });
      },
    },
  ],
});
