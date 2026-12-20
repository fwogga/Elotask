// Boas-vindas (comecar.html): o primeiro ecrã depois do primeiro login.
// Ecrã 1 "Já tens grupo?" → Ecrã 2 criar grupo OU aceitar convite → Ecrã 3 "Tudo pronto!".
// No fim marca as boas-vindas como feitas, para o login passar a ir direto ao Início.
import {
  temSessao,
  getUtilizadorAtual,
  getEquipas,
  getConvites,
  criarEquipa,
  convidarParaEquipa,
  responderConvite,
  escolherEquipa,
} from "../api/client.js";
import { esc, aviso } from "../comum.js";
import { marcarBoasVindasFeitas } from "../primeira-vez.js";

const $ = (seletor) => document.querySelector(seletor);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let eu = null;
let convites = [];
let opcao = null; // "criar" ou "convite"

// --- Mudar de ecrã ------------------------------------------------------------

function mostrarEcra(nome) {
  document.querySelectorAll("[data-ecra]").forEach((s) => { s.hidden = s.dataset.ecra !== nome; });
  // Traços do topo: 1.º ecrã, 2.º (criar ou convite) ou 3.º (pronto)
  const posicao = nome === "escolher" ? 0 : nome === "pronto" ? 2 : 1;
  [...$("[data-pontos]").children].forEach((traco, i) => {
    traco.className = i < posicao ? "cm-ponto--feito" : i === posicao ? "cm-ponto--atual" : "";
  });
  $(`[data-ecra="${nome}"] h1`).focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Depois de criar/aceitar, a API não devolve o id do grupo: procura-se pelo nome
async function entrarNoGrupo(nome) {
  const grupo = (await getEquipas()).find((e) => e.nome === nome);
  if (grupo) await escolherEquipa(grupo.id);
  marcarBoasVindasFeitas(eu.id);
  $("[data-nome-grupo]").textContent = nome;
  mostrarEcra("pronto");
}

// --- Ecrã 1: escolher ---------------------------------------------------------

function escolherOpcao(nova) {
  opcao = nova;
  document.querySelectorAll("[data-opcao]").forEach((b) => {
    b.setAttribute("aria-checked", String(b.dataset.opcao === nova));
  });
  const botao = $("[data-continuar]");
  botao.disabled = false;
  botao.textContent = nova === "criar" ? "Criar o grupo" : "Ver os meus convites";
}

function resumoConvites() {
  const texto = $("[data-resumo-convites]");
  const botao = $('[data-opcao="convite"]');
  if (convites === null) {
    texto.textContent = "Os convites ainda não estão disponíveis no servidor.";
    botao.disabled = true;
  } else if (!convites.length) {
    texto.textContent = "Não tens convites pendentes. Pede ao teu colega que te convide pelo teu email.";
    botao.disabled = true;
  } else {
    const primeiro = convites[0];
    texto.innerHTML = convites.length === 1
      ? `Tens 1 convite à espera: <b>${esc(primeiro.equipa)}</b>, de ${esc(primeiro.convidadoPor)}.`
      : `Tens <b>${convites.length} convites</b> à espera.`;
    escolherOpcao("convite"); // se há convite, é provavelmente isso que a pessoa quer
  }
}

// --- Ecrã 2a: criar grupo -----------------------------------------------------

async function criarGrupo(e) {
  e.preventDefault();
  const form = e.target;
  const erro = $("[data-erro-criar]");
  const nome = form.nome.value.trim();
  const emails = form.emails.value.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const invalidos = emails.filter((x) => !EMAIL.test(x));

  erro.hidden = true;
  form.nome.setAttribute("aria-invalid", String(!nome));
  if (!nome) {
    erro.textContent = "Dá um nome ao grupo.";
    erro.hidden = false;
    return form.nome.focus();
  }
  if (invalidos.length) {
    erro.textContent = `Estes emails não parecem válidos: ${invalidos.join(", ")}`;
    erro.hidden = false;
    return form.emails.focus();
  }

  const botao = form.querySelector("[type=submit]");
  botao.disabled = true;
  botao.textContent = "A criar…";
  try {
    await criarEquipa({ nome, descricao: form.descricao.value.trim() });
    // Os convites enviam-se já com o grupo escolhido; uma falha num email não estraga o resto
    const grupo = (await getEquipas()).find((g) => g.nome === nome);
    let falhados = 0;
    for (const email of emails) {
      try {
        if (grupo) await convidarParaEquipa(grupo.id, email);
      } catch {
        falhados++;
      }
    }
    if (falhados) aviso(`Não foi possível convidar ${falhados} ${falhados === 1 ? "pessoa" : "pessoas"}. Tenta outra vez em «Grupos».`);
    await entrarNoGrupo(nome);
  } catch (falha) {
    erro.textContent = falha.message;
    erro.hidden = false;
  } finally {
    botao.disabled = false;
    botao.textContent = "Criar grupo";
  }
}

// --- Ecrã 2b: aceitar convite -------------------------------------------------

function renderConvites() {
  $("[data-lista-convites]").innerHTML = convites.map((c) => `
    <li class="cartao cm-convite">
      <span class="cm-convite__sigla" aria-hidden="true">${esc(c.equipa.slice(0, 2).toUpperCase())}</span>
      <span class="cm-convite__info">
        <b>${esc(c.equipa)}</b>
        <small>Convite de ${esc(c.convidadoPor)}</small>
      </span>
      <button class="botao botao--compacto botao--secundario" type="button" data-recusar="${c.id}">Recusar</button>
      <button class="botao botao--compacto" type="button" data-aceitar="${c.id}">Aceitar</button>
    </li>`).join("") || '<li class="vazio">Já não tens convites pendentes.</li>';
}

async function tratarConvite(e) {
  const aceitar = e.target.closest("[data-aceitar]");
  const recusar = e.target.closest("[data-recusar]");
  const botao = aceitar ?? recusar;
  if (!botao) return;
  const id = Number(botao.dataset.aceitar ?? botao.dataset.recusar);
  const convite = convites.find((c) => c.id === id);
  botao.disabled = true;
  try {
    await responderConvite(id, Boolean(aceitar));
    if (aceitar) return entrarNoGrupo(convite.equipa);
    convites = convites.filter((c) => c.id !== id);
    renderConvites();
    aviso("Convite recusado.");
  } catch (falha) {
    aviso(falha.message);
    botao.disabled = false;
  }
}

// --- Arranque ----------------------------------------------------------------

async function iniciar() {
  if (!temSessao()) return location.replace("login.html");

  const [pessoa, grupos, recebidos] = await Promise.all([
    getUtilizadorAtual(),
    getEquipas().catch(() => []),
    getConvites().catch(() => null),
  ]);
  eu = pessoa;
  convites = recebidos;
  $("[data-primeiro-nome]").textContent = eu.nome.split(" ")[0];
  resumoConvites();

  // Quem já está num grupo pode saltar logo para o Início
  if (grupos.length) {
    const ja = $("[data-ja-tenho]");
    ja.innerHTML = `Já fazes parte de <b>${esc(grupos[0].nome)}</b>${grupos.length > 1 ? ` e de mais ${grupos.length - 1}` : ""}.
      <a class="link" href="dashboard.html" data-ir-inicio>Ir direto para o Início</a>`;
    ja.hidden = false;
  }

  document.querySelectorAll("[data-opcao]").forEach((b) => b.addEventListener("click", () => escolherOpcao(b.dataset.opcao)));
  $("[data-continuar]").addEventListener("click", () => {
    if (opcao === "convite") renderConvites();
    mostrarEcra(opcao);
  });
  document.querySelectorAll("[data-voltar]").forEach((b) => b.addEventListener("click", () => mostrarEcra("escolher")));
  $("[data-form-criar]").addEventListener("submit", criarGrupo);
  $("[data-lista-convites]").addEventListener("click", tratarConvite);

  // "Fazer isto depois" e "Ir direto para o Início" também contam como boas-vindas feitas
  const saltar = () => { marcarBoasVindasFeitas(eu.id); location.href = "dashboard.html"; };
  $("[data-saltar]").addEventListener("click", saltar);
  $("[data-ir-inicio]")?.addEventListener("click", (e) => { e.preventDefault(); saltar(); });

  // Os títulos recebem o foco ao mudar de ecrã (ajuda quem usa leitor de ecrã)
  document.querySelectorAll("[data-ecra] h1").forEach((h) => h.setAttribute("tabindex", "-1"));
  mostrarEcra("escolher");
}

iniciar().catch((erro) => {
  console.error(erro);
  $(".cm-pagina").insertAdjacentHTML("beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar os teus dados. Tenta novamente.</p>');
});