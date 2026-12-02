import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import fs from "node:fs";
// @ts-expect-error type error without @types/node package
import path from "node:path";
// @ts-expect-error type error without @types/node package
import process from "node:process";
// @ts-expect-error type error without @types/node package
import { fileURLToPath, URL } from "node:url";

const host = process.env.TAURI_DEV_HOST;

interface ProxyHeader {
  key: string;
  value: string;
}

interface ProxyFormDataField {
  key: string;
  value: string;
  fieldType?: "text" | "file";
  fileName?: string;
  fileMimeType?: string;
  fileDataBase64?: string;
}

interface ProxyRequestPayload {
  method: string;
  url: string;
  headers: ProxyHeader[];
  body:
    | { kind: "none" }
    | { kind: "raw"; content: string }
    | { kind: "formData"; fields: ProxyFormDataField[] };
}

interface DevWorkspaceConfig {
  enabled: boolean;
  path: string;
  format: "json" | "yaml";
  defaultPath: string;
}

function walkWorkspaceFiles(
  root: string,
  dir: string,
  out: Array<{ relativePath: string; content: string }>,
) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === "target") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkWorkspaceFiles(root, full, out);
    } else if (entry.isFile() && /\.(json|yaml|yml)$/i.test(entry.name)) {
      out.push({
        relativePath: path.relative(root, full).replace(/\\/g, "/"),
        content: fs.readFileSync(full, "utf-8"),
      });
    }
  }
}

function collectExistingDataFiles(dir: string, out: string[]) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === "target") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectExistingDataFiles(full, out);
    } else if (entry.isFile() && /\.(json|yaml|yml)$/i.test(entry.name)) {
      out.push(full);
    }
  }
}

function pruneEmptyDirs(root: string, dir: string): boolean {
  if (!fs.existsSync(dir)) return true;
  let hasContent = false;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === "target") {
      hasContent = true;
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!pruneEmptyDirs(root, full)) {
        hasContent = true;
      }
    } else {
      hasContent = true;
    }
  }
  if (!hasContent && dir !== root) {
    fs.rmdirSync(dir);
    return true;
  }
  return false;
}

