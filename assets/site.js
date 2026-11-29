// Johen Arte Grafica — scripts do site novo
const ROOT = document.documentElement.dataset.root || "./";
const WPP = "5511982877142";
const brl = v => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- pedido (carrinho) ---------- */
const Pedido = {
  ler() { try { return JSON.parse(localStorage.getItem("johen-pedido") || "[]"); } catch (e) { return []; } },
  salvar(itens) { try { localStorage.setItem("johen-pedido", JSON.stringify(itens)); } catch (e) {} Pedido.contar(); },
  add(item) { const i = Pedido.ler(); i.push({ ...item, uid: Date.now() + Math.random().toString(36).slice(2, 6) }); Pedido.salvar(i); },
  tirar(uid) { Pedido.salvar(Pedido.ler().filter(x => x.uid !== uid)); },
  contar() { const n = Pedido.ler().length; $$(".contador").forEach(c => { c.textContent = n; c.hidden = !n; }); }
};
function toast(html) {
  $(".toast")?.remove();
  const t = document.createElement("div"); t.className = "toast"; t.innerHTML = html; t.setAttribute("role", "status");
  document.body.appendChild(t); setTimeout(() => t.remove(), 4200);
}
function wppLink(msg) { return `https://wa.me/${WPP}?text=${encodeURIComponent(msg)}`; }
// "3 un.", ou "3 cartelas" / "1 estampa" quando o produto é vendido por cartela ou estampa
const qtdTxt = (n, qn) => qn ? `${n} ${n > 1 ? qn[1] : qn[0]}` : `${n} un.`;
// descrição + quantidade do item no pedido (por cartela/estampa a quantidade sempre aparece)
const linhaItem = x => [x.desc, x.qtd > 1 || !x.desc ? qtdTxt(x.qtd, x.qn) : ""].filter(Boolean).join(" · ");

// nome do item no pedido e no WhatsApp: "Couché 300g — Fosco…" sozinho não diz que é cartão de visita
const TIPO = { cartoes: "Cartão de visita", panfletos: "Panfleto" };
// (espaços repetidos no nome do produto, como "Adesivo DTF  —", saem como um só na mensagem do WhatsApp)
const nomeItem = x => (TIPO[x.c] ? `${TIPO[x.c]} ${x.nome}` : x.nome).replace(/\s+/g, " ").trim();

/* ---------- menu ---------- */
function iniciarMenu() {
  const m = $("#menu"); if (!m) return;
  $$("[data-abrir-menu]").forEach(b => b.addEventListener("click", () => { m.hidden = false; $(".fechar", m).focus(); }));
  $$("[data-fechar-menu]").forEach(b => b.addEventListener("click", () => m.hidden = true));
  m.addEventListener("click", e => { if (e.target === m) m.hidden = true; });
  document.addEventListener("keydown", e => { if (e.key === "Escape") m.hidden = true; });
}

/* ---------- busca ---------- */
let catalogo = null;
async function carregarCatalogo() {
  if (catalogo) return catalogo;
  const r = await fetch(ROOT + "dados/produtos.json"); catalogo = await r.json(); return catalogo;
}
const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
// nomes que o cliente digita pra cada categoria e serviço (mesmos termos das páginas)
const BUSCA_CAT = { cartoes: "cartao de visita", panfletos: "panfleto folheto flyer", banners: "banner",
  adesivos: "adesivo plotagem", camisetas: "camiseta camisa", canecas: "caneca" };
// palavras do cliente por tipo de produto: toda lona é banner/faixa; placa PS é placa de sinalização
// cartão: hot stamping é a folha dourada/prateada; verniz localizado é o relevo brilhante (como diz a página do produto)
const BUSCA_SUB = { lona_brilho: "faixa", lona_fosco: "faixa", lona_ilhos: "faixa", placas_ps: "placa sinalizacao",
  hot_stamping: "dourado prateado prata metalizado", fosco_verniz: "relevo" };
const BUSCA_SERV = [
  ["gravacao-laser", "Gravação a Laser", "gravacao laser garrafa copo madeira acrilico placa chaveiro tabua trofeu", "img/produtos/canecas-p9.webp"],
  ["envelopamento", "Envelopamento e Vitrine", "envelopamento frota carro moto van caminhao vitrine fachada jateado plotagem", "img/produtos/adesivos-p16.webp"],
  ["design", "Criação de Arte", "criacao arte logo logotipo marca post instagram", "img/produtos/panfletos-p2.webp"],
  ["comercio", "Para seu Comércio", "comercio cardapio 3d site mensalidade comunicacao visual", "img/produtos/adesivos-p12.webp"],
  ["#natal", "Promoções de Natal", "natal natalino bolinha bola enfeite arvore guirlanda foto presente brinde papai noel", "img/natal/bolinha.webp", "bolinha a partir de R$ 9,00, guirlanda R$ 29,00"]];
// "adesivo pro carro/moto/van": quem busca assim procura o envelopamento (frota)
BUSCA_SERV[1][2] += " adesivo";
const PAL_VAZIA = new Set(["de", "da", "do", "das", "dos", "e", "com", "pra", "para", "o", "a", "um", "uma"]);
// "cartões"/"cartão" → "cartao", "canecas" → "caneca"
const raizes = s => s.split(/[^a-z0-9]+/).filter(Boolean).map(w => w.length > 3 ? w.replace(/(oes|aes)$/, "ao").replace(/s$/, "") : w);
function precoMin(p) { if (p.m2) return p.m2; return Math.min(...p.opcoes.map(o => o.preco)); }
function iniciarBusca() {
  const inp = $("#busca"), box = $("#resultados"); if (!inp) return;
  let tm;
  inp.addEventListener("input", () => {
    clearTimeout(tm);
    tm = setTimeout(async () => {
      const q = norm(inp.value.trim());
      if (q.length < 2) { box.hidden = true; return; }
      let cat;
      try { cat = await carregarCatalogo(); } catch (e) { box.innerHTML = "<p>Não deu pra buscar agora. Confira sua internet e tente de novo.</p>"; box.hidden = false; return; }
      // palavra por palavra, sem ligar pra plural ("cartão" acha "cartões", "panfleto a4" acha o A4)
      // "personalizada" não separa nada (tudo aqui é personalizado): "caneca personalizada" busca as canecas
      const pals0 = raizes(q).filter(w => !PAL_VAZIA.has(w)), pals1 = pals0.filter(w => !w.startsWith("personaliz"));
      // masculino/feminino ("etiqueta redonda" acha "Corte Redondo", "cartão dourado" acha o dourado)
      const pals = (pals1.length ? pals1 : pals0).map(w => w.length > 4 && !/\d/.test(w) ? w.replace(/[ao]$/, "") : w);
      // cada palavra digitada tem que ser o começo de uma palavra do produto ("tag" não acha "instagram"); "redondo" também acha "arredondado"
      const comeca = (x, w) => x.startsWith(w) || (w.startsWith("redond") && x.startsWith("ar" + w));
      const bate = txt => { const h = raizes(norm(txt)); return pals.length && pals.every(w => h.some(x => comeca(x, w))); };
      const txtP = (c, p) => [p.nome, p.subNome, p.material, p.acab, p.impressao, BUSCA_SUB[p.sub], BUSCA_CAT[c] || c].join(" ");
      let res = [];
      for (const [c, ps] of Object.entries(cat)) for (const p of ps) if (bate(txtP(c, p))) res.push([c, p]);
      let serv = BUSCA_SERV.filter(s => bate(s[1] + " " + s[2]));
      // "Também fazemos" do rodapé (convites, crachás, carimbos…): sem página própria, vai direto pro orçamento no WhatsApp
      let tambem = []; try { tambem = JSON.parse(box.dataset.tambem || "[]").filter(bate); } catch (e) {}
      // nada com todas as palavras ("faixa de aniversário", "banner 2x1"): mostra o que bate com a palavra principal
      let aprox = false;
      if (!res.length && !serv.length && !tambem.length && pals.length > 1) {
        const chave = pals.filter(w => w.length >= 4 && !/\d/.test(w));
        const bateUma = txt => { const h = raizes(norm(txt)); return chave.some(w => h.some(x => comeca(x, w))); };
        for (const [c, ps] of Object.entries(cat)) for (const p of ps) if (bateUma(txtP(c, p))) res.push([c, p]);
        serv = BUSCA_SERV.filter(s => bateUma(s[1] + " " + s[2]));
        aprox = res.length + serv.length > 0;
      }
      box.innerHTML = (res.length || serv.length || tambem.length) ? (aprox ? `<p>Não achamos "${inp.value.replace(/[<>&"]/g, "")}" exatamente. Veja o que temos parecido ou <a href="${wppLink("Olá! Procurei no site e não achei: " + inp.value)}">pergunte no WhatsApp</a>.</p>` : "") + res.slice(0, 12).map(([c, p]) =>
        `<a href="${ROOT}${c}/${p.id}/"><img src="${ROOT}${p.img}" alt="" loading="lazy"><span>${TIPO[c] ? TIPO[c] + " " : ""}${p.nome}<small>a partir de ${brl(precoMin(p))}${p.m2 ? " o m²" : ""}</small></span></a>`).join("") +
        serv.map(([slug, nome, , img, sub]) =>
        `<a href="${ROOT}${slug.startsWith("#") ? slug : slug + "/"}"><img src="${ROOT}${img}" alt="" loading="lazy"><span>${nome}<small>${sub || "orçamento pelo WhatsApp"}</small></span></a>`).join("") +
        tambem.map(nome =>
        `<a href="${wppLink(`Olá! Quero um orçamento de ${nome}.`)}"><span class="res-wpp" aria-hidden="true">${$(".wpp-flut svg")?.outerHTML || ""}</span><span>${nome}<small>orçamento pelo WhatsApp</small></span></a>`).join("")
        : `<p>Nada encontrado pra "${inp.value}". Tente "caneca", "cartão" ou "adesivo", ou <a href="${wppLink("Olá! Procurei no site e não achei: " + inp.value)}">pergunte no WhatsApp</a>.</p>`;
      box.hidden = false;
    }, 180);
  });
  document.addEventListener("click", e => { if (!e.target.closest(".busca")) box.hidden = true; });
  // editor: a barra de busca some e vira uma lupa no topo; só abre pra digitar ao tocar nela
  const lupa = $(".lupa-btn");
  if (lupa && document.body.classList.contains("pag-editor")) {
    lupa.hidden = false;
    const abrir = v => { document.body.classList.toggle("busca-aberta", v); lupa.setAttribute("aria-expanded", v); lupa.setAttribute("aria-label", v ? "Fechar busca" : "Buscar produto"); if (v) inp.focus(); else { box.hidden = true; inp.blur(); } };
    lupa.addEventListener("click", () => abrir(!document.body.classList.contains("busca-aberta")));
    document.addEventListener("click", e => { if (!e.target.closest(".busca, .lupa-btn") && !inp.value.trim()) abrir(false); });
    inp.addEventListener("keydown", e => { if (e.key === "Escape") abrir(false); });
  }
}

/* ---------- hero (vídeo ou slides) ---------- */
function iniciarHero() {
  const midia = $(".hero-midia"); if (!midia) return;
  const imgs = $$("img", midia), vid = $("video", midia);
  let i = 0, timer;
  const passar = () => { imgs.forEach(x => x.classList.remove("on")); imgs[i % imgs.length].classList.add("on"); i++; };
  const slides = () => { passar(); timer = setInterval(passar, 3000); };
  slides();
  if (vid) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { vid.remove(); return; }
    vid.addEventListener("playing", () => { clearInterval(timer); imgs.forEach(x => x.remove()); $(".hero .rascunho")?.remove(); });
  }
}

/* ---------- filtros da categoria ---------- */
function iniciarFiltros() {
  const bar = $(".filtros"); if (!bar) return;
  bar.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    $$("button", bar).forEach(x => x.setAttribute("aria-pressed", x === b));
    const f = b.dataset.f;
    $$(".grade .pcard").forEach(c => c.hidden = f !== "todos" && c.dataset.sub !== f);
  });
  // ?f=termicos (link da página de Gravação a Laser) já abre a categoria com esse filtro marcado
  const qf = new URLSearchParams(location.search).get("f");
  const bq = qf && $$("button", bar).find(x => x.dataset.f === qf); if (bq) bq.click();
}

/* ---------- página de produto ---------- */
function iniciarProduto() {
  const dado = $("#dados-produto"); if (!dado) return;
  const p = JSON.parse(dado.textContent);
  const sel = $("#opcao"), larg = $("#largura"), alt = $("#altura"), cx = $("#caixinha");
  const qtdOut = $("#qtd"), totalEl = $("#total"), unEl = $("#total-un"), minEl = $("#aviso-min");
  let qtd = 1;
  const multiplica = !p.m2 && !(p.opcoes[0]?.label || "").includes(" un.");
  // por m² (adesivos, placas) também escolhe quantas peças iguais; o mínimo vale pro total
  if (!multiplica && !p.m2 && $(".campo-qtd")) $(".campo-qtd").hidden = true;
  // banner: "Tamanho pronto" (lista) ou "Outro tamanho" (largura × altura), escolhidos pelos botões à vista
  let modoLivre = false;
  const livre = () => !!(p.m2livre && modoLivre);
  let mexeu = false;  // aviso de mínimo só depois que o cliente mexe no tamanho/quantidade, não ao abrir a página
  function calc() {
    let un, desc;
    if (p.m2) {
      const w = parseFloat(larg.value) || 0, h = parseFloat(alt.value) || 0;
      const area = (w / 100) * (h / 100);
      un = area * p.m2; desc = `${w} × ${h} cm`;
      let tot = un * qtd;
      minEl.hidden = !(mexeu && tot > 0 && tot < p.minimo);
      if (tot > 0 && tot < p.minimo) tot = p.minimo;
      return { total: tot, un, desc };
    }
    // banner com "Outro tamanho": medida digitada × preço do m², nunca abaixo do mínimo por peça
    if (livre()) {
      const w = parseFloat(larg.value) || 0, h = parseFloat(alt.value) || 0;
      un = w > 0 && h > 0 ? Math.max(p.minimo || 0, Math.round(w * h / 10000 * p.m2livre * 100) / 100) : 0;
      return { total: un * qtd, un, desc: `${w} × ${h} cm (tamanho personalizado)` };
    }
    const o = p.opcoes[sel ? sel.selectedIndex : 0];
    un = o.preco + (cx?.checked ? p.caixinha : 0);
    // opção única ("cada", "por cartela") não entra na descrição: vira "2 un." / "3 cartelas"
    // p.dif: acabamento que separa dois produtos de mesmo nome (ex.: copo com gravação 360º)
    const rotulo = [p.dif, p.opcoes.length === 1 ? "" : o.label.replace(/\s*\(\+R\$\s*\d+\)/, "")].filter(Boolean).join(" · ");
    desc = cx?.checked ? (rotulo ? rotulo + " + caixinha personalizada" : "com caixinha personalizada") : rotulo;
    return { total: un * (multiplica ? qtd : 1), un, desc };
  }
  // mensagem pronta do "Pedir agora": já sai com produto, opção, quantidade e valor
  function msgPedir() {
    const r = calc();
    const qt = p.qn || !r.desc ? qtdTxt(qtd, p.qn) : (multiplica || p.m2) && qtd > 1 ? `${qtd} ${p.m2 ? "peças" : "un."}` : "";
    return `Olá! Quero ${[nomeItem(p), r.desc, qt].filter(Boolean).join(", ")} – ${brl(r.total)}.`;
  }
  function render() {
    const r = calc();
    const novo = brl(r.total);
    if (totalEl.textContent.replace(/\s/g, "") !== novo.replace(/\s/g, "")) {
      totalEl.textContent = novo;
      // o valor "assenta" de leve quando muda (quantidade/opção), pra pessoa notar sem chamar atenção
      totalEl.classList.remove("muda"); void totalEl.offsetWidth; totalEl.classList.add("muda");
    } else totalEl.textContent = novo;
    if (unEl) unEl.textContent = (multiplica || (p.m2 && r.total > p.minimo)) && qtd > 1 ? `(${brl(r.un)} cada)` : (p.un || "");  // ex.: "por cartela"
    if (qtdOut) qtdOut.textContent = qtd;
    const pa = $("#pedir-agora"); if (pa) pa.href = wppLink(msgPedir());
    // leva a quantidade escolhida para o editor (senão o pedido montado lá sai com 1 peça só)
    const pers = $("#personalizar");
    if (pers) { const u = new URL(pers.href); qtd > 1 ? u.searchParams.set("q", qtd) : u.searchParams.delete("q");
      // banner: leva o tamanho (pronto ou personalizado) pro editor, que monta a área nessa medida
      if (p.m2) { const w = parseFloat(larg.value) || 0, h = parseFloat(alt.value) || 0; if (w > 0 && h > 0) { u.searchParams.set("w", w); u.searchParams.set("h", h); } }
      if (p.m2livre && sel) {
        const m = livre() ? [parseFloat(larg.value) || 0, parseFloat(alt.value) || 0] : (p.opcoes[sel.selectedIndex].label.match(/(\d+)×(\d+)/) || []).slice(1).map(Number);
        u.searchParams.set("o", livre() ? "livre" : sel.selectedIndex);
        if (m[0] > 0 && m[1] > 0) { u.searchParams.set("w", m[0]); u.searchParams.set("h", m[1]); }
      }
      pers.href = u.toString(); }
  }
  [sel, cx].forEach(el => el?.addEventListener("input", render));
  // "Outro tamanho": mostra os campos de largura e altura só quando escolhido
  const modo = $("#tam-modo");
  if (p.m2livre && modo) modo.addEventListener("click", e => {
    const b = e.target.closest("[data-m]"); if (!b) return;
    modoLivre = b.dataset.m === "livre";
    $$("[data-m]", modo).forEach(x => x.setAttribute("aria-pressed", x === b));
    sel.hidden = modoLivre; $("#medida-livre").hidden = !modoLivre; $("#medida-livre-info").hidden = !modoLivre;
    if (modoLivre) larg.focus(); render();
  });
  [larg, alt].forEach(el => el?.addEventListener("input", () => { mexeu = true; render(); }));
  // leva a escolha da caixinha para o editor
  const pers = $("#personalizar");
  if (pers && cx) cx.addEventListener("change", () => { const u = new URL(pers.href); cx.checked ? u.searchParams.set("cx", "1") : u.searchParams.delete("cx"); pers.href = u.toString(); });
  // leva a opção escolhida (ex.: copo frente e verso) para o editor, com o mesmo preço
  if (pers && sel && !p.m2livre) sel.addEventListener("change", () => { const u = new URL(pers.href); sel.selectedIndex ? u.searchParams.set("o", sel.selectedIndex) : u.searchParams.delete("o"); pers.href = u.toString(); });
  $("#menos")?.addEventListener("click", () => { qtd = Math.max(1, qtd - 1); mexeu = true; render(); });
  $("#mais")?.addEventListener("click", () => { qtd++; mexeu = true; render(); });
  $("#add")?.addEventListener("click", () => {
    const r = calc();
    if ((p.m2 || livre()) && !(r.un > 0)) { toast("Coloque a largura e a altura em cm"); larg.focus(); return; }
    Pedido.add({ c: p.c, id: p.id, nome: p.nome, img: p.img, desc: r.desc, qtd: multiplica || p.m2 ? qtd : 1, qn: p.qn || (p.m2 ? ["peça", "peças"] : undefined), total: r.total });
    toast(`Adicionado ao pedido. <a href="${ROOT}pedido/">Ver pedido</a>`);
  });
  $("#pedir-agora")?.addEventListener("click", e => {
    // sem medida não manda "0 × 50 cm – R$ 0,00" pro WhatsApp
    if ((p.m2 || livre()) && !(calc().un > 0)) { e.preventDefault(); toast("Coloque a largura e a altura em cm"); larg.focus(); return; }
    e.currentTarget.href = wppLink(msgPedir());
  });
  render();
}

