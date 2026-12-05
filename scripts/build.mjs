// Monta a pasta dist/ só com o que é público (nada de cnpj/, planilhas, protótipo ou documentos internos).
//   node scripts/build.mjs           → site completo
//   node scripts/build.mjs --dev     → site completo + dev1/dev3 (só local)
//   node scripts/build.mjs --testes  → site completo para o endereço de testes (noindex em tudo)
//   node scripts/build.mjs --breve   → página "Em breve" + painel /admin (login + 2FA), tudo noindex
// No fim, varre o dist/ e FALHA se achar qualquer segredo (service_role, CLOUDFLARE, sb_secret ou valores do .env).
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BREVE = process.argv.includes("--breve"); // site suspenso: "Em breve" + só o painel admin
const PUBLICOS = ["index.html", "admin.html", "assinatura.html", "perfil.html", "privacidade.html", "normas.html", "links.html", "config.js", "icon.svg", "admin.webmanifest",
  "manifest.webmanifest", "mapa-brasil.svg", "sw.js", "robots.txt", "sitemap.xml", "_headers", "_redirects"];
const DO_ADMIN = ["admin.html", "admin.webmanifest", "config.js", "icon.svg", "mapa-brasil.svg"]; // o que o painel usa
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
cpSync("assets", "dist/assets", { recursive: true }); // identidade visual (logos, favicon, ícones, og-image)

// Página do convite (/convite/<token>): vai nos dois modos, porque os links são enviados com o site em "Em breve".
// O texto dos termos tem uma fonte só (o diálogo #dTermos do index.html) e é copiado para cá no build.
function convite() {
  const termos = readFileSync("index.html", "utf8").match(/<dialog id="dTermos">[\s\S]*?<div class="txt">([\s\S]*?)<\/div><\/dialog>/);
  const pagina = readFileSync("convite.html", "utf8");
  if (!termos || !pagina.includes("<!--TERMOS-->")) { console.error("BUILD CANCELADO: não achei o texto dos termos (index.html #dTermos) ou a marca <!--TERMOS--> no convite.html"); process.exit(1); }
  writeFileSync("dist/convite.html", pagina.replace("<!--TERMOS-->", () => termos[1].trim()));
}
convite();

if (BREVE) {
  writeFileSync("dist/index.html", `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>MapTec</title><style>html,body{height:100%;margin:0}body{display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#0b1030,#3b1d6e);color:#fff;font-family:system-ui,sans-serif;text-align:center}h1{font-size:2.4rem;margin:0 0 .3rem}p{margin:.2rem 0;opacity:.85}b{color:#f5c542}</style></head><body><main><h1>Map<b>Tec</b></h1><p>Network da energia</p><p>Em breve.</p></main></body></html>`);
  for (const f of DO_ADMIN) cpSync(f, `dist/${f}`);
  writeFileSync("dist/robots.txt", "User-agent: *\nDisallow: /\n");  // desliga o service worker antigo de quem já visitou o site completo
  writeFileSync("dist/sw.js", "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.map(x=>caches.delete(x)))).then(()=>self.registration.unregister())));");
  // mesmos cabeçalhos de segurança do site (CSP libera Supabase e os CDNs do painel) + noindex em tudo
  const base = readFileSync("_headers", "utf8").replace("/*\n", "/*\n  X-Robots-Tag: noindex, nofollow\n");
  writeFileSync("dist/_headers", base.includes("/admin*") ? base : base + "\n/admin*\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n");
  cpSync("_redirects", "dist/_redirects");
  writeFileSync("dist/empresas.json", "[]");
  writeFileSync("dist/sitemap.xml", "");
  console.log("dist/ pronto (modo EM BREVE: página de espera + painel /admin)");
} else {
  for (const f of PUBLICOS) cpSync(f, `dist/${f}`);
  if (process.argv.includes("--dev")) { cpSync("dev1.html", "dist/dev1.html"); cpSync("dev3.html", "dist/dev3.html"); } // só para ver os designs dev1 e dev3 localmente
  if (process.argv.includes("--testes")) { // site completo num endereço de testes: fora dos buscadores
    writeFileSync("dist/_headers", readFileSync("_headers", "utf8").replace("/*\n", "/*\n  X-Robots-Tag: noindex, nofollow\n"));
    writeFileSync("dist/robots.txt", "User-agent: *\nDisallow: /\n");
    writeFileSync("dist/sitemap.xml", "");
  }
  console.log(`dist/ pronto: ${PUBLICOS.length} arquivos`);
}

// ---- trava contra segredos no dist/ ----
const proibidos = ["service_role", "CLOUDFLARE", "sb_secret"];
if (existsSync(".env")) for (const l of readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = l.match(/^\s*[A-Z0-9_]+\s*=\s*"?([^"#\s]+)"?/);
  if (m && m[1].length >= 16 && !/^https?:\/\//.test(m[1])) proibidos.push(m[1]); // valores das chaves (a URL pública não é segredo)
}
const arquivos = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? arquivos(p) : [p]; });
const achados = [];
for (const a of arquivos("dist")) { const t = readFileSync(a, "utf8"); proibidos.forEach((s, i) => { if (t.includes(s)) achados.push(`${a}: ${i < 3 ? s : "valor do .env"}`); }); }
if (achados.length) { rmSync("dist", { recursive: true, force: true }); console.error("BUILD CANCELADO: segredo encontrado no dist/\n  " + achados.join("\n  ")); process.exit(1); }
// a base de empresas nunca vai ao site: a busca usa só as funções do banco (empresas.json fora do deploy)
const vazamento = arquivos("dist").filter(a => /empresas\.json$/.test(a) && statSync(a).size > 4);
if (vazamento.length) { rmSync("dist", { recursive: true, force: true }); console.error("BUILD CANCELADO: empresas.json com dados no dist/ (a base nao vai ao site): " + vazamento.join(", ")); process.exit(1); }
console.log("Conferido: nenhum segredo e nenhuma base de empresas no dist/.");
