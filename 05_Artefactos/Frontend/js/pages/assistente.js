// Assistente IA (assistente.html): conversa com contexto de projeto, indicador «a pensar»,
// perguntas prontas, erros explicados e limite de pedidos. A conversa fica guardada no servidor.
import { getConversaIa, perguntarIa, getProjetos } from "../api/client.js";
import { esc } from "../comum.js";

const caixa = document.querySelector("[data-mensagens]");
const form = document.querySelector("[data-form]");
const contexto = document.querySelector("[data-contexto]");
let conversaId = null;
let projetos = [];
let aPensar = false; // enquanto espera uma resposta não deixa fazer outra pergunta

// Junta uma bolha à conversa (o texto é escapado) e desce até ao fim
function adicionar(autor, texto, classe = "") {
  caixa.querySelector(".vazio")?.remove();
  caixa.insertAdjacentHTML("beforeend", `<li class="bolha${autor === "eu" ? " bolha--eu" : ""}${classe ? ` ${classe}` : ""}">${esc(texto)}</li>`);
  caixa.scrollTop = caixa.scrollHeight;
  return caixa.lastElementChild;
}

// Traduz os erros técnicos numa frase que se percebe
function mensagemDeErro(erro) {
  if (erro.status === 429 || /muitos pedidos|limite/i.test(erro.message)) {
    return "Fizeste muitas perguntas seguidas. Espera um minuto e tenta outra vez.";
  }
  if (erro.status === 503 || erro.status === 502) return "O serviço de IA está indisponível neste momento. Tenta daqui a pouco.";
  if (/failed to fetch|networkerror/i.test(erro.message)) return "Não foi possível contactar o servidor.";
  return `Não consegui responder: ${erro.message}`;
}

async function perguntar(pergunta) {
  if (!pergunta || aPensar) return;
  aPensar = true;
  adicionar("eu", pergunta);
  form.pergunta.value = "";
  const botoes = [form.querySelector("[type=submit]"), ...document.querySelectorAll(".sugestao")];
  botoes.forEach((b) => (b.disabled = true));
  const pensar = adicionar("ia", "A pensar", "bolha--a-pensar");
  try {
    const resposta = await perguntarIa(conversaId, pergunta);
    pensar.remove();
    adicionar("ia", resposta);
  } catch (erro) {
    pensar.remove();
    adicionar("ia", mensagemDeErro(erro), "bolha--erro");
  } finally {
    aPensar = false;
    botoes.forEach((b) => (b.disabled = false));
    form.pergunta.focus();
  }
}

// Cada projeto tem a sua conversa: é assim que a IA recebe as tarefas desse projeto
async function abrirConversa() {
  caixa.innerHTML = '<li class="carregando" role="status">A abrir a conversa…</li>';
  // Sem acesso aos dados do projeto (ex.: administrador que não é membro), fica a conversa geral
  const conversa = await getConversaIa(contexto.value || null).catch((erro) => {
    if (erro.status !== 404 || !contexto.value) throw erro;
    contexto.value = "";
    return getConversaIa(null);
  });
  conversaId = conversa.id;
  caixa.innerHTML = "";
  if (conversa.mensagens.length) conversa.mensagens.forEach((m) => adicionar(m.autor, m.texto));
  else caixa.innerHTML = '<li class="vazio">Pergunta sobre as tarefas, prazos ou reuniões deste projeto.</li>';
}

async function iniciar() {
  projetos = (await getProjetos().catch(() => [])).filter((p) => !p.arquivado);
  contexto.insertAdjacentHTML("beforeend", projetos.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join(""));
  // ?projeto=3 (vindo de um projeto) escolhe esse projeto; sem isso, o primeiro projeto
  const pedido = new URLSearchParams(location.search).get("projeto");
  contexto.value = pedido ?? String(projetos[0]?.id ?? "");
  await abrirConversa();
  contexto.addEventListener("change", () => abrirConversa().catch((erro) => {
    caixa.innerHTML = `<li class="erro-carregar" role="alert">${esc(mensagemDeErro(erro))}</li>`;
  }));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    perguntar(form.pergunta.value.trim());
  });
  document.querySelector("[data-sugestoes]").addEventListener("click", (e) => {
    const botao = e.target.closest(".sugestao");
    if (botao) perguntar(botao.textContent);
  });
}

iniciar().catch((erro) => {
  console.error(erro);
  caixa.innerHTML = `<li class="erro-carregar" role="alert">${esc(mensagemDeErro(erro))}</li>`;
});