import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = path.resolve("workspace");
const execFileAsync = promisify(execFile);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));
app.use("/api/", rateLimit({ windowMs: 60000, limit: 50 }));

function safePath(rel = "") {
  const p = path.resolve(ROOT, rel);
  if (p !== ROOT && !p.startsWith(ROOT + path.sep)) {
    throw Error("Path is outside workspace.");
  }
  return p;
}

async function walk(dir = "", depth = 0) {
  if (depth > 8) return [];
  let es = [];
  try {
    es = await fs.readdir(safePath(dir), { withFileTypes: true });
  } catch {
    return [];
  }

  let out = [];
  for (const e of es) {
    if (["node_modules", ".git"].includes(e.name) || e.name.startsWith(".")) continue;
    const rel = path.posix.join(dir, e.name);
    out.push({
      name: e.name,
      path: rel,
      type: e.isDirectory() ? "directory" : "file"
    });
    if (e.isDirectory()) out.push(...await walk(rel, depth + 1));
  }
  return out;
}

app.get("/api/health", (_, r) => {
  r.json({
    ok: true,
    configured: !!process.env.AI_API_KEY,
    model: process.env.AI_MODEL || "not configured",
    terminalEnabled: process.env.ENABLE_TERMINAL === "true"
  });
});

app.get("/api/files", async (_, r) => {
  try {
    r.json(await walk());
  } catch (e) {
    r.status(400).json({ error: e.message });
  }
});

app.get("/api/file", async (q, r) => {
  try {
    const p = safePath(String(q.query.path || ""));
    const s = await fs.stat(p);
    if (!s.isFile() || s.size > 500000) {
      throw Error("File is not readable or is too large.");
    }
    r.json({ content: await fs.readFile(p, "utf8") });
  } catch (e) {
    r.status(400).json({ error: e.message });
  }
});

app.put("/api/file", async (q, r) => {
  try {
    const rel = String(q.body.path || "");
    if (!rel || typeof q.body.content !== "string" || q.body.content.length > 500000) {
      throw Error("Path and text content under 500 KB required.");
    }
    const p = safePath(rel);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, q.body.content);
    r.json({ ok: true });
  } catch (e) {
    r.status(400).json({ error: e.message });
  }
});

app.post("/api/chat", async (q, r) => {
  if (!process.env.AI_API_KEY) {
    return r.status(503).json({
      error: "Configure AI_API_KEY in server environment."
    });
  }

  const msgs = q.body.messages;
  if (!Array.isArray(msgs) || msgs.length > 30) {
    return r.status(400).json({ error: "Invalid message history." });
  }

  try {
    const base = (
      process.env.AI_BASE_URL || "https://api.openai.com/v1"
    ).replace(/\/+$/, "");

    const resp = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.AI_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: q.body.model || process.env.AI_MODEL || "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content: "You are CodePilot, a careful coding assistant. Plan, write and debug software. Provide complete file contents and explain paths. Never claim files were changed unless saved through the editor. Do not request secrets."
          },
          ...msgs.map(m => ({
            role: m.role === "assistant" ? "assistant" : "user",
            content: String(m.content || "").slice(0, 20000)
          }))
        ]
      })
    });

    const d = await resp.json();
    if (!resp.ok) {
      return r.status(resp.status).json({
        error: d.error?.message || "Provider request failed"
      });
    }

    r.json({
      content: d.choices?.[0]?.message?.content || "No response"
    });
  } catch (e) {
    r.status(502).json({
      error: "Provider connection failed: " + e.message
    });
  }
});

const ALLOWED = new Set(["pwd", "ls", "find", "cat", "head", "tail", "wc", "grep", "npm", "node"]);

app.post("/api/terminal", async (q, r) => {
  if (process.env.ENABLE_TERMINAL !== "true") {
    return r.status(403).json({
      error: "Terminal disabled. Enable only on a trusted private deployment."
    });
  }

  const cmd = String(q.body.command || "").trim();
  const parts = cmd.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  const bin = parts.shift();

  if (!ALLOWED.has(bin) || /[;&|`$<>]/.test(cmd)) {
    return r.status(400).json({
      error: "Command blocked by safety allowlist."
    });
  }

  try {
    const x = await execFileAsync(
      bin,
      parts.map(x => x.replace(/^["']|["']$/g, "")),
      { cwd: ROOT, timeout: 10000, maxBuffer: 200000 }
    );

    r.json({
      output: (x.stdout + x.stderr).slice(0, 20000) || "(no output)"
    });
  } catch (e) {
    r.json({
      output: (e.stdout || "") + (e.stderr || e.message)
    });
  }
});

app.listen(PORT, () => {
  console.log("CodePilot AI on port " + PORT);
});
