// Finança Jeito Simples — servidor local com Open Finance (Pluggy)
// Requer Node.js 18 ou mais novo. Não usa nenhuma biblioteca externa.
// Como usar: copie .env.example para .env, preencha suas chaves da Pluggy e rode:  node server.js

const http = require("http");
const fs = require("fs");
const path = require("path");

// ---------- Configuração (.env) ----------
function loadEnv() {
  const file = path.join(__dirname, ".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv();
const PORT = Number(process.env.PORT || 3000);
const clean = v => String(v || "").trim().replace(/^["']|["']$/g, "").trim(); // tira espaços e aspas coladas sem querer
const CLIENT_ID = clean(process.env.PLUGGY_CLIENT_ID);
const CLIENT_SECRET = clean(process.env.PLUGGY_CLIENT_SECRET);
const INCLUDE_SANDBOX = /^(1|true|sim|yes)$/i.test(process.env.PLUGGY_SANDBOX || "true");
const API = "https://api.pluggy.ai";
const configured = Boolean(CLIENT_ID && CLIENT_SECRET);
// No Render o servidor precisa aceitar conexões de fora; no computador, só dele mesmo
const HOST = process.env.RENDER ? "0.0.0.0" : (process.env.HOST || "127.0.0.1");
// Código que o app do celular usa para falar com este servidor na internet (defina APP_TOKEN no Render)
const APP_TOKEN = clean(process.env.APP_TOKEN);
// Endereços de onde o app pode chamar este servidor
const ALLOWED_ORIGINS = ["https://localhost", "capacitor://localhost", "http://localhost", "https://juanmarcelg.github.io", ...(process.env.EXTRA_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean)];

// ---------- Pluggy API ----------
let apiKey = null, apiKeyAt = 0;
async function getApiKey() {
  if (apiKey && Date.now() - apiKeyAt < 100 * 60 * 1000) return apiKey; // a chave vale 2 horas; renova antes
  const r = await fetch(API + "/auth", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.apiKey) throw httpError(502, "Falha ao entrar na Pluggy. Confira as chaves PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no servidor (Render ou arquivo .env)." + (j.codeDescription ? " (" + j.codeDescription + ")" : ""));
  apiKey = j.apiKey; apiKeyAt = Date.now();
  return apiKey;
}
async function pluggy(method, url, body) {
  const key = await getApiKey();
  const r = await fetch(API + url, {
    method,
    headers: { "content-type": "application/json", "X-API-KEY": key },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { apiKey = null; }
  if (!r.ok) throw httpError(r.status >= 500 ? 502 : r.status, j.message || ("Erro da Pluggy em " + url + " (" + r.status + ")"));
  return j;
}
function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

async function listTransactions(accountId, dateFrom) {
  // API nova (paginação por cursor). Se não estiver disponível, usa a antiga (válida até 31/12/2026).
  try {
    const out = [];
    let next = null, guard = 0;
    do {
      const q = new URLSearchParams({ accountId, dateFrom });
      if (next) q.set("after", next);
      const j = await pluggy("GET", "/v2/transactions?" + q);
      out.push(...(j.results || []));
      next = j.next || null;
    } while (next && ++guard < 20);
    return out;
  } catch (e) {
    const out = [];
    let page = 1, total = 1;
    do {
      const q = new URLSearchParams({ accountId, from: dateFrom, pageSize: "500", page: String(page) });
      const j = await pluggy("GET", "/transactions?" + q);
      out.push(...(j.results || []));
      total = j.totalPages || 1;
    } while (++page <= total && page <= 20);
    return out;
  }
}

// Converte o que a Pluggy devolve para o formato do app
async function syncItem(itemId) {
  const item = await pluggy("GET", "/items/" + encodeURIComponent(itemId));
  const acc = await pluggy("GET", "/accounts?itemId=" + encodeURIComponent(itemId));
  const bankName = (item.connector && item.connector.name) || "Banco";
  const from = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const accounts = [], cards = [], tx = [];
  for (const a of acc.results || []) {
    const label = a.marketingName || a.name || bankName;
    if (a.type === "CREDIT") {
      const cd = a.creditData || {};
      const due = cd.balanceDueDate ? String(cd.balanceDueDate).slice(0, 10) : null;
      cards.push({
        extId: a.id, name: `${bankName} ${a.number ? "final " + a.number : "cartão"}`.trim(),
        limite: Number(cd.creditLimit) || 0, fatura: Math.max(0, Number(a.balance) || 0),
        day: due ? Number(due.slice(8, 10)) : 10, disponivel: cd.availableCreditLimit ?? null,
      });
    } else {
      accounts.push({
        extId: a.id, name: `${bankName}${a.subtype === "SAVINGS_ACCOUNT" ? " Poupança" : ""}`,
        kind: a.subtype === "SAVINGS_ACCOUNT" ? "Poupança" : "Conta corrente", balance: Number(a.balance) || 0, label,
      });
    }
    const list = await listTransactions(a.id, from);
    for (const t of list) {
      const amt = Math.abs(Number(t.amount) || 0);
      if (!amt) continue;
      let v;
      if (a.type === "CREDIT") {
        if (Number(t.amount) < 0) continue; // pagamento de fatura: não é gasto
        v = -amt;
      } else {
        v = t.type === "DEBIT" ? -amt : amt;
      }
      tx.push({ extId: t.id, accExtId: a.id, date: String(t.date).slice(0, 10), desc: (t.description || "Movimentação").slice(0, 80), v, pluggyCategory: t.category || "" });
    }
  }
  return { itemId, bank: bankName, status: item.status || item.executionStatus || "", accounts, cards, tx };
}

// ---------- Contas de usuário (e-mail/senha ou Google) ----------
const crypto = require("crypto");
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const DATA_DIR = path.join(__dirname, "dados");
const STATE_DIR = path.join(DATA_DIR, "usuarios");
fs.mkdirSync(STATE_DIR, { recursive: true });
const USERS_FILE = path.join(DATA_DIR, "contas.json");
const SESS_FILE = path.join(DATA_DIR, "sessoes.json");
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const writeJson = (f, v) => { const tmp = f + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(v)); fs.renameSync(tmp, f); };
let users = readJson(USERS_FILE, []);
let sessions = readJson(SESS_FILE, {});
const SESSION_DAYS = 30;
function saveUsers() { writeJson(USERS_FILE, users); }
function saveSessions() { writeJson(SESS_FILE, sessions); }
function hashPass(pw, salt = crypto.randomBytes(16).toString("hex")) { return { salt, hash: crypto.scryptSync(pw, salt, 64).toString("hex") }; }
function checkPass(pw, u) { if (!u.hash) return false; const h = crypto.scryptSync(pw, u.salt, 64); return crypto.timingSafeEqual(h, Buffer.from(u.hash, "hex")); }
function publicUser(u) { return { id: u.id, name: u.name, email: u.email, google: !!u.googleSub }; }
function cookies(req) { return Object.fromEntries((req.headers.cookie || "").split(";").map(c => c.trim().split("=")).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))])); }
function currentUser(req) {
  const sid = cookies(req).sid; const s = sid && sessions[sid];
  if (!s || s.exp < Date.now()) return null;
  return users.find(u => u.id === s.uid) || null;
}
function startSession(res, u) {
  const sid = crypto.randomBytes(32).toString("hex");
  sessions[sid] = { uid: u.id, exp: Date.now() + SESSION_DAYS * 86400000 };
  for (const k of Object.keys(sessions)) if (sessions[k].exp < Date.now()) delete sessions[k];
  saveSessions();
  res.setHeader("set-cookie", "sid=" + sid + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=" + SESSION_DAYS * 86400);
}
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const stateFile = uid => path.join(STATE_DIR, uid.replace(/[^a-z0-9-]/gi, "") + ".json");

// Limite simples de tentativas de login por IP
const attempts = {};
function tooMany(ip) { const a = attempts[ip] = (attempts[ip] || []).filter(t => Date.now() - t < 15 * 60000); return a.length >= 10; }
function failed(ip) { (attempts[ip] = attempts[ip] || []).push(Date.now()); }

// Quem chama com o código certo (app do celular) usa o Open Finance como "dono" do servidor
function tokenUser(req) {
  const t = String(req.headers["x-app-token"] || ""); if (!APP_TOKEN || !t) return null;
  const a = Buffer.from(t), b = Buffer.from(APP_TOKEN); if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { id: "dono-do-app" };
}

// ---------- Servidor ----------
function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}
function readBody(req, max = 1e5) {
  return new Promise((ok, fail) => {
    let s = ""; req.on("data", c => { s += c; if (s.length > max) { fail(httpError(413, "Dados grandes demais")); req.destroy(); } });
    req.on("end", () => { try { ok(s ? JSON.parse(s) : {}); } catch { fail(httpError(400, "JSON inválido")); } });
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGINS.includes(origin) && url.pathname.startsWith("/api/")) {
      res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "content-type, x-app-token"); res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    }
    const ip = req.socket.remoteAddress || "";
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      return send(res, 200, fs.readFileSync(path.join(__dirname, "financa-jeito-simples.html"), "utf8"), "text/html; charset=utf-8");
    }
    // Arquivos para instalar como app (PWA)
    if (req.method === "GET" && url.pathname === "/manifest.webmanifest") {
      return send(res, 200, JSON.stringify({
        name: "Finança Jeito Simples", short_name: "Finança", lang: "pt-BR", start_url: "/", scope: "/", display: "standalone",
        background_color: "#0B0A14", theme_color: "#0B0A14", description: "Suas finanças do jeito simples",
        icons: [{ src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" }, { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }],
      }), "application/manifest+json; charset=utf-8");
    }
    if (req.method === "GET" && url.pathname === "/sw.js") {
      return send(res, 200, `const C="fjs-v1";
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["/","/icones/icone-192.png","/icones/icone-512.png"])));self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin||u.pathname.startsWith("/api/"))return;
e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match(e.request)));});`, "text/javascript; charset=utf-8");
    }
    const icon = /^\/icones\/(icone-192\.png|icone-512\.png|icone\.ico)$/.exec(url.pathname);
    if (req.method === "GET" && icon) {
      const f = path.join(__dirname, "icones", icon[1]);
      if (!fs.existsSync(f)) return send(res, 404, { error: "Ícone não encontrado" });
      res.writeHead(200, { "content-type": icon[1].endsWith(".ico") ? "image/x-icon" : "image/png", "cache-control": "max-age=86400" });
      return res.end(fs.readFileSync(f));
    }
    // Contas
    if (url.pathname === "/api/me") { const u = currentUser(req); return send(res, 200, { auth: true, user: u ? publicUser(u) : null, googleClientId: GOOGLE_CLIENT_ID || null }); }
    if (req.method === "POST" && url.pathname === "/api/signup") {
      const b = await readBody(req); const email = String(b.email || "").trim().toLowerCase(); const name = String(b.name || "").trim().slice(0, 40); const pw = String(b.password || "");
      if (!validEmail(email)) return send(res, 400, { error: "Digite um e-mail válido." });
      if (pw.length < 8) return send(res, 400, { error: "A senha precisa ter pelo menos 8 caracteres." });
      if (users.some(u => u.email === email)) return send(res, 409, { error: "Já existe uma conta com esse e-mail. Toque em Já tenho conta." });
      const u = { id: crypto.randomUUID(), email, name, ...hashPass(pw), createdAt: new Date().toISOString() };
      users.push(u); saveUsers(); startSession(res, u);
      return send(res, 200, { user: publicUser(u) });
    }
    if (req.method === "POST" && url.pathname === "/api/login") {
      if (tooMany(ip)) return send(res, 429, { error: "Muitas tentativas. Espere 15 minutos e tente de novo." });
      const b = await readBody(req); const email = String(b.email || "").trim().toLowerCase();
      const u = users.find(x => x.email === email);
      if (!u || !checkPass(String(b.password || ""), u)) { failed(ip); return send(res, 401, { error: u && !u.hash ? "Essa conta usa o login com Google." : "E-mail ou senha incorretos." }); }
      startSession(res, u); return send(res, 200, { user: publicUser(u) });
    }
    if (req.method === "POST" && url.pathname === "/api/google") {
      if (!GOOGLE_CLIENT_ID) return send(res, 503, { error: "Login com Google não configurado." });
      const b = await readBody(req);
      const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(String(b.credential || "")));
      const t = await r.json().catch(() => ({}));
      const okIss = t.iss === "accounts.google.com" || t.iss === "https://accounts.google.com";
      if (!r.ok || t.aud !== GOOGLE_CLIENT_ID || !okIss || String(t.email_verified) !== "true" || Number(t.exp) * 1000 < Date.now()) return send(res, 401, { error: "Não foi possível confirmar sua conta Google." });
      const email = String(t.email).toLowerCase();
      let u = users.find(x => x.googleSub === t.sub) || users.find(x => x.email === email);
      if (!u) { u = { id: crypto.randomUUID(), email, name: String(t.given_name || t.name || "").slice(0, 40), createdAt: new Date().toISOString() }; users.push(u); }
      u.googleSub = t.sub; saveUsers(); startSession(res, u);
      return send(res, 200, { user: publicUser(u) });
    }
    if (req.method === "POST" && url.pathname === "/api/logout") {
      const sid = cookies(req).sid; if (sid) { delete sessions[sid]; saveSessions(); }
      res.setHeader("set-cookie", "sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"); return send(res, 200, { ok: true });
    }
    // Dados de cada pessoa
    if (url.pathname === "/api/state") {
      const u = currentUser(req); if (!u) return send(res, 401, { error: "Entre na sua conta." });
      if (req.method === "GET") return send(res, 200, { state: readJson(stateFile(u.id), null) });
      if (req.method === "PUT") { const b = await readBody(req, 3e6); if (!b || typeof b.state !== "object" || !b.state) return send(res, 400, { error: "Dados inválidos" }); writeJson(stateFile(u.id), b.state); return send(res, 200, { ok: true }); }
    }
    // Open Finance
    if (url.pathname === "/api/status") return send(res, 200, { openFinance: configured, sandbox: INCLUDE_SANDBOX, temClientId: !!CLIENT_ID, temClientSecret: !!CLIENT_SECRET, temCodigo: !!APP_TOKEN, versao: (process.env.RENDER_GIT_COMMIT || "local").slice(0, 7) });
    if (url.pathname.startsWith("/api/")) {
      const u = currentUser(req) || tokenUser(req); if (!u) return send(res, 401, { error: APP_TOKEN ? "Código de acesso errado. Confira o código no app." : "Entre na sua conta." });
      if (!configured) return send(res, 503, { error: "Open Finance não configurado. Preencha o arquivo .env com suas chaves da Pluggy." });
      const ownItem = async id => { const item = await pluggy("GET", "/items/" + encodeURIComponent(id)); if (item.clientUserId && item.clientUserId !== u.id) throw httpError(403, "Essa conexão é de outra pessoa."); };
      if (req.method === "POST" && url.pathname === "/api/connect-token") {
        const body = await readBody(req);
        const payload = { options: { clientUserId: u.id, avoidDuplicates: true } };
        if (body.itemId) { await ownItem(String(body.itemId)); payload.itemId = String(body.itemId); }
        const j = await pluggy("POST", "/connect_token", payload);
        return send(res, 200, { accessToken: j.accessToken || j.connectToken || j.token, sandbox: INCLUDE_SANDBOX });
      }
      if (req.method === "POST" && url.pathname === "/api/sync") {
        const body = await readBody(req);
        if (!body.itemId) return send(res, 400, { error: "Faltou itemId" });
        await ownItem(String(body.itemId));
        return send(res, 200, await syncItem(String(body.itemId)));
      }
      if (req.method === "POST" && url.pathname === "/api/disconnect") {
        const body = await readBody(req);
        if (!body.itemId) return send(res, 400, { error: "Faltou itemId" });
        await ownItem(String(body.itemId));
        await pluggy("DELETE", "/items/" + encodeURIComponent(String(body.itemId)));
        return send(res, 200, { ok: true });
      }
    }
    send(res, 404, { error: "Não encontrado" });
  } catch (e) {
    console.error(e.message);
    send(res, e.status || 500, { error: e.message || "Erro inesperado" });
  }
});
module.exports = { syncItem };
server.on("error", e => {
  if (e.code === "EADDRINUSE") { console.log(`O app já está aberto em http://localhost:${PORT}`); process.exit(0); }
  throw e;
});
if (require.main === module) server.listen(PORT, HOST, () => {
  console.log(`\nFinança Jeito Simples rodando em http://localhost:${PORT}`);
  console.log(GOOGLE_CLIENT_ID ? "Login com Google: ligado" : "Login com Google: desligado (opcional, veja o LEIA-ME)");
  console.log(configured ? `Open Finance: ligado (${INCLUDE_SANDBOX ? "com banco de teste" : "só bancos reais"})` : "Open Finance: desligado (preencha o .env)");
});