/* ---------- Pix copia e cola (BR Code do Banco Central) com o valor do pedido ---------- */
function pixCopiaECola(chave, nome, cidade, valor) {
  const campo = (id, v) => id + String(v.length).padStart(2, "0") + v;
  const conta = campo("00", "br.gov.bcb.pix") + campo("01", chave);
  let p = campo("00", "01") + campo("26", conta) + campo("52", "0000") + campo("53", "986")
    + (valor > 0 ? campo("54", valor.toFixed(2)) : "") + campo("58", "BR")
    + campo("59", nome.slice(0, 25)) + campo("60", cidade.slice(0, 15)) + campo("62", campo("05", "***")) + "6304";
  let crc = 0xFFFF;                       // CRC16-CCITT, exigido no fim do código
  for (const ch of p) { crc ^= ch.charCodeAt(0) << 8; for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF; }
  return p + crc.toString(16).toUpperCase().padStart(4, "0");
}

/* ---------- entrega: retirada na loja ou Correios (CEP → endereço pelo ViaCEP, PAC/SEDEX pelo frete-worker) ---------- */
// Sem FRETE_API (data-api vazio), o cliente informa CEP e endereço e o frete é combinado no WhatsApp.
function iniciarEntrega(mudou) {
  const box = $("#entrega");
  const nada = { frete: () => null, texto: () => "Entrega: retirada na loja.", dados: () => ({ modo: "retirada" }), erro: () => null };
  if (!box) return nada;
  const api = box.dataset.api, cepIn = $("#cep"), msgEl = $("#cep-msg"), fretesEl = $("#fretes"), numIn = $("#cep-num");
  let opcoes = [], escolhido = -1, end = null, cepFeito = "", buscando = false, itensFrete = [], assinatura = "", rodada = 0;
  const salvo = (() => { try { return JSON.parse(localStorage.getItem("johen-entrega") || "{}"); } catch (e) { return {}; } })();
  const modo = () => $("input[name=entrega]:checked", box).value;
  const guardar = () => { try { localStorage.setItem("johen-entrega", JSON.stringify({ modo: modo(), cep: cepIn.value, num: numIn.value })); } catch (e) {} };
  const fmtCep = v => { const d = v.replace(/\D/g, "").slice(0, 8); return d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d; };
  const prazoTxt = d => d ? `${d} ${d > 1 ? "dias úteis" : "dia útil"}` : "";
  const rua = () => end ? [end.logradouro, end.bairro, `${end.localidade}/${end.uf}`].filter(Boolean).join(", ") : "";
  function aviso(t, erro) { msgEl.textContent = t; msgEl.classList.toggle("erro", !!erro); }
  // ao corrigir CEP/número, some o aviso de erro do "Finalizar pedido"
  const limparErro = () => { const m = $("#f-msg"); if (m?.classList.contains("erro")) { m.textContent = ""; m.className = "form-msg"; } };
  box.addEventListener("input", limparErro); box.addEventListener("change", limparErro);
  function mostrarFretes() {
    fretesEl.innerHTML = opcoes.map((o, i) => `<label class="opcao"><input type="radio" name="frete" value="${i}"${i === escolhido ? " checked" : ""}><span><b>${o.nome}</b><small>${prazoTxt(o.prazo)}</small></span><strong>${brl(o.preco)}</strong></label>`).join("");
  }
  async function calcular() {
    const cep = cepIn.value.replace(/\D/g, "");
    if (cep.length !== 8) { aviso("Digite os 8 números do CEP.", true); cepIn.focus(); return; }
    if (cep === cepFeito) return;
    const minha = ++rodada;
    cepFeito = cep; opcoes = []; escolhido = -1; end = null; fretesEl.innerHTML = ""; $("#cep-endereco").hidden = true;
    buscando = true; aviso("Procurando o CEP…"); mudou();
    try {
      const r = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
      if (minha !== rodada) return;
      if (r.erro) { cepFeito = ""; buscando = false; aviso("Não achamos esse CEP. Confira os números.", true); mudou(); return; }
      end = r;
      $("#cep-rua").textContent = rua();
    } catch (e) { end = null; }  // ViaCEP fora do ar: o cliente escreve o endereço no campo de número/complemento
    $("#cep-endereco").hidden = false;
    $("label[for=cep-num]").textContent = end ? "Número e complemento" : "Endereço completo (rua, número e bairro)";
    if (!api) { buscando = false; aviso("O valor do frete a gente passa no WhatsApp, depois do pedido."); mudou(); return; }
    aviso("Calculando o frete…");
    try {
      // manda o que tem no pedido: a função estima tamanho e peso de cada item
      const r = await fetch(api.replace(/\/$/, "") + "/", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cep, itens: itensFrete }) });
      const d = await r.json();
      if (minha !== rodada) return; // o CEP ou o pedido mudou enquanto calculava: vale o cálculo mais novo
      if (!r.ok || !d.opcoes) throw Object.assign(new Error(d.erro || ""), { grande: !!d.grande });
      opcoes = d.opcoes; escolhido = 0; mostrarFretes();
      aviso(opcoes.length > 1 ? "Escolha como quer receber:" : "");
    } catch (e) {
      if (minha !== rodada) return;
      aviso(e.grande ? e.message : e.message ? `${e.message} A gente combina o frete no WhatsApp.` : "Não deu pra calcular o frete agora. A gente passa o valor no WhatsApp.", true);
    }
    buscando = false; mudou();
  }
  function trocarModo() { $("#cep-bloco").hidden = modo() !== "correios"; guardar(); mudou(); }
  box.addEventListener("change", e => {
    if (e.target.name === "entrega") { trocarModo(); if (modo() === "correios" && !cepIn.value) cepIn.focus(); }
    if (e.target.name === "frete") { escolhido = +e.target.value; mudou(); }
  });
  cepIn.addEventListener("input", () => { cepIn.value = fmtCep(cepIn.value); guardar(); if (cepIn.value.length === 9) calcular(); });
  cepIn.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); calcular(); } });
  $("#calcular-frete").addEventListener("click", calcular);
  numIn.addEventListener("input", () => { guardar(); mudou(); });
  if (salvo.modo === "correios") { $("input[value=correios]", box).checked = true; cepIn.value = fmtCep(salvo.cep || ""); numIn.value = salvo.num || ""; }
  const correios = () => modo() === "correios";
  const pub = {
    // chamado a cada desenho do pedido: se os itens mudaram, o frete é calculado de novo
    itens(lista) {
      itensFrete = lista.map(x => ({ c: x.c, nome: x.nome, desc: x.desc || "", qtd: x.qtd || 1 }));
      const nova = JSON.stringify(itensFrete);
      if (nova === assinatura) return;
      const primeira = !assinatura; assinatura = nova;
      if (!primeira && api && correios() && cepFeito) { cepFeito = ""; calcular(); }
    },
    frete: () => correios() && opcoes[escolhido] ? opcoes[escolhido] : null,
    texto() {
      if (!correios()) return nada.texto();
      const o = opcoes[escolhido], cep = fmtCep(cepIn.value);
      const linha = [end?.logradouro, numIn.value.trim(), end?.bairro, end ? `${end.localidade}/${end.uf}` : ""].filter(Boolean).join(", ");
      return `Entrega pelos Correios${o ? ` (${o.nome}, ${prazoTxt(o.prazo)} depois de postado)` : ", frete a combinar"}.\nCEP ${cep || "a informar"}${linha ? `\n${linha}` : ""}`;
    },
    // o que vai pro hub junto com o pedido
    dados() {
      if (!correios()) return { modo: "retirada" };
      const o = opcoes[escolhido];
      return { modo: "correios", cep: cepIn.value.replace(/\D/g, ""), endereco: end?.logradouro || "", numero: numIn.value.trim(),
        bairro: end ? [end.bairro, `${end.localidade}/${end.uf}`].filter(Boolean).join(", ") : "",
        frete: o ? { nome: o.nome, preco: o.preco, prazo: o.prazo || 0 } : null };
    },
    // antes de finalizar: Correios precisa de CEP achado e número/endereço
    erro() {
      if (!correios()) return null;
      if (buscando) return { txt: "Espere terminar de buscar o CEP.", campo: cepIn };
      if (cepIn.value.replace(/\D/g, "").length !== 8 || cepFeito !== cepIn.value.replace(/\D/g, "")) return { txt: "Digite o CEP para a entrega pelos Correios e toque em Calcular.", campo: cepIn };
      if (!numIn.value.trim()) return { txt: end ? "Escreva o número da casa (e o complemento, se tiver)." : "Escreva o endereço completo da entrega.", campo: numIn };
      return null;
    }
  };
  // o primeiro desenho do pedido acontece depois que iniciarPedido recebe este objeto
  setTimeout(() => { trocarModo(); if (correios() && cepIn.value.length === 9) calcular(); });
  return pub;
}