function batHttpProxyPlugin(): Plugin {
  return {
    name: "bat-http-proxy",
    configureServer(server) {
      server.middlewares.use("/__bat_proxy", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const rawBody = Buffer.concat(chunks).toString("utf-8");
          const payload = JSON.parse(rawBody) as ProxyRequestPayload;

          const headers = new Headers();
          for (const item of payload.headers ?? []) {
            const key = item.key.trim();
            if (key) {
              headers.append(key, item.value);
            }
          }

          let body: BodyInit | undefined;
          if (payload.body?.kind === "raw") {
            body = payload.body.content;
          } else if (payload.body?.kind === "formData") {
            const form = new FormData();
            for (const field of payload.body.fields) {
              const key = field.key.trim();
              if (!key) continue;
              if (field.fieldType === "file" && field.fileDataBase64) {
                const fileBytes = Buffer.from(field.fileDataBase64, "base64");
                const blob = new Blob([fileBytes], {
                  type: field.fileMimeType || "application/octet-stream",
                });
                form.append(key, blob, field.fileName || "file.bin");
              } else {
                form.append(key, field.value);
              }
            }
            headers.delete("content-type");
            body = form;
          }

          const startedAt = performance.now();
          const upstream = await fetch(payload.url, {
            method: payload.method,
            headers,
            body,
            redirect: "follow",
          });

          const buffer = Buffer.from(await upstream.arrayBuffer());
          const durationMs = Math.max(1, Math.round(performance.now() - startedAt));

          const responseHeaders: ProxyHeader[] = [];
          const setCookies =
            typeof (upstream.headers as Headers & { getSetCookie?: () => string[] })
              .getSetCookie === "function"
              ? (upstream.headers as Headers & { getSetCookie: () => string[] }).getSetCookie()
              : [];

          upstream.headers.forEach((value, key) => {
            if (key.toLowerCase() === "set-cookie" && setCookies.length > 0) {
              return;
            }
            responseHeaders.push({ key, value });
          });
          for (const sc of setCookies) {
            responseHeaders.push({ key: "set-cookie", value: sc });
          }

          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              status: upstream.status,
              statusText: upstream.statusText,
              headers: responseHeaders,
              body: buffer.toString("utf-8"),
              contentType: upstream.headers.get("content-type") ?? "",
              durationMs,
              sizeBytes: buffer.byteLength,
              url: upstream.url || payload.url,
            }),
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          res.statusCode = 502;
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              error: `Не удалось выполнить запрос (${message})`,
            }),
          );
        }
      });

      server.middlewares.use("/__bat_sse", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "Method not allowed" }));
          return;
        }

        const controller = new AbortController();
        req.on("close", () => controller.abort());

        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const rawBody = Buffer.concat(chunks).toString("utf-8");
          const payload = JSON.parse(rawBody) as ProxyRequestPayload;

          const headers = new Headers();
          for (const item of payload.headers ?? []) {
            const key = item.key.trim();
            if (key) {
              headers.append(key, item.value);
            }
          }
          if (!headers.has("accept")) {
            headers.set("accept", "text/event-stream");
          }

          let body: BodyInit | undefined;
          if (payload.body?.kind === "raw") {
            body = payload.body.content;
          }

          const upstream = await fetch(payload.url, {
            method: payload.method || "GET",
            headers,
            body,
            redirect: "follow",
            signal: controller.signal,
          });

          if (!upstream.ok || !upstream.body) {
            const text = await upstream.text().catch(() => "");
            res.statusCode = upstream.status || 502;
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                error: text || `SSE error (${upstream.status} ${upstream.statusText})`,
              }),
            );
            return;
          }

          res.statusCode = 200;
          res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.setHeader("Connection", "keep-alive");

          const reader = upstream.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              res.write(Buffer.from(value));
            }
          }
          res.end();
        } catch (err) {
          if (controller.signal.aborted) return;
          const message = err instanceof Error ? err.message : String(err);
          if (!res.headersSent) {
            res.statusCode = 502;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ error: `Ошибка SSE-прокси (${message})` }));
          } else {
            res.end();
          }
        }
      });

      const defaultWorkspaceDir = path.resolve(process.cwd(), ".bat-workspace");
      const devConfigPath = path.resolve(process.cwd(), ".bat-workspace-config.json");

      const readDevConfig = (): DevWorkspaceConfig => {
        try {
          if (fs.existsSync(devConfigPath)) {
            const parsed = JSON.parse(fs.readFileSync(devConfigPath, "utf-8")) as Partial<DevWorkspaceConfig>;
            return {
              enabled: parsed.enabled ?? false,
              path: parsed.path?.trim() || defaultWorkspaceDir,
              format: parsed.format === "yaml" ? "yaml" : "json",
              defaultPath: defaultWorkspaceDir,
            };
          }
        } catch {
          // Ignore malformed dev config.
        }
        return {
          enabled: false,
          path: defaultWorkspaceDir,
          format: "json",
          defaultPath: defaultWorkspaceDir,
        };
      };

      server.middlewares.use("/__bat_workspace", async (req, res) => {
        res.setHeader("Content-Type", "application/json");
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const raw = Buffer.concat(chunks).toString("utf-8");
          const payload = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
          const action = String(payload.action || "getConfig");

          if (action === "getConfig") {
            res.end(JSON.stringify(readDevConfig()));
            return;
          }

          if (action === "setConfig") {
            const next: DevWorkspaceConfig = {
              enabled: Boolean(payload.enabled),
              path: String(payload.path || "").trim() || defaultWorkspaceDir,
              format: payload.format === "yaml" ? "yaml" : "json",
              defaultPath: defaultWorkspaceDir,
            };
            if (next.enabled) {
              fs.mkdirSync(next.path, { recursive: true });
            }
            fs.writeFileSync(devConfigPath, JSON.stringify(next, null, 2));
            res.end(JSON.stringify(next));
            return;
          }

          if (action === "readFiles") {
            const targetPath = String(payload.path || "").trim() || defaultWorkspaceDir;
            const files: Array<{ relativePath: string; content: string }> = [];
            walkWorkspaceFiles(targetPath, targetPath, files);
            files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
            res.end(JSON.stringify({ files }));
            return;
          }

          if (action === "writeFiles") {
            const targetPath = String(payload.path || "").trim() || defaultWorkspaceDir;
            const entries = (payload.files as Array<{ relativePath: string; content: string }>) || [];
            fs.mkdirSync(targetPath, { recursive: true });
            const existing: string[] = [];
            collectExistingDataFiles(targetPath, existing);
            const targetSet = new Set<string>();
            for (const entry of entries) {
              const safeRel = path.normalize(entry.relativePath).replace(/^(\.\.(\/|\\|$))+/, "");
              const full = path.resolve(targetPath, safeRel);
              if (!full.startsWith(path.resolve(targetPath))) continue;
              fs.mkdirSync(path.dirname(full), { recursive: true });
              if (!fs.existsSync(full) || fs.readFileSync(full, "utf-8") !== entry.content) {
                fs.writeFileSync(full, entry.content, "utf-8");
              }
              targetSet.add(full);
            }
            for (const stale of existing) {
              if (!targetSet.has(stale)) {
                fs.rmSync(stale, { force: true });
              }
            }
            pruneEmptyDirs(targetPath, targetPath);
            res.end(JSON.stringify({ ok: true }));
            return;
          }

          res.statusCode = 400;
          res.end(JSON.stringify({ error: "Unknown workspace action" }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), batHttpProxyPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**", "**/.bat-workspace/**", "**/.bat-workspace-config.json"],
    },
  },
}));
