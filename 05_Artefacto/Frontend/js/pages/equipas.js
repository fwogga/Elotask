// Equipas: escolher equipa, convites recebidos, criar e gerir (membros, convites enviados, editar).
import {
  getUtilizadorAtual,
  getEquipas,
  getConvites,
  getConvitesEnviados,
  escolherEquipa,
  responderConvite,
  convidarParaEquipa,
  cancelarConvite,
  criarEquipa,
  editarEquipa,
  getMembrosEquipa,
  removerMembroEquipa,
  conversaCom,
  tempoReal,
} from "../api/client.js";
import { esc, iniciais, aviso, confirmar, linkPerfil, abrirFormulario, carregando, sair, dataCurta } from "../comum.js";

const $ = (seletor) => document.querySelector(seletor);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ATUALIZAR_MS = 30000;

let equipas = [];
let eu = null;

// "Equipa EloTask" → "EE"   |   "Investigação" → "IN"
function sigla(nome) {
  const palavras = nome.split(" ").filter(Boolean);
  const letras = palavras.length > 1 ? palavras[0][0] + palavras[1][0] : nome.slice(0, 2);
  return letras.toUpperCase();
}

// --- Desenhar ---------------------------------------------------------------

function renderEquipas() {
  $("[data-total]").textContent = `· ${plural(equipas.length, "equipa", "equipas")}`;
  $("[data-equipas]").innerHTML = equipas.map((e) => `
    <li class="cartao eq-item">
      <span class="eq-avatar eq-avatar--${esc(e.cor)}" aria-hidden="true">${esc(sigla(e.nome))}</span>
      <div class="eq-info">
        <p class="eq-nome">${esc(e.nome)}${e.criadorId === eu.id ? '<span class="eq-responsavel">Responsável</span>' : ` <span class="eq-papel">${esc(e.papel)}</span>`}</p>
        <p class="eq-dados">${plural(e.membros, "membro", "membros")}${e.projetos == null ? "" : ` · ${plural(e.projetos, "projeto", "projetos")}`}</p>
      </div>
      ${e.ultima ? '<span class="eq-ultima">Última utilizada</span>' : ""}
      <button class="botao botao--compacto botao--secundario eq-btn" type="button" data-gerir="${e.id}">${e.responsavel ? "Gerir" : "Ver"}</button>
      <button class="botao botao--compacto eq-btn" type="button" data-entrar="${e.id}"
              aria-label="Entrar na ${esc(e.nome)}">Entrar</button>
    </li>`).join("") || '<li class="vazio">Ainda não faz parte de nenhuma equipa. Crie uma ou aceite um convite.</li>';
}

function renderConvites(convites) {
  const caixa = $("[data-convites]");
  if (convites === null) {
    caixa.innerHTML = `
      <h2 class="eq-bloco__titulo">Convites recebidos</h2>
      <p class="eq-indisponivel">Os convites ainda não estão disponíveis no servidor.</p>`;
    return;
  }
  if (!convites.length) {
    caixa.innerHTML = `
      <h2 class="eq-bloco__titulo">Convites recebidos</h2>
      <p class="eq-bloco__texto">Não tem convites pendentes.</p>`;
    return;
  }
  caixa.innerHTML = `
    <span class="eq-pendente">${plural(convites.length, "convite pendente", "convites pendentes")}</span>
    ${convites.map((c) => `
      <div class="eq-convite">
        <p class="eq-convite__equipa">${esc(c.equipa)}</p>
        <p class="eq-bloco__texto">${esc(c.convidadoPor)} convidou-o para esta equipa.</p>
        <div class="eq-convite__botoes">
          <button class="botao botao--compacto eq-btn" type="button" data-aceitar="${c.id}">Aceitar</button>
          <button class="botao botao--compacto botao--secundario eq-btn" type="button" data-recusar="${c.id}">Recusar</button>
        </div>
      </div>`).join("")}`;
}

async function carregar() {
  const [lista, convites] = await Promise.all([getEquipas(), getConvites().catch(() => null)]);
  equipas = lista;
  renderEquipas();
  renderConvites(convites);
}

// --- Gerir uma equipa ---------------------------------------------------------

