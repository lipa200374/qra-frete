// Monta a pasta www do app iPhone a partir do app web (pasta de cima) e gera www/nativo.js.
// Uso: RC_IOS_KEY=appl_xxx node scripts/montar-www.mjs
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { build } from "esbuild";
const RAIZ = new URL("../../", import.meta.url).pathname;
const WWW = new URL("../www/", import.meta.url).pathname;
const API = process.env.RAGAGI_API || "https://app.ragagiglobal.com";
rmSync(WWW, { recursive: true, force: true }); mkdirSync(WWW, { recursive: true });
for (const f of ["pro.js", "pro.css", "custos.js", "ragagi-logo-verde.png", "termos.html", "privacidade.html", "exclusao.html", "manifest.json"]) if (existsSync(RAIZ + f)) cpSync(RAIZ + f, WWW + f);
for (const d of ["vendor", "icons"]) if (existsSync(RAIZ + d)) cpSync(RAIZ + d, WWW + d, { recursive: true });
let html = readFileSync(RAIZ + "index.html", "utf8");
const ponte = `<script>window.RAGAGI_API=${JSON.stringify(API)};(function(){var f=window.fetch;window.fetch=function(u,o){if(typeof u==="string"&&u.indexOf("/api/")===0)u=window.RAGAGI_API+u;return f.call(this,u,o)};})();</script><script src="nativo.js"></script>`;
html = html.replace("<head>", "<head>\n" + ponte);
// iPhone: sem zoom ao tocar nos campos, sem tela "balançando" para os lados e faixa fixa atrás do relógio.
html = html.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />');
html = html.replace("</head>", `<style id="qraAcabamentoIOS">
html,body{overflow-x:hidden!important;overscroll-behavior:none!important;-webkit-text-size-adjust:100%!important;max-width:100vw}
*{-webkit-tap-highlight-color:transparent}
html.qraIOS body::before{content:"";position:fixed;left:0;right:0;top:0;height:env(safe-area-inset-top);background:#f3f6f4;z-index:2147483000;pointer-events:none}
html.qraIOS .qraResultPortal,html.qraIOS #custoBox{overflow-x:hidden!important}
</style>
</head>`);
// No app nativo não há service worker nem página de computador.
html = html.replace(/navigator\.serviceWorker\.register\([^)]*\)/g, "Promise.resolve()");
writeFileSync(WWW + "index.html", html);
const chave = process.env.RC_IOS_KEY || "";
if (!chave) console.warn("AVISO: RC_IOS_KEY vazio — a compra no iPhone não vai funcionar.");
await build({ entryPoints: [new URL("../src/nativo.js", import.meta.url).pathname], bundle: true, format: "iife", minify: true, target: "safari15", outfile: WWW + "nativo.js", define: { "__RC_IOS_KEY__": JSON.stringify(chave) } });
// define não troca strings literais: troca no arquivo gerado.
writeFileSync(WWW + "nativo.js", readFileSync(WWW + "nativo.js", "utf8").replace(/__RC_IOS_KEY__/g, chave));
console.log("www pronto:", WWW, "API:", API);
