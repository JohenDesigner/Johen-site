// Estima tamanho (cm) e peso (kg) de cada item do pedido pro Melhor Envio montar a caixa.
// São médias de gráfica (com embalagem), não medidas exatas: o Johen confere o frete no Hub antes de fechar.
// Limites dos Correios: até 30 kg, cada lado até 100 cm e a soma dos 3 lados até 200 cm.

const num = v => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : 0; };
// "1000 un." / "500 unidades" na descrição → 1000; sem número → padrão
const unidades = (txt, padrao) => { const m = String(txt).match(/(\d[\d.]*)\s*(un|unid|cart|folha|pe[çc]a)/i); return m ? num(m[1].replace(/\./g, "")) : padrao; };
// "100 × 60 cm" / "100x60" → [100, 60]
const medida = txt => { const m = String(txt).match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i); return m ? [num(m[1]), num(m[2])] : null; };
const gramatura = txt => { const m = String(txt).match(/(\d{2,3})\s*g\b/i); return m ? num(m[1]) : 0; };
const arred = (v, casas = 3) => Math.round(v * 10 ** casas) / 10 ** casas;
const caixa = (largura, comprimento, altura, peso, quantidade = 1) => ({
  width: Math.max(1, Math.ceil(largura)), length: Math.max(1, Math.ceil(comprimento)), height: Math.max(1, Math.ceil(altura)),
  weight: Math.max(0.05, arred(peso)), quantity: Math.max(1, Math.round(quantidade)),
});

export function estimar(item) {
  const c = String(item.c || ""), nome = String(item.nome || ""), desc = String(item.desc || ""), txt = nome + " " + desc;
  const qtd = Math.max(1, Math.min(1000, Math.round(num(item.qtd) || 1)));

  if (c === "cartoes") {
    // cartão 9 × 5 cm em couché ~250 g/m²: cerca de 1,2 g cada; pacote de 100 com ~2,5 cm de altura
    const n = unidades(desc, 100) * qtd, pacotes = Math.max(1, Math.ceil(n / 100));
    return [caixa(10, 6, 2.5, 0.13, pacotes)];
  }
  if (c === "panfletos") {
    const m = medida(txt) || [15, 21], g = gramatura(txt) || 115, n = unidades(desc, 100) * qtd;
    const pacotes = Math.max(1, Math.ceil(n / 100)); // 100 folhas por pacote (~1 cm a cada 100 folhas de 90–150 g)
    return [caixa(m[0] + 1, m[1] + 1, 1 + g / 150, m[0] * m[1] / 1e4 * g / 1000 * 100 + 0.02, pacotes)];
  }
  if (c === "banners") {
    const m = medida(txt) || [100, 60];
    const area = m[0] * m[1] / 1e4;
    if (/placa|ps\b|pvc|acm/i.test(nome)) {
      // placa rígida não enrola: vai inteira, ~2 kg/m² + proteção
      return [caixa(m[0] + 2, m[1] + 2, 2, area * 2.2 + 0.2, qtd)];
    }
    // lona enrolada num tubo do tamanho do lado menor (+ madeira nas pontas, se tiver)
    const menor = Math.min(m[0], m[1]), madeira = /madeira|bast[ãa]o/i.test(txt) ? 0.25 : 0;
    return [caixa(menor + 5, 10, 10, area * 0.55 + madeira + 0.1, qtd)];
  }
  if (c === "adesivos") {
    const m = medida(desc);
    if (m && m[0] * m[1] > 30 * 42) { // vinil grande: enrolado
      const menor = Math.min(m[0], m[1]);
      return [caixa(menor + 5, 8, 8, m[0] * m[1] / 1e4 * 0.3 + 0.1, qtd)];
    }
    // cartelas e adesivos pequenos: um envelope A4 só (~15 g por cartela)
    return [caixa(32, 24, 1 + Math.floor(qtd / 50), 0.05 + 0.015 * qtd)];
  }
  if (c === "camisetas") return [caixa(30, 25, 3, 0.22, qtd)];
  if (c === "canecas") {
    if (/garrafa|squeeze|1,2|academia/i.test(nome)) return [caixa(30, 10, 10, 0.5, qtd)];
    if (/copo|t[ée]rmic|long drink|ta[çc]a/i.test(nome)) return [caixa(22, 11, 11, 0.4, qtd)];
    return [caixa(13, 13, 11, 0.45, qtd)]; // caneca na caixinha + plástico bolha
  }
  return [caixa(25, 18, 4, 0.3, qtd)]; // outros: pacote médio
}

// itens do pedido → produtos pro Melhor Envio; "grande" = algum volume passa do limite dos Correios
export function montar(itens) {
  const produtos = [];
  for (const [i, it] of (Array.isArray(itens) ? itens.slice(0, 30) : []).entries()) {
    for (const p of estimar(it)) produtos.push({ id: String(i + 1), ...p, insurance_value: 0 });
  }
  if (!produtos.length) produtos.push({ id: "1", ...caixa(25, 18, 2, 0.3), insurance_value: 0 });
  const grande = produtos.some(p => Math.max(p.width, p.length, p.height) > 100 || p.width + p.length + p.height > 200 || p.weight > 30);
  const peso = produtos.reduce((s, p) => s + p.weight * p.quantity, 0);
  return { produtos, grande: grande || peso > 30, peso: arred(peso, 2) };
}