function htmlMembros(equipa, membros) {
  return membros.map((m) => `
    <li>
      ${linkPerfil(m)}
      <span class="eq-papel">${m.id === equipa.criadorId ? "Responsável" : esc(m.funcao)}</span>
      ${m.id === eu.id ? "" : `<button class="botao-texto" type="button" data-conversar="${m.id}">Mensagem</button>`}
      ${equipa.responsavel && m.id !== eu.id && m.id !== equipa.criadorId
        ? `<button class="botao-texto eq-remover" type="button" data-remover="${m.id}" data-nome="${esc(m.nome)}">Remover</button>` : ""}
    </li>`).join("") || '<li class="vazio">Esta equipa ainda não tem membros.</li>';
}

function htmlEnviados(enviados) {
  if (enviados === null) return '<p class="eq-indisponivel">Os convites ainda não estão disponíveis no servidor.</p>';
  if (!enviados.length) return '<p class="eq-indisponivel">Nenhum convite pendente.</p>';
  return `<ul class="eq-enviados">${enviados.map((c) => `
    <li>
      <span>${esc(c.email)}</span>
      <span class="eq-papel">${c.criadoEm ? `enviado ${dataCurta(c.criadoEm)}` : "pendente"}</span>
      <button class="botao-texto" type="button" data-cancelar-convite="${c.id}">Cancelar</button>
    </li>`).join("")}</ul>`;
}

async function gerirEquipa(id) {
  const equipa = equipas.find((e) => e.id === id);
  const dialogo = document.createElement("dialog");
  dialogo.className = "dialogo dialogo--medio";
  dialogo.innerHTML = `
    <div>
      <h2 class="dialogo__titulo" data-titulo>${esc(equipa.nome)}</h2>
      <p class="eq-gerir__descricao" data-descricao>${esc(equipa.descricao || "Sem descrição.")}</p>
      ${equipa.responsavel ? '<button class="botao-texto" type="button" data-editar>Editar nome e descrição</button>' : ""}

      <section class="eq-gerir__seccao">
        <h3>Membros</h3>
        <ul class="eq-membros" data-membros>${carregando()}</ul>
      </section>

      ${equipa.responsavel ? `
      <section class="eq-gerir__seccao">
        <h3>Convidar colegas</h3>
        <form class="eq-convidar" data-convidar novalidate>
          <label class="sr-only" for="email-convite">Email do colega</label>
          <input class="eq-campo" id="email-convite" name="email" type="email" placeholder="colega@universidade.pt" autocomplete="off">
          <button class="botao botao--compacto eq-btn" type="submit">Convidar</button>
        </form>
        <p class="eq-msg" data-msg-convite role="status"></p>
        <h3 class="eq-gerir__seccao">Convites enviados</h3>
        <div data-enviados>${carregando()}</div>
      </section>` : ""}

      <div class="dialogo__acoes">
        <button class="botao botao--secundario" type="button" data-fechar>Fechar</button>
      </div>
    </div>`;
  document.body.append(dialogo);
  dialogo.addEventListener("close", () => { dialogo.remove(); carregar(); });
  dialogo.showModal();

  const desenharMembros = async () => {
    dialogo.querySelector("[data-membros]").innerHTML = htmlMembros(equipa, await getMembrosEquipa(id));
  };
  const desenharEnviados = async () => {
    const zona = dialogo.querySelector("[data-enviados]");
    if (zona) zona.innerHTML = htmlEnviados(await getConvitesEnviados(id).catch(() => null));
  };
  desenharMembros();
  desenharEnviados();

  const msg = dialogo.querySelector("[data-msg-convite]");
  const mostrarMsg = (texto, erro = false) => {
    msg.textContent = texto;
    msg.classList.toggle("eq-msg--erro", erro);
  };

  dialogo.querySelector("[data-convidar]")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim().toLowerCase();
    if (!EMAIL.test(email)) return mostrarMsg("Indique um email válido.", true);
    const botao = e.target.querySelector("button");
    botao.disabled = true;
    try {
      await convidarParaEquipa(id, email);
      e.target.reset();
      mostrarMsg(`Convite enviado para ${email}.`);
      await desenharEnviados();
    } catch (erro) {
      mostrarMsg(erro.message, true);
    } finally {
      botao.disabled = false;
    }
  });

  dialogo.addEventListener("click", async (e) => {
    if (e.target.closest("[data-fechar]")) return dialogo.close();

    const conversar = e.target.closest("[data-conversar]");
    if (conversar) location.href = `mensagens.html?c=${await conversaCom(Number(conversar.dataset.conversar))}`;

    const remover = e.target.closest("[data-remover]");
    if (remover) {
      if (!(await confirmar(`Remover ${remover.dataset.nome} da equipa?`, "Remover"))) return;
      try {
        await removerMembroEquipa(id, Number(remover.dataset.remover));
        aviso(`${remover.dataset.nome} foi removido da equipa.`);
        await desenharMembros();
      } catch (erro) {
        aviso(erro.message);
      }
    }

    const cancelar = e.target.closest("[data-cancelar-convite]");
    if (cancelar) {
      try {
        await cancelarConvite(Number(cancelar.dataset.cancelarConvite));
        aviso("Convite cancelado.");
        await desenharEnviados();
      } catch (erro) {
        aviso(erro.message);
      }
    }

    if (e.target.closest("[data-editar]")) {
      const dados = await abrirFormulario({
        titulo: "Editar equipa",
        campos: [
          { nome: "nome", rotulo: "Nome da equipa", valor: equipa.nome, obrigatorio: true },
          { nome: "descricao", rotulo: "Descrição", tipo: "textarea", valor: equipa.descricao },
        ],
        enviar: (d) => editarEquipa(id, d).then(() => d),
      });
      if (dados) {
        Object.assign(equipa, dados);
        dialogo.querySelector("[data-titulo]").textContent = dados.nome;
        dialogo.querySelector("[data-descricao]").textContent = dados.descricao || "Sem descrição.";
        aviso("Equipa atualizada.");
      }
    }
  });
}

