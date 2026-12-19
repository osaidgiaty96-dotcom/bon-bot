// Copyright (C) 2021-2026 Sourav K (souravkl11)
//
// Part of Raganork-MD, free software under version 3 of the GNU General Public
// License with additional terms. See the LICENSE and NOTICE files.

// A small control page for the owner, served by the bot itself at /admin.
// Protected by ADMIN_PASSWORD from the host environment. Nothing secret is ever
// rendered: no database URL, no session string, no tokens.

const crypto = require("node:crypto");
const config = require("../config");
const { Module } = require("../main");
const configStore = require("../core/config/store");
const setVar = (key, value) => configStore.set(key, value, { persist: true });
const { saveMedia, MAX_MEDIA_BYTES } = require("../core/db/models/media");
const { getLogs } = require("../core/logbuffer");
const version = require("../package.json").version;

const COOKIE = "bonbot_admin";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const password = () => String(process.env.ADMIN_PASSWORD || "").trim();
const ready = () => password().length >= 8;

function sign(expires) {
  return crypto.createHmac("sha256", `bonbot-admin:${password()}`).update(String(expires)).digest("hex");
}

function issue() {
  const expires = Date.now() + WEEK_MS;
  return `${expires}.${sign(expires)}`;
}

function validToken(token) {
  const [expires, mac] = String(token || "").split(".");
  if (!expires || !mac || !ready()) return false;
  if (Number(expires) < Date.now()) return false;
  const wanted = sign(expires);
  return mac.length === wanted.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(wanted));
}

function readCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

const authed = (req) => validToken(readCookies(req)[COOKIE]);

// log lines can carry a connection string or a session id: never let them out
function redact(text) {
  return String(text || "")
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://***")
    .replace(/(SESSION(?:_ID)?\s*[=:]\s*)\S+/gi, "$1***")
    .replace(/(DATABASE_URL\s*[=:]\s*)\S+/gi, "$1***")
    .replace(/\b[A-Za-z0-9+/]{60,}={0,2}\b/g, "***");
}

function uptimeText(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts = [];
  if (days) parts.push(`${days} ي`);
  if (hours) parts.push(`${hours} س`);
  parts.push(`${minutes} د`);
  return parts.join(" ");
}

function botState(manager) {
  const list = manager?.bots ? [...manager.bots.values()] : Array.isArray(manager) ? manager : [];
  const isLive = (bot) => Boolean(bot && (bot.connected ?? (bot.isConnected && bot.sock)));
  const live = list.find(isLive) || list[0] || null;
  const number = live?.number || (live?.authState?.hasAccountId?.() ? live.authState.getAccountId() : "");
  const info = String(config.BOT_INFO || "").split(";");
  return {
    connected: isLive(live),
    number: number ? `+${String(number).replace(/[^\d]/g, "")}` : "",
    uptime: uptimeText(process.uptime()),
    memory: Math.round(process.memoryUsage().rss / 1048576),
    node: process.version,
    version,
    name: info[0] || config.BOT_NAME || "",
    owner: info[1] || "",
    image: info[2] || "default",
    handlers: config.HANDLERS || ".",
    mode: config.MODE || "public",
    channel: config.SUPPORT_GROUP || "",
  };
}

function send(res, status, body, type = "application/json; charset=utf-8", headers = {}) {
  if (res.writableEnded) return;
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", ...headers });
  res.end(body);
}

const json = (res, status, data, headers = {}) => send(res, status, JSON.stringify(data), "application/json; charset=utf-8", headers);

function page() {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>لوحة تحكم BON BOT</title>
<style>
  :root { --bg:#0f1216; --card:#171c22; --line:#242c36; --text:#e8edf3; --muted:#93a1b1; --accent:#22c55e; --bad:#ef4444; }
  * { box-sizing:border-box; }
  body { margin:0; padding:14px; background:var(--bg); color:var(--text); font:15px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif; }
  h1 { font-size:19px; margin:0 0 12px; }
  h2 { font-size:15px; margin:0 0 10px; color:var(--muted); font-weight:600; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:14px; margin-bottom:12px; }
  .row { display:flex; justify-content:space-between; gap:10px; padding:6px 0; border-bottom:1px solid var(--line); }
  .row:last-child { border-bottom:0; }
  .k { color:var(--muted); }
  .ok { color:var(--accent); font-weight:700; }
  .bad { color:var(--bad); font-weight:700; }
  label { display:block; margin:10px 0 4px; color:var(--muted); font-size:13px; }
  input, select { width:100%; padding:11px 12px; border-radius:10px; border:1px solid var(--line); background:#0d1116; color:var(--text); font-size:15px; }
  button { margin-top:12px; width:100%; padding:12px; border:0; border-radius:10px; background:var(--accent); color:#06210f; font-weight:700; font-size:15px; }
  button.ghost { background:#212a34; color:var(--text); }
  pre { margin:0; white-space:pre-wrap; word-break:break-word; font-size:11.5px; line-height:1.5; max-height:320px; overflow:auto; direction:ltr; text-align:left; }
  .msg { margin-top:10px; font-size:13px; }
  .hint { color:var(--muted); font-size:12.5px; margin-top:8px; }
</style>
</head>
<body>
<div id="app"></div>
<script>
const el = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c]));
async function api(path, opts) {
  const res = await fetch("/admin" + path, { credentials: "same-origin", ...opts });
  if (res.status === 401) { renderLogin(); throw new Error("401"); }
  return res.json();
}
function renderLogin(message = "") {
  el("app").innerHTML = \`
    <h1>🔐 لوحة تحكم BON BOT</h1>
    <div class="card">
      <label>كلمة السر</label>
      <input id="pw" type="password" autocomplete="current-password" placeholder="ADMIN_PASSWORD">
      <button id="go">دخول</button>
      <div class="msg">\${esc(message)}</div>
      <div class="hint">كلمة السر تُضبط في متغيرات السيرفر باسم ADMIN_PASSWORD.</div>
    </div>\`;
  el("go").onclick = async () => {
    const res = await fetch("/admin/login", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ password: el("pw").value }) });
    if (res.ok) renderDash(); else renderLogin("كلمة سر خاطئة.");
  };
  el("pw").addEventListener("keydown", (e) => { if (e.key === "Enter") el("go").click(); });
}
async function renderDash() {
  let s;
  try { s = await api("/state"); } catch { return; }
  el("app").innerHTML = \`
    <h1>🤖 لوحة تحكم BON BOT</h1>
    <div class="card">
      <h2>الحالة</h2>
      <div class="row"><span class="k">الاتصال</span><span class="\${s.connected ? "ok" : "bad"}">\${s.connected ? "متصل ✅" : "غير متصل ❌"}</span></div>
      <div class="row"><span class="k">الرقم</span><span>\${esc(s.number || "—")}</span></div>
      <div class="row"><span class="k">مدة التشغيل</span><span>\${esc(s.uptime)}</span></div>
      <div class="row"><span class="k">الذاكرة</span><span>\${s.memory} MB</span></div>
      <div class="row"><span class="k">الإصدار</span><span>\${esc(s.version)} · Node \${esc(s.node)}</span></div>
    </div>
    <div class="card">
      <h2>الإعدادات</h2>
      <label>اسم البوت</label><input id="name" value="\${esc(s.name)}">
      <label>اسم المالك</label><input id="owner" value="\${esc(s.owner)}">
      <label>بادئة الأوامر</label><input id="handlers" value="\${esc(s.handlers)}" placeholder=".">
      <label>الوضع</label>
      <select id="mode">
        <option value="public" \${s.mode === "public" ? "selected" : ""}>عام — الجميع</option>
        <option value="private" \${s.mode === "private" ? "selected" : ""}>خاص — المالك فقط</option>
      </select>
      <label>رابط القناة</label><input id="channel" value="\${esc(s.channel)}" placeholder="https://whatsapp.com/channel/...">
      <button id="save">حفظ</button>
      <div class="msg" id="savemsg"></div>
      <div class="hint">تغيير البادئة يحتاج إعادة تشغيل البوت ليأخذ مفعوله.</div>
    </div>
    <div class="card">
      <h2>صورة القائمة</h2>
      <input id="img" type="file" accept="image/png,image/jpeg,image/webp">
      <button id="up">رفع الصورة</button>
      <div class="msg" id="imgmsg"></div>
      <div class="hint">أقصى حجم __MAXMB__ ميغابايت. تُستعمل في .menu.</div>
    </div>
    <div class="card">
      <h2>الربط</h2>
      <div id="pair">…</div>
      <button class="ghost" id="pairbtn">تحديث رمز الربط</button>
      <div class="hint">إذا انقطع الربط وأعاد السيرفر تشغيل البوت، سيظهر هنا رمز الاقتران أو رمز QR مباشرة: تربط من هاتفك بدون لوحة الاستضافة.</div>
    </div>
    <div class="card">
      <h2>السجل</h2>
      <pre id="log">…</pre>
      <button class="ghost" id="refresh">تحديث</button>
    </div>
    <div class="card">
      <button class="ghost" id="out">خروج</button>
    </div>\`;
  el("save").onclick = async () => {
    el("savemsg").textContent = "…";
    try {
      await api("/settings", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({
        name: el("name").value, owner: el("owner").value, handlers: el("handlers").value,
        mode: el("mode").value, channel: el("channel").value,
      })});
      el("savemsg").textContent = "تم الحفظ ✅";
    } catch { el("savemsg").textContent = "فشل الحفظ."; }
  };
  el("up").onclick = async () => {
    const file = el("img").files[0];
    if (!file) { el("imgmsg").textContent = "اختر صورة أولًا."; return; }
    el("imgmsg").textContent = "…";
    try {
      const res = await fetch("/admin/image", { method:"POST", credentials:"same-origin", headers:{ "Content-Type": file.type || "image/jpeg" }, body: file });
      const data = await res.json();
      el("imgmsg").textContent = data.ok ? "تم رفع الصورة ✅" : (data.error || "فشل الرفع.");
    } catch { el("imgmsg").textContent = "فشل الرفع."; }
  };
  const loadLogs = async () => {
    try { const data = await api("/logs?lines=200"); el("log").textContent = data.text || "(فارغ)"; } catch {}
  };
  const loadPair = async () => {
    try {
      const p = await api("/pair");
      const box = el("pair");
      if (s.connected) {
        box.innerHTML = '<div class="row"><span class="k">الحالة</span><span class="ok">البوت مرتبط ✅ — لا حاجة لرمز</span></div>';
        return;
      }
      if (!p.code && !p.qr) {
        box.innerHTML = '<div class="row"><span class="k">الحالة</span><span class="bad">غير مرتبط</span></div><div class="hint">لا يوجد رمز بعد. أعد تشغيل البوت من لوحة الاستضافة مرة واحدة، وسيظهر الرمز هنا خلال ثوانٍ.</div>';
        return;
      }
      let html = '<div class="row"><span class="k">الرقم</span><span>' + esc(p.number || "—") + "</span></div>";
      if (p.code) html += '<div class="row"><span class="k">رمز الاقتران</span><span style="font:700 20px monospace; letter-spacing:2px">' + esc(p.code) + "</span></div>";
      if (p.qr) html += '<div style="margin-top:10px;text-align:center"><img alt="QR" style="width:220px;height:220px;background:#fff;border-radius:12px" src="/admin/qr?text=' + encodeURIComponent(p.qr) + '"></div>';
      html += '<div class="hint">واتساب ← الإعدادات ← الأجهزة المرتبطة ← ربط جهاز ← الربط برقم الهاتف.</div>';
      box.innerHTML = html;
    } catch {}
  };
  el("pairbtn").onclick = loadPair;
  loadPair();
  el("refresh").onclick = loadLogs;
  el("out").onclick = async () => { await fetch("/admin/logout", { method:"POST", credentials:"same-origin" }); renderLogin(); };
  loadLogs();
}
renderDash();
</script>
</body>
</html>`.replace("__MAXMB__", String(MAXMB));
}

const MAXMB = Math.round((MAX_MEDIA_BYTES || 8 * 1024 * 1024) / 1048576);

// Served straight from the bot's own web server (see core/app.js): the page must
// work even if the route registry changes underneath it.
async function readBody(req, limitBytes) {
  if (req.method !== "POST") return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limitBytes) throw new Error("too large");
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks);
  const type = String(req.headers["content-type"] || "");
  if (/json/i.test(type)) {
    try {
      return { raw, body: raw.length ? JSON.parse(raw.toString("utf8")) : {} };
    } catch {
      return { raw, body: {} };
    }
  }
  return { raw, body: raw };
}

