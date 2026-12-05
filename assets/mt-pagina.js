/* MapTec — identidade e navegação em TODAS as páginas e janelas (regra permanente, 05/12/2026)
   1. logo + nome MapTec + slogan "O Network do Setor Elétrico" no topo de cada página interna e de cada janela;
   2. botão ✕ fechar/voltar sempre visível (janelas, painéis e páginas);
   3. botão "ir para o topo" com o símbolo do MapTec (flor da vida), em toda página e em toda janela que rola. */
(function () {
  "use strict";
  var SLOGAN = "O Network do Setor Elétrico";
  var LOGO_ESC = "/assets/marca/maptec-logo-horizontal-fundo-escuro.svg";
  var LOGO_CLA = "/assets/marca/maptec-logo-horizontal-fundo-claro.svg";
  var SIMB = "/assets/marca/maptec-simbolo.svg";
  var css = document.createElement("style");
  css.textContent =
    ".mtId{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 8px;padding:0 44px 8px 0;border-bottom:1px solid rgba(120,140,190,.35)}" +
    ".mtId a{display:inline-flex;align-items:center;text-decoration:none}.mtId img{display:block;height:30px;width:auto}" +
    ".mtMarca{display:flex;flex-direction:column;align-items:flex-start;min-width:0}" +
    ".mtId .mtSlo{font-weight:700;font-size:.8rem;color:#b7791f;letter-spacing:.01em;line-height:1.2;margin:-2px 0 0 4px}" +
    ".mtId.escuro .mtSlo{color:#f5b301}" +
    "@media(max-width:480px){#dNews .mtId,#dNormas .mtId{padding-right:0;gap:6px}}" +
    ".mtBar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;max-width:1000px;margin:0 auto;padding:12px 64px 10px 16px;box-sizing:border-box}" +
    ".mtBar a.mtLogo{display:inline-flex;align-items:center;text-decoration:none}.mtBar img{display:block;height:40px;width:auto}" +
    ".mtBar .mtSlo{font-weight:700;color:#f5b301;font-size:1.05rem;line-height:1.2;margin:-4px 0 0 4px}" +
    ".mtBar a.mtVolta{color:#cfe0ff;font-size:.85rem;text-decoration:none;border:1px solid rgba(245,179,1,.7);border-radius:999px;padding:5px 12px}" +
    ".mtBar a.mtVolta:hover{background:#f5b301;color:#1a1200}" +
    ".mtTopo{position:fixed;right:16px;bottom:16px;z-index:60;width:46px;height:46px;border-radius:50%;border:1px solid #f5b301;background:#0b1d4d;box-shadow:0 4px 14px rgba(0,0,0,.45);cursor:pointer;display:none;align-items:center;justify-content:center;padding:6px;box-sizing:border-box}" +
    ".mtTopo.on{display:inline-flex}.mtTopo img{width:100%;height:100%;display:block}" +
    ".mtTopo::after{content:'↑';position:absolute;right:-3px;top:-5px;width:17px;height:17px;border-radius:50%;background:#f5b301;color:#1a1200;font-size:.72rem;font-weight:800;line-height:17px;text-align:center}" +
    ".mtTopo:hover,.mtTopo:focus-visible{background:#18225a}" +
    "dialog .mtTopo{position:sticky;left:auto;bottom:12px;z-index:5;margin:8px 0 0 auto;float:right}" +
    ".mtX{position:absolute;top:8px;right:8px;z-index:6;width:34px;height:34px;border-radius:50%;border:1px solid #f5b301;background:#18225a;color:#fff;font-size:1.05rem;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}" +
    ".mtX:hover,.mtX:focus-visible{background:#f5b301;color:#1a1200}" +
    "#ctr,.panel{position:relative}";
  document.head.appendChild(css);


  /* ---- tema claro/escuro (☀️/🌙) só nas janelas brancas: Notícias e Normas ---- */
  var TEMAS = ["dNews", "dNormas"];
  var esc = ["", ""];
  TEMAS.forEach(function (id) {
    var p = "#" + id + ".mtEsc";
    esc.push(
      p + "{background:#0b1d4d;color:#eaf1ff;border-color:#2b4a8a;box-shadow:0 20px 60px rgba(0,0,0,.45)}" +
      p + "::backdrop{background:rgba(6,14,46,.82);backdrop-filter:blur(3px)}" +
      p + " h2,"+p+" h3,"+p+" b,"+p+" summary{color:#fff}" +
      p + " p,"+p+" .nsub,"+p+" .nmV,"+p+" .nmP,"+p+" .nwMg,"+p+" .nwMail label{color:#cfdcf7}" +
      p + " .nwTag,"+p+" .nmC,"+p+" .nwM{color:#ffd25a}" +
      p + " .nwM i{color:#b9c8e6}" +
      p + " .nwMail,"+p+" .nwC,"+p+" details,"+p+" #nmQ{background:#12306e;border-color:#2b4a8a;color:#eaf1ff}" +
      p + " .nwMr input{background:#0b1d4d;border-color:#2b4a8a;color:#fff}" +
      p + " .nwMr button{background:#f5b301;color:#1a1200}" +
      p + " .nwF,"+p+" #nmQ{background:#0b1d4d}" +
      p + " #nmQ{border:1px solid #2b4a8a;color:#fff}" +
      p + " .nwF button{background:#12306e;border-color:#2b4a8a;color:#eaf1ff}" +
      p + " .nwF button.on{background:#f5b301;border-color:#f5b301;color:#1a1200}" +
      p + " .nwC b,"+p+" .nmD{color:#eaf1ff}" +
      p + " .nwSem{background:linear-gradient(135deg,#12306e,#1b3f8f)}" +
      p + " #nmBody h3{border-bottom-color:#f5b301}" +
      p + " .nmA{background:transparent;color:#fff;border-color:#f5b301}" +
      p + " .xd{background:#12306e;color:#fff;border-color:#f5b301}" +
      p + " .mtSlo{color:#f5b301}" +
      p + " .mtId{border-bottom-color:rgba(160,185,235,.35)}"
    );
  });
  esc.push(".mtTema{margin-left:auto;border:1px solid #b27a00;background:#fff;color:#0b1d4d;border-radius:999px;width:34px;height:34px;font-size:1.05rem;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}" +
           ".mtTema:hover,.mtTema:focus-visible{background:#f5b301}" +
           ".mtEsc .mtTema{background:#12306e;border-color:#f5b301;color:#fff}");
  var cssT = document.createElement("style"); cssT.textContent = esc.join("\n"); document.head.appendChild(cssT);
  function temaGet() { try { return localStorage.getItem("mtTema") === "escuro"; } catch (e) { return false; } }
  function temaSet(v) { try { localStorage.setItem("mtTema", v ? "escuro" : "claro"); } catch (e) {} }
  function temaAplica(escuro) {
    TEMAS.forEach(function (id) {
      var d = document.getElementById(id); if (!d) return;
      d.classList.toggle("mtEsc", escuro);
      var im = d.querySelector(".mtId img"); if (im) im.src = escuro ? LOGO_ESC : LOGO_CLA;
      var b = d.querySelector(".mtTema");
      if (b) { b.textContent = escuro ? "☀️" : "🌙"; b.title = escuro ? "Tela clara" : "Tela escura"; b.setAttribute("aria-label", b.title); }
    });
  }


  /* ---- tamanho da letra (A / A+ / A++) nas mesmas janelas ---- */
  var ZS = [1, 1.15, 1.3], ZL = ["A", "A+", "A++"];
  var cssZ = document.createElement("style");
  cssZ.textContent = TEMAS.map(function (id) {
    var p = "#" + id + ".mtZ";
    return p + "{zoom:var(--mtZ);width:min(780px,calc((100vw - 20px)/var(--mtZ)));max-width:calc((100vw - 20px)/var(--mtZ));max-height:calc(92vh/var(--mtZ))}";
  }).join("\n") +
    "\n.mtFonte{border:1px solid #b27a00;background:#fff;color:#0b1d4d;border-radius:999px;min-width:40px;height:34px;font-size:.95rem;font-weight:800;line-height:1;cursor:pointer;padding:0 8px}" +
    ".mtFonte:hover,.mtFonte:focus-visible{background:#f5b301}.mtEsc .mtFonte{background:#12306e;border-color:#f5b301;color:#fff}" +
    ".mtTema{margin-left:0!important}.mtId .mtFonte{margin-left:auto}";
  document.head.appendChild(cssZ);
  function fonteGet() { try { var v = parseInt(localStorage.getItem("mtFonte"), 10); return v >= 0 && v < 3 ? v : 0; } catch (e) { return 0; } }
  function fonteSet(v) { try { localStorage.setItem("mtFonte", String(v)); } catch (e) {} }
  function fonteAplica(n) {
    TEMAS.forEach(function (id) {
      var d = document.getElementById(id); if (!d) return;
      d.style.setProperty("--mtZ", ZS[n]); d.classList.toggle("mtZ", n > 0);
      var b = d.querySelector(".mtFonte");
      if (b) { b.textContent = ZL[n]; b.title = "Tamanho da letra: " + ZL[n]; b.setAttribute("aria-label", "Tamanho da letra, atual " + ZL[n] + ". Toque para mudar"); }
    });
  }

  function lum(c) {
    var m = String(c).match(/[\d.]+/g);
    if (!m || m.length < 3) return 0;
    if (m.length >= 4 && +m[3] === 0) return 1;
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  }
  function mkId(escuro) {
    var d = document.createElement("div");
    d.className = "mtId" + (escuro ? " escuro" : "");
    d.innerHTML = '<div class="mtMarca"><a href="/" aria-label="MapTec, voltar ao início"><img src="' + (escuro ? LOGO_ESC : LOGO_CLA) +
      '" alt="MapTec" width="130" height="30"></a><span class="mtSlo">' + SLOGAN + "</span></div>";
    return d;
  }
  function mkTopo(target) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "mtTopo";
    b.setAttribute("aria-label", "Ir para o topo"); b.title = "Ir para o topo";
    b.innerHTML = '<img src="' + SIMB + '" alt="">';
    b.addEventListener("click", function () {
      if (target === window) window.scrollTo({ top: 0, behavior: "smooth" });
      else target.scrollTo({ top: 0, behavior: "smooth" });
    });
    return b;
  }

  /* ---- janelas (dialog) ---- */
  function prepDialog(d) {
    if (d.dataset.mtOk) return; d.dataset.mtOk = "1";
    var escuro = lum(getComputedStyle(d).backgroundColor) < 0.5;
    var x = d.querySelector("[data-close],.xd");
    var id = mkId(escuro);
    if (x && x.parentNode === d) x.after(id); else d.insertBefore(id, d.firstChild);
    if (TEMAS.indexOf(d.id) >= 0) {
      var tb = document.createElement("button"); tb.type = "button"; tb.className = "mtTema";
      tb.addEventListener("click", function () { var v = !temaGet(); temaSet(v); temaAplica(v); });
      var fb = document.createElement("button"); fb.type = "button"; fb.className = "mtFonte";
      fb.addEventListener("click", function () { var v = (fonteGet() + 1) % 3; fonteSet(v); fonteAplica(v); });
      id.appendChild(fb); id.appendChild(tb);
    }
    var t = mkTopo(d); d.appendChild(t);
    d.addEventListener("scroll", function () { t.classList.toggle("on", d.scrollTop > 260); }, { passive: true });
    d.addEventListener("close", function () { t.classList.remove("on"); });
  }
  function dialogs() { Array.prototype.forEach.call(document.querySelectorAll("dialog"), prepDialog); temaAplica(temaGet()); fonteAplica(fonteGet()); }

  /* ---- painéis internos da home sem botão de fechar (Avisos e cartões de serviço) ---- */
  function painelFecha(el) {
    if (!el || el.dataset.mtX) return; el.dataset.mtX = "1";
    if (el.querySelector(".mtX,[data-close],.xd,.btnFecha")) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "mtX"; b.textContent = "✕";
    b.setAttribute("aria-label", "Fechar"); b.title = "Fechar";
    b.addEventListener("click", function () { el.hidden = true; try { if (el.id === "ctr" && typeof setCat === "function") setCat("empresa"); } catch (e) {} window.scrollTo({ top: 0, behavior: "smooth" }); });
    el.insertBefore(b, el.firstChild);
  }
  function paineis() {
    painelFecha(document.getElementById("ctr"));
    Array.prototype.forEach.call(document.querySelectorAll("section.panel"), painelFecha);
  }

  /* ---- páginas internas (assinatura, perfil, convite, privacidade): faixa com logo + slogan + voltar ---- */
  function paginaInterna() {
    if (document.querySelector("header.hero")) return false;      // a home já tem cabeçalho próprio
    if (document.querySelector(".mtBar")) return true;
    var bar = document.createElement("div"); bar.className = "mtBar";
    bar.innerHTML = '<div class="mtMarca"><a class="mtLogo" href="/" aria-label="MapTec, voltar ao início"><img src="' + LOGO_ESC +
      '" alt="MapTec" width="140" height="40"></a><span class="mtSlo">' + SLOGAN + '</span></div><a class="mtVolta" href="/">← Voltar ao MapTec</a>';
    document.body.insertBefore(bar, document.body.firstChild);
    if (!document.querySelector('a[aria-label^="Fechar e voltar"]')) {
      var x = document.createElement("a");
      x.href = "/"; x.className = "mtX"; x.style.cssText = "position:fixed;top:12px;right:12px;text-decoration:none";
      x.setAttribute("aria-label", "Fechar e voltar ao MapTec"); x.title = "Voltar ao MapTec"; x.textContent = "✕";
      document.body.appendChild(x);
    }
    return true;
  }

  /* ---- botão de topo da página ---- */
  function topoPagina() {
    if (document.getElementById("toTop")) return;                 // a home já tem a flor da vida, à direita
    var t = mkTopo(window); document.body.appendChild(t);
    function f() { t.classList.toggle("on", (window.pageYOffset || document.documentElement.scrollTop) > 500); }
    window.addEventListener("scroll", f, { passive: true }); f();
  }

  function init() { paginaInterna(); dialogs(); paineis(); topoPagina(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.addEventListener("load", function () { dialogs(); paineis(); });
})();
