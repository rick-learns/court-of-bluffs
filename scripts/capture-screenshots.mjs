#!/usr/bin/env node
// Captures crisp 2x Retina screenshots of Court of Bluffs in headless Chromium:
//   1. docs/screenshot-replay-god.png    (Live Qwen3.5-9B GPU replay in God View)
//   2. docs/screenshot-replay-redact.png (Same turn in Seat 1 @trace.redact View)
//   3. docs/screenshot-play-live.png     (Play Live at Seat 0 vs 3 BAML Bots)
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const distDir = join(root, "web", "dist");
const docsDir = join(root, "docs");
mkdirSync(docsDir, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

const CHROME_CANDIDATES = [
  process.env.CHROMIUM_BIN,
  "chromium",
  "google-chrome",
].filter(Boolean);

function findChrome() {
  const localWrapper = join(process.env.HOME ?? "", ".local", "bin", "chromium");
  if (existsSync(localWrapper)) return localWrapper;
  for (const c of CHROME_CANDIDATES) {
    if (c.includes("/") && existsSync(c)) return c;
  }
  return "chromium";
}

const server = createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const filePath = join(distDir, rel);
  if (!existsSync(filePath)) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[extname(filePath)] ?? "application/octet-stream" });
  res.end(readFileSync(filePath));
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/`;

const chrome = spawn(
  findChrome(),
  [
    "--headless=new",
    "--remote-debugging-port=0",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--window-size=1600,960",
    "--force-device-scale-factor=2",
    "about:blank",
  ],
  { stdio: ["ignore", "pipe", "pipe"] },
);

const wsUrl = await new Promise((resolveUrl, rejectUrl) => {
  let stderr = "";
  const timer = setTimeout(() => rejectUrl(new Error("Chrome DevTools timeout:\n" + stderr)), 15000);
  chrome.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
    const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) {
      clearTimeout(timer);
      resolveUrl(m[1]);
    }
  });
});

const debugOrigin = wsUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/.*$/, "");
const targets = await (await fetch(`${debugOrigin}/json/list`)).json();
const ws = new WebSocket((targets.find((t) => t.type === "page") ?? targets[0]).webSocketDebuggerUrl);
await new Promise((r, j) => {
  ws.addEventListener("open", r, { once: true });
  ws.addEventListener("error", j, { once: true });
});

let msgId = 0;
const pending = new Map();
const errors = [];

ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data.toString());
  if (msg.id && pending.has(msg.id)) {
    const p = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
  } else if (msg.method === "Runtime.exceptionThrown") {
    errors.push(`PAGE EXCEPTION: ${JSON.stringify(msg.params.exceptionDetails)}`);
  } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
    errors.push(`CONSOLE ERROR: ${msg.params.args.map((a) => a.value ?? a.description).join(" ")}`);
  }
});

const cdp = (method, params = {}) =>
  new Promise((resolveRes, rejectRes) => {
    const id = ++msgId;
    pending.set(id, { resolve: resolveRes, reject: rejectRes });
    ws.send(JSON.stringify({ id, method, params }));
  });

const evalJs = async (expression) => {
  const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`Eval error: ${JSON.stringify(r.exceptionDetails)}`);
  return r.result?.value;
};

const waitFor = async (predicateJs, timeoutMs = 20000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evalJs(predicateJs)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for: ${predicateJs}`);
};

try {
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1600,
    height: 960,
    deviceScaleFactor: 2,
    mobile: false,
  });

  await cdp("Page.navigate", { url: baseUrl });
  await waitFor(`document.body.innerText.includes("THE COURT OF BLUFFS") || document.body.innerText.includes("Court of Bluffs")`);
  await waitFor(`document.querySelectorAll("button").length > 5`);
  await new Promise((r) => setTimeout(r, 600));

  // Jump to Turn 02 (active LLM Steal + Block turn with real Qwen3.5-9B table talk & parallel reactions)
  await evalJs(`(() => {
    const rows = Array.from(document.querySelectorAll("button")).filter(b => /^0?2\\b/.test(b.textContent?.trim() || ""));
    (rows[0] || Array.from(document.querySelectorAll("button")).find(b => /01/.test(b.textContent || "")))?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 2200));

  // Verify the replay with the engine Verify button
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll("button")).find(b => /verify_replay_json/i.test(b.textContent || ""));
    if (btn && !btn.disabled) btn.click();
  })()`);
  await new Promise((r) => setTimeout(r, 1200));

  const shot1 = await cdp("Page.captureScreenshot", { format: "png" });
  const shot1Path = join(docsDir, "screenshot-replay-god.png");
  writeFileSync(shot1Path, Buffer.from(shot1.data, "base64"));

  // Switch perspective to Seat 1 (@trace.redact view)
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent?.trim() === "Seat 1");
    btn?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 400));

  const shot2 = await cdp("Page.captureScreenshot", { format: "png" });
  const shot2Path = join(docsDir, "screenshot-replay-redact.png");
  writeFileSync(shot2Path, Buffer.from(shot2.data, "base64"));

  // Switch to Play Live mode and deal into Seat 0
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll("button")).find(b => /Play Live/i.test(b.textContent || ""));
    btn?.click();
  })()`);
  await waitFor(`Array.from(document.querySelectorAll("button")).some(b => /Deal me in/i.test(b.textContent || ""))`, 15000);
  await evalJs(`(() => {
    const btn = Array.from(document.querySelectorAll("button")).find(b => /Deal me in/i.test(b.textContent || ""));
    btn?.click();
  })()`);
  await waitFor(`document.body.innerText.includes("Core actions") || document.body.innerText.includes("Income")`, 15000);
  await new Promise((r) => setTimeout(r, 700));

  const shot3 = await cdp("Page.captureScreenshot", { format: "png" });
  const shot3Path = join(docsDir, "screenshot-play-live.png");
  writeFileSync(shot3Path, Buffer.from(shot3.data, "base64"));

  console.log(JSON.stringify({
    ok: true,
    screenshots: [shot1Path, shot2Path, shot3Path],
    errors,
  }, null, 2));

  if (errors.length > 0) process.exitCode = 1;
} finally {
  ws.close();
  chrome.kill("SIGKILL");
  server.close();
}