// --- Ações ------------------------------------------------------------------

async function tratarConvite(id, aceitar) {
  try {
    await responderConvite(id, aceitar);
    aviso(aceitar ? "Convite aceite. Já faz parte da equipa." : "Convite recusado.");
  } catch (erro) {
    aviso(erro.message);
  }
  await carregar();
}

async function novaEquipa() {
  const equipa = await abrirFormulario({
    titulo: "Criar equipa",
    rotuloBotao: "Criar",
    campos: [
      { nome: "nome", rotulo: "Nome da equipa", obrigatorio: true, ajuda: "Ex.: Grupo 09 · Sistemas Distribuídos" },
      { nome: "descricao", rotulo: "Descrição", tipo: "textarea" },
    ],
    validar: (d) => (d.nome.length > 100 ? { nome: "Máximo de 100 caracteres." } : null),
    enviar: criarEquipa,
  });
  if (equipa) {
    aviso(`Equipa «${equipa.nome}» criada. Já pode convidar colegas em «Gerir».`);
    await carregar();
  }
}

// --- Arranque ---------------------------------------------------------------

async function iniciar() {
  eu = await getUtilizadorAtual();
  $("[data-nome]").textContent = eu.nome;
  $("[data-iniciais]").textContent = iniciais(eu.nome);
  $("[data-equipas]").innerHTML = carregando("A carregar equipas…");
  await carregar();

  const pedida = Number(new URLSearchParams(location.search).get("id"));
  if (equipas.some((e) => e.id === pedida)) gerirEquipa(pedida);

  $("[data-equipas]").addEventListener("click", async (e) => {
    const gerir = e.target.closest("[data-gerir]");
    if (gerir) return gerirEquipa(Number(gerir.dataset.gerir));
    const botao = e.target.closest("[data-entrar]");
    if (!botao) return;
    await escolherEquipa(Number(botao.dataset.entrar));
    location.href = "dashboard.html";
  });

  $("[data-convites]").addEventListener("click", (e) => {
    const aceitar = e.target.closest("[data-aceitar]");
    const recusar = e.target.closest("[data-recusar]");
    if (aceitar) tratarConvite(Number(aceitar.dataset.aceitar), true);
    if (recusar) tratarConvite(Number(recusar.dataset.recusar), false);
  });

  $("[data-criar]").addEventListener("click", novaEquipa);
  $("[data-sair]").addEventListener("click", sair);

  // Atualização automática: convites novos em tempo real e a lista a cada 30 s
  tempoReal().then((socket) => socket?.on("convite:novo", () => carregar())).catch(() => {});
  setInterval(() => {
    if (!document.hidden && !document.querySelector("dialog[open]")) carregar().catch(() => {});
  }, ATUALIZAR_MS);
}

iniciar().catch((erro) => {
  console.error(erro);
  $("main").insertAdjacentHTML(
    "beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar os dados. Tente novamente.</p>'
  );
});