// The bot prints its pairing code and QR payload to the console while a link is
// being set up. Reading them back is how the page can hand them to him without
// the panel.
function pairingFromLog() {
  const { text } = getLogs("out", 400);
  const clean = String(text || "");
  const codes = [...clean.matchAll(/Pairing code for \+?(\d+):\s*\n+\s*([A-Z0-9][A-Z0-9-]{5,12})/g)];
  const last = codes[codes.length - 1];
  const qr = [...clean.matchAll(/(2@[A-Za-z0-9+/=,_-]{40,})/g)];
  const lastQr = qr[qr.length - 1];
  return {
    number: last ? `+${last[1]}` : "",
    code: last ? last[2] : "",
    qr: lastQr ? lastQr[1] : "",
  };
}

async function serve(req, res) {
  const url = new URL(`http://localhost${req.url || "/admin"}`);
  const path = url.pathname.replace(/\/+$/, "") || "/admin";
  const query = Object.fromEntries(url.searchParams);
  let payload = null;
  try {
    payload = await readBody(req, 12 * 1024 * 1024);
  } catch {
    return json(res, 413, { ok: false, error: "الملف كبير" });
  }

  if (!ready()) {
    return send(res, 503, "Set ADMIN_PASSWORD (at least 8 characters) in the server environment to use this page.", "text/plain; charset=utf-8");
  }

  if (path === "/admin" && req.method === "GET") {
    return send(res, 200, page(), "text/html; charset=utf-8");
  }

  if (path === "/admin/login" && req.method === "POST") {
    const given = String(payload?.body?.password || "");
    const wanted = password();
    const same = given.length === wanted.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(wanted));
    if (!same) return json(res, 401, { ok: false, error: "كلمة سر خاطئة" });
    return json(res, 200, { ok: true }, {
      "Set-Cookie": `${COOKIE}=${issue()}; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(WEEK_MS / 1000)}`,
    });
  }

  if (path === "/admin/logout" && req.method === "POST") {
    return json(res, 200, { ok: true }, {
      "Set-Cookie": `${COOKIE}=; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=0`,
    });
  }

  if (!authed(req)) return json(res, 401, { ok: false, error: "سجّل الدخول أولًا" });

  if (path === "/admin/state" && req.method === "GET") {
    return json(res, 200, botState(global.__bonBotManager));
  }

  if (path === "/admin/logs" && req.method === "GET") {
    const lines = Math.min(Math.max(Number(query.lines) || 200, 20), 500);
    const out = getLogs("out", lines);
    const err = getLogs("err", lines);
    return json(res, 200, { text: redact(`${out.text}\n${err.text}`.trim()) });
  }

  if (path === "/admin/settings" && req.method === "POST") {
    const body = payload?.body || {};
    try {
      const info = String(config.BOT_INFO || "").split(";");
      const name = String(body.name ?? info[0] ?? "").trim();
      const owner = String(body.owner ?? info[1] ?? "").trim();
      const image = info[2] || "default";
      if (name || owner) await setVar("BOT_INFO", `${name || info[0] || "BON BOT"};${owner};${image}`);
      const handlers = String(body.handlers ?? "").trim();
      if (handlers && handlers !== String(config.HANDLERS || "")) await setVar("HANDLERS", handlers);
      const mode = String(body.mode ?? "").trim().toLowerCase();
      if (mode === "public" || mode === "private") await setVar("MODE", mode);
      const channel = String(body.channel ?? "").trim();
      if (channel && channel !== String(config.SUPPORT_GROUP || "")) await setVar("SUPPORT_GROUP", channel);
      return json(res, 200, { ok: true });
    } catch (error) {
      console.error("[admin] settings failed:", error.message);
      return json(res, 500, { ok: false, error: "فشل الحفظ" });
    }
  }

  if (path === "/admin/image" && req.method === "POST") {
    const raw = Buffer.isBuffer(payload?.raw) ? payload.raw : Buffer.alloc(0);
    const head = raw.subarray(0, 4).toString("hex");
    const isImage = ["ffd8ff", "89504e47", "52494646"].some((sig) => head.startsWith(sig));
    if (!raw.length || !isImage) return json(res, 400, { ok: false, error: "ليست صورة" });
    if (raw.length > MAX_MEDIA_BYTES) return json(res, 413, { ok: false, error: "الصورة كبيرة" });
    try {
      const ref = await saveMedia("bot-image", raw, String(req.headers["content-type"] || "image/jpeg").split(";")[0]);
      const info = String(config.BOT_INFO || "").split(";");
      info[2] = ref;
      await setVar("BOT_INFO", info.join(";"));
      return json(res, 200, { ok: true });
    } catch (error) {
      console.error("[admin] image failed:", error.message);
      return json(res, 500, { ok: false, error: "فشل حفظ الصورة" });
    }
  }

  if (path === "/admin/pair" && req.method === "GET") {
    return json(res, 200, pairingFromLog());
  }

  if (path === "/admin/qr" && req.method === "GET") {
    const text = String(query.text || "").slice(0, 2000);
    if (!text) return send(res, 400, "no text", "text/plain; charset=utf-8");
    try {
      const png = await require("../core/session/hatchery").qrPng(text);
      return send(res, 200, png, "image/png");
    } catch (error) {
      console.error("[admin] qr failed:", error.message);
      return send(res, 500, "qr failed", "text/plain; charset=utf-8");
    }
  }

  return json(res, 404, { ok: false, error: "not found" });
}

module.exports = { serve };

console.log("[admin] control page ready at /admin");