/* ---------- página do pedido ---------- */
// Pedido finalizado vai direto para o hub da gráfica (Supabase) e o cliente pode enviar o comprovante.
const HUB = "https://arbebltdznrmgnqchctw.supabase.co/functions/v1";
const ULTIMO = "johen-ultimo-pedido";
let estadoPedido = { itens: [], total: 0, cupom: "" };
const lerUltimo = () => { try { const u = JSON.parse(localStorage.getItem(ULTIMO) || "null"); return u && Date.now() - u.quando < 7 * 864e5 ? u : null; } catch (e) { return null; } };
const fmtTel = d => d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d;

// sinal (50%) que o cliente paga no Pix pra começar a produção; sem bloco Pix, vale o total
// o frete dos Correios entra inteiro no sinal: a gráfica paga a etiqueta antes de postar
const sinalDe = (total, bp, frete = 0) => bp ? Math.round((total - frete) * (+bp.dataset.sinal || 100) + frete * 100) / 100 : total;
const nomeSinal = (bp, frete) => frete ? `sinal (${bp.dataset.sinal}% dos produtos + frete)` : `sinal de ${bp.dataset.sinal}%`;

function iniciarPedido() {
  const lista = $("#itens"); if (!lista) return;
  const ent = iniciarEntrega(() => render());
  function render() {
    const itens = Pedido.ler();
    const feito = lerUltimo();
    if (!itens.length && feito && $("#pedido-feito")) { mostrarFeito(feito); return; }
    if ($("#pedido-feito")) $("#pedido-feito").hidden = true;
    const tot = itens.reduce((s, x) => s + x.total, 0);
    $("#pedido-cheio").hidden = !itens.length; $("#pedido-vazio").hidden = !!itens.length;
    lista.innerHTML = itens.map(x => `
      <div class="item">
        ${x.artes ? `<div class="item-fotos">${x.artes.map(a => `<img src="${a}" alt="">`).join("")}</div>` : `<img src="${x.arte || ROOT + x.img}" alt="">`}
        <div><b>${nomeItem(x)}</b><small>${linhaItem(x)}</small>${x.artes ? "<small>Com sua arte (prévia dos dois lados)</small>" : x.arte ? "<small>Com sua arte (prévia)</small>" : ""}<button data-tirar="${x.uid}">Remover</button></div>
        <div class="valor">${brl(x.total)}</div>
      </div>`).join("");
    // cupom de Natal (NATAL5): 5% OFF em pedidos acima de R$ 40,00, liberado pelo Papai Noel na home
    const cb = $("#cupom"); let desc = 0, cupomTxt = "";
    if (cb) {
      const cod = cb.dataset.codigo, pct = +cb.dataset.pct, min = +cb.dataset.min;
      let usado = ""; try { usado = localStorage.getItem("johen-cupom") || ""; } catch (e) {}
      const inp = $("#cupom-cod"), st = $("#cupom-status"), linha = $("#cupom-linha");
      if (usado && !inp.value) inp.value = usado;
      const ok = usado.toUpperCase() === cod;
      if (ok && tot > min) {
        desc = Math.round(tot * pct) / 100;
        st.textContent = `Cupom ${cod} aplicado: ${pct}% OFF.`; st.className = "cupom-status ok";
        cupomTxt = `\nCupom ${cod} (${pct}% OFF): − ${brl(desc)}`;
      } else if (ok) {
        st.textContent = `O cupom ${cod} vale para pedidos acima de ${brl(min)}. Falta pouco: adicione mais ${brl(min - tot + 0.01)}.`; st.className = "cupom-status";
      } else if (usado) { st.textContent = "Esse cupom não existe. Confira o código."; st.className = "cupom-status erro"; }
      else { st.textContent = ""; st.className = "cupom-status"; }
      linha.hidden = !desc; $("#cupom-valor").textContent = "− " + brl(desc);
    }
    // cupom vale só sobre os produtos; o frete (quando calculado no site) entra depois
    ent.itens(itens);
    const fr = ent.frete();
    const totF = Math.round((tot - desc + (fr ? fr.preco : 0)) * 100) / 100;
    $("#pedido-total").textContent = brl(totF);
    $("#total-frete").textContent = fr ? `com ${fr.nome} (${brl(fr.preco)})` : ent.dados().modo === "correios" ? "+ frete dos Correios, combinado no WhatsApp" : "";
    estadoPedido = { itens, total: totF, frete: fr ? fr.preco : 0, cupom: desc ? $("#cupom").dataset.codigo : "" };
    // itens montados no editor com a arte já enviada pro Drive levam o código da pasta; o resto o cliente manda na conversa
    const faltaArte = itens.some(x => !x.cod);
    const bp = $("#bloco-pix");
    const sinal = sinalDe(totF, bp, fr ? fr.preco : 0);
    const msg = "Olá! Quero fazer este pedido pelo site:\n\n" + itens.map((x, n) => `${n + 1}. ${nomeItem(x)}\n   ${linhaItem(x)} — ${brl(x.total)}${x.cod ? `\n   Arte enviada pelo site: ${x.cod}` : ""}`).join("\n")
      + `${cupomTxt}${fr ? `\nFrete ${fr.nome}: ${brl(fr.preco)}` : ""}\n\nTotal: ${brl(totF)}${bp ? `\n${fr ? `Sinal (${bp.dataset.sinal}% dos produtos + frete)` : `Sinal (${bp.dataset.sinal}%)`}: ${brl(sinal)}\n\nVou pagar o sinal no Pix (recebedor ${bp.dataset.recebedor}) e mando o comprovante aqui.` : ""}\n\n${ent.texto()}\n\n${faltaArte ? (itens.some(x => x.cod) ? "Vou mandar as outras artes aqui na conversa." : "Vou mandar as artes aqui na conversa.") : "As artes já foram enviadas pelo site."}`;
    $("#enviar-pedido").href = wppLink(msg);
    if (bp) { const v = sinal; $("#pix-codigo").textContent = pixCopiaECola(bp.dataset.chave, bp.dataset.nome, bp.dataset.cidade, v); $("#pix-valor").textContent = brl(v); }
  }
  lista.addEventListener("click", e => { const b = e.target.closest("[data-tirar]"); if (b) { Pedido.tirar(b.dataset.tirar); render(); } });
  // ?cupom=NATAL5 (botão "Usar no meu pedido" do Papai Noel) já aplica o cupom
  try { const q = new URLSearchParams(location.search).get("cupom"); if (q) localStorage.setItem("johen-cupom", q.trim().toUpperCase()); } catch (e) {}
  $("#cupom-form")?.addEventListener("submit", e => { e.preventDefault(); try { localStorage.setItem("johen-cupom", $("#cupom-cod").value.trim().toUpperCase()); } catch (err) {} render(); });
  $("#copiar-pix")?.addEventListener("click", async e => {
    const alvo = $("#pix-codigo") || $("#chave-pix"); const txt = alvo.textContent.trim();
    try { await navigator.clipboard.writeText(txt); toast("Código Pix copiado. Agora cole no app do banco."); }
    catch (err) { const r = document.createRange(); r.selectNodeContents(alvo); getSelection().removeAllRanges(); getSelection().addRange(r); toast("Código selecionado, toque em Copiar"); }
  });
  // ---- finalizar pedido ----
  const form = $("#finalizar");
  const msgF = $("#f-msg");
  const erroF = (txt, campo) => { msgF.textContent = txt; msgF.className = "form-msg erro"; $$(".campo-f").forEach(c => c.classList.remove("erro")); if (campo) { campo.closest(".campo-f").classList.add("erro"); campo.focus(); } };
  try { const salvo = JSON.parse(localStorage.getItem("johen-cliente") || "null"); if (salvo && form) { form.nome.value = salvo.nome || ""; form.whatsapp.value = salvo.whatsapp || ""; } } catch (e) {}
  form?.addEventListener("input", e => { const c = e.target.closest(".campo-f"); if (c?.classList.contains("erro")) { c.classList.remove("erro"); msgF.textContent = ""; } });
  form?.whatsapp.addEventListener("input", () => { const d = form.whatsapp.value.replace(/\D/g, "").slice(0, 11); if (d.length >= 10) form.whatsapp.value = fmtTel(d); });
  form?.addEventListener("submit", async e => {
    e.preventDefault();
    const nome = form.nome.value.trim(), tel = form.whatsapp.value.replace(/\D/g, "");
    if (nome.length < 2) return erroF("Escreva seu nome.", form.nome);
    if (tel.length < 10 || tel.length > 11) return erroF("Confira o WhatsApp: DDD + número, ex.: (11) 90000-0000.", form.whatsapp);
    if (!estadoPedido.itens.length) return erroF("Seu pedido está vazio.");
    if (form.aceite && !form.aceite.checked) return erroF("Para finalizar, marque que você leu e concorda com os Termos de compra e a Política de trocas.", form.aceite);
    const eErro = ent.erro();
    if (eErro) { eErro.campo.scrollIntoView({ block: "center" }); msgF.textContent = eErro.txt; msgF.className = "form-msg erro"; eErro.campo.focus({ preventScroll: true }); return; }
    const btn = $("#f-enviar"); btn.disabled = true; btn.textContent = "Enviando…"; msgF.textContent = ""; msgF.className = "form-msg";
    try {
      const r = await fetch(HUB + "/site-pedido", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, whatsapp: tel, obs: form.obs.value.trim(), site: form.site.value, cupom: estadoPedido.cupom, entrega: ent.dados(), aceite: form.aceite?.checked ? form.aceite.value : "",
          itens: estadoPedido.itens.map(x => ({ c: x.c, id: x.id, nome: x.nome, desc: linhaItem(x), qtd: x.qtd || 1, total: x.total, cod: x.cod || "" })) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.mensagem || "Não conseguimos registrar agora.");
      const resumo = estadoPedido.itens.map(x => `• ${nomeItem(x)} — ${linhaItem(x)}`).join("\n") + "\n\n" + ent.texto();
      const ult = { numero: d.numero, total: (d.total_centavos ?? Math.round(estadoPedido.total * 100)) / 100, whatsapp: tel, nome, resumo, frete: estadoPedido.frete || 0, comArte: estadoPedido.itens.every(x => x.cod), quando: Date.now() };
      try { localStorage.setItem(ULTIMO, JSON.stringify(ult)); localStorage.setItem("johen-cliente", JSON.stringify({ nome, whatsapp: form.whatsapp.value })); localStorage.removeItem("johen-cupom"); } catch (err) {}
      Pedido.salvar([]);
      form.obs.value = "";
      mostrarFeito(ult);
      scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      erroF(`${err.message === "Failed to fetch" ? "Sem conexão." : err.message} Se preferir, envie pelo WhatsApp no link abaixo.`);
    } finally { btn.disabled = false; btn.textContent = "Finalizar pedido"; }
  });

  // ---- pedido feito: Pix, comprovante e WhatsApp ----
  function mostrarFeito(u) {
    $("#pedido-cheio").hidden = true; $("#pedido-vazio").hidden = true; $("#pedido-feito").hidden = false;
    $("#feito-num").textContent = u.numero; $("#feito-total").textContent = brl(u.total); $("#feito-wpp").textContent = fmtTel(u.whatsapp);
    const bp = $("#bloco-pix");
    const sinal = sinalDe(u.total, bp, u.frete || 0);
    if (bp) { $("#feito-pix-codigo").textContent = pixCopiaECola(bp.dataset.chave, bp.dataset.nome, bp.dataset.cidade, sinal); $("#feito-sinal").textContent = brl(sinal); $("#feito-sinal-nome").textContent = "Pague o " + nomeSinal(bp, u.frete); }
    else $("#feito-pix").hidden = true;
    $("#feito-wpp-link").href = wppLink(`Olá! Fiz o pedido nº ${u.numero} pelo site (${brl(u.total)}).\n\n${u.resumo || ""}\n\n${bp ? `Vou mandar aqui o comprovante do ${nomeSinal(bp, u.frete)} (${brl(sinal)}), pago no Pix para ${bp.dataset.recebedor}.\n\n` : ""}${u.comArte ? "As artes já foram enviadas pelo site." : "Vou mandar a arte aqui."}`);
    $("#feito-wpp-link").innerHTML = $("#feito-wpp-link").innerHTML.replace(/Mandar a arte no WhatsApp|Falar no WhatsApp/, u.comArte ? "Falar no WhatsApp" : "Mandar a arte no WhatsApp");
  }
  $("#feito-copiar")?.addEventListener("click", async () => {
    const alvo = $("#feito-pix-codigo");
    try { await navigator.clipboard.writeText(alvo.textContent.trim()); toast("Código Pix copiado. Agora cole no app do banco."); }
    catch (err) { const r = document.createRange(); r.selectNodeContents(alvo); getSelection().removeAllRanges(); getSelection().addRange(r); toast("Código selecionado, toque em Copiar"); }
  });
  $("#comp-arq")?.addEventListener("change", async e => {
    const arq = e.target.files[0]; const st = $("#comp-msg"); const u = lerUltimo();
    e.target.value = "";
    if (!arq || !u) return;
    if (arq.size > 5 * 1024 * 1024) { st.textContent = "O arquivo passa de 5 MB. Tire um print ou mande pelo WhatsApp."; st.className = "form-msg erro"; return; }
    const lab = $(".arquivo-btn"); lab.textContent = "Enviando…"; st.textContent = ""; st.className = "form-msg";
    try {
      const fd = new FormData(); fd.append("numero", u.numero); fd.append("whatsapp", u.whatsapp); fd.append("arquivo", arq);
      const r = await fetch(HUB + "/site-comprovante", { method: "POST", body: fd });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.mensagem || "Não deu para enviar agora.");
      st.textContent = "Comprovante enviado! Obrigado. A gente confere e confirma no WhatsApp."; st.className = "form-msg ok";
      lab.textContent = "Enviar outro comprovante";
    } catch (err) {
      st.textContent = `${err.message === "Failed to fetch" ? "Sem conexão." : err.message} Se preferir, mande pelo WhatsApp.`; st.className = "form-msg erro";
      lab.textContent = "Escolher comprovante";
    }
  });
  $("#feito-novo")?.addEventListener("click", () => { try { localStorage.removeItem(ULTIMO); } catch (e) {} location.href = ROOT; });
  render();
}

document.addEventListener("DOMContentLoaded", () => {
  // links para "#seção" param abaixo do cabeçalho fixo, não por baixo dele
  const topo = $(".topo");
  if (topo) { const folga = () => document.documentElement.style.scrollPaddingTop = topo.offsetHeight + 12 + "px"; folga(); addEventListener("resize", folga); }
  Pedido.contar(); iniciarMenu(); iniciarBusca(); iniciarHero(); iniciarFiltros(); iniciarProduto(); iniciarPedido();
});
