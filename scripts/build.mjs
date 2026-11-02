// Monta a pasta dist/ só com o que é público (nada de cnpj/, planilhas, protótipo ou documentos internos).
import { cpSync, mkdirSync, rmSync } from "node:fs";
const PUBLICOS = ["index.html", "admin.html", "assinatura.html", "privacidade.html", "config.js", "icon.svg",
  "manifest.webmanifest", "mapa-brasil.svg", "sw.js", "empresas.json", "robots.txt", "sitemap.xml", "_headers", "_redirects"];
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
for (const f of PUBLICOS) cpSync(f, `dist/${f}`);
console.log(`dist/ pronto: ${PUBLICOS.length} arquivos`);
