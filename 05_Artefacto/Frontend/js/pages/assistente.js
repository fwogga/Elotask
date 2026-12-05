// Assistente IA: conversa com contexto de projeto, indicador «a pensar», erros e limite de pedidos.
import { getConversaIa, perguntarIa, getProjetos } from "../api/client.js";
import { esc } from "../comum.js";

const caixa = document.querySelector("[data-mensagens]");
const form = document.querySelector("[data-form]");
const contexto = document.querySelector("[data-contexto]");
let conversaId = null;
let projetos = [];

function adicionar(autor, texto, classe = "") {
  caixa.querySelector(".vazio")?.remove();
  caixa.insertAdjacentHTML("beforeend", `<li class="bolha${autor === "eu" ? " bolha--eu" : ""}${classe ? ` ${classe}` : ""}">${esc(texto)}</li>`);
  caixa.scrollTop = caixa.scrollHeight;
  return caixa.lastElementChild;
}

function mensagemDeErro(erro) {
  if (erro.status === 429 || /muitos pedidos|limite/i.test(erro.message)) {
    return "Fizeste muitas perguntas seguidas. Espera um minuto e tenta outra vez.";
  }
  if (erro.status === 503 || erro.status === 502) return "O serviço de IA está indisponível neste momento. Tenta daqui a pouco.";
  if (erro.message === "Failed to fetch") return "Não foi possível contactar o servidor.";
  return `Não consegui responder: ${erro.message}`;
}

// O contexto escolhido vai junto com a pergunta, para a resposta se focar nesse projeto
function comContexto(pergunta) {
  const projeto = projetos.find((p) => String(p.id) === contexto.value);
  return projeto ? `[Sobre o projeto «${projeto.nome}»] ${pergunta}` : pergunta;
}

async function perguntar(pergunta) {
  if (!pergunta) return;
  adicionar("eu", pergunta);
  form.pergunta.value = "";
  const botao = form.querySelector("[type=submit]");
  botao.disabled = true;
  const pensar = adicionar("ia", "A pensar", "bolha--a-pensar");
  try {
    const resposta = await perguntarIa(conversaId, comContexto(pergunta));
    pensar.remove();
    adicionar("ia", resposta);
  } catch (erro) {
    pensar.remove();
    adicionar("ia", mensagemDeErro(erro), "bolha--erro");
  } finally {
    botao.disabled = false;
    form.pergunta.focus();
  }
}

async function iniciar() {
  caixa.innerHTML = '<li class="carregando" role="status">A abrir a conversa…</li>';
  const [conversa, lista] = await Promise.all([getConversaIa(), getProjetos().catch(() => [])]);
  conversaId = conversa.id;
  projetos = lista.filter((p) => !p.arquivado);
  contexto.insertAdjacentHTML("beforeend", projetos.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join(""));
  const pedido = new URLSearchParams(location.search).get("projeto");
  if (pedido) contexto.value = pedido;

  caixa.innerHTML = "";
  if (conversa.mensagens.length) conversa.mensagens.forEach((m) => adicionar(m.autor, m.texto));
  else caixa.innerHTML = '<li class="vazio">Pergunta sobre os teus projetos, tarefas, prazos ou reuniões.</li>';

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
