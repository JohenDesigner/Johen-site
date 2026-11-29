// Johen — cálculo de frete (PAC e SEDEX) pelo Melhor Envio.
// Roda no Cloudflare Workers pra chave do Melhor Envio não ficar no site (quem abre o site não vê).
// O site chama: POST https://johen-frete.johengrafica.workers.dev/  { cep: "01310100", itens: [{ c, nome, desc, qtd }] }
//   (GET ?cep=01310100 ainda funciona e calcula um envelope pequeno)
// Resposta: { "opcoes": [ { "nome": "PAC", "preco": 21.4, "prazo": 6 }, ... ] }
// O tamanho e o peso de cada item são estimados em pacote.js e o Melhor Envio monta a caixa.
import { montar } from "./pacote.js";

const ORIGEM = "04431160"; // CEP da loja (Jardim Selma)
const SERVICOS = "1,2"; // Correios no Melhor Envio: 1 = PAC, 2 = SEDEX
// só o site da Johen pode usar (e o computador, pra testar)
const SITES = ["https://johendesigner.github.io", "http://localhost", "http://127.0.0.1"];
const GRANDE = "Esse pedido passa do tamanho ou do peso que os Correios aceitam. A gente combina a entrega no WhatsApp.";

export default {
  async fetch(req, env) {
    const origem = req.headers.get("Origin") || "";
    const liberado = SITES.some(s => origem === s || origem.startsWith(s + ":"));
    const cors = {
      "Access-Control-Allow-Origin": liberado ? origem : SITES[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type",
      "Vary": "Origin",
    };
    const json = (dados, status = 200) => new Response(JSON.stringify(dados), {
      status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (!liberado) return json({ erro: "Origem não permitida." }, 403);

    let cep = "", itens = [];
    if (req.method === "POST") {
      const txt = await req.text();
      if (txt.length > 20000) return json({ erro: "Pedido grande demais." }, 413);
      try { const d = JSON.parse(txt); cep = String(d.cep || ""); itens = Array.isArray(d.itens) ? d.itens : []; } catch (e) { return json({ erro: "Pedido inválido." }, 400); }
    } else cep = new URL(req.url).searchParams.get("cep") || "";
    cep = cep.replace(/\D/g, "");
    if (cep.length !== 8) return json({ erro: "CEP inválido." }, 400);

    const { produtos, grande } = montar(itens);
    if (grande) return json({ erro: GRANDE, grande: true }, 422);

    const base = env.MELHOR_ENVIO_SANDBOX === "1" ? "https://sandbox.melhorenvio.com.br" : "https://melhorenvio.com.br";
    let r;
    try {
      r = await fetch(base + "/api/v2/me/shipment/calculate", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "Authorization": "Bearer " + env.MELHOR_ENVIO_TOKEN,
          "User-Agent": "Johen Arte Grafica (" + (env.CONTATO || "site") + ")",
        },
        body: JSON.stringify({ from: { postal_code: ORIGEM }, to: { postal_code: cep }, products: produtos, services: SERVICOS }),
      });
    } catch (e) { return json({ erro: "Não deu pra falar com o Melhor Envio." }, 502); }
    if (!r.ok) return json({ erro: "O Melhor Envio não respondeu (" + r.status + ")." }, 502);

    const lista = await r.json();
    const servicos = Array.isArray(lista) ? lista : [];
    const opcoes = servicos
      .filter(s => !s.error && (s.custom_price || s.price))
      .map(s => ({
        nome: s.name,
        preco: Math.round(parseFloat(s.custom_price || s.price) * 100) / 100,
        prazo: s.custom_delivery_time || s.delivery_time,
      }))
      .sort((a, b) => a.preco - b.preco);
    if (!opcoes.length) {
      // serviço recusado por medida/peso é pacote grande; senão o CEP não é atendido
      const porTamanho = servicos.some(s => /dimens|peso|weight|medid|tamanho/i.test(String(s.error || "")));
      return json(porTamanho ? { erro: GRANDE, grande: true } : { erro: "Os Correios não entregam nesse CEP." }, 404);
    }
    return json({ opcoes });
  },
};
