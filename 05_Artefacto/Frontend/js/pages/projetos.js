// Projetos (projetos.html): duas vistas na mesma página.
// - Lista: cartões dos projetos, com filtros Ativos / Concluídos / Arquivados / Todos.
// - Detalhe (projetos.html?id=N): membros, tarefas, documentos, reuniões e sugestões da IA;
//   o gestor do projeto pode editar e arquivar.
import {
  getProjetos,
  getProjeto,
  getUtilizadores,
  getTarefas,
  getDocumentos,
  getReunioes,
  usarApi,
  getSugestoes,
  gerarSugestoes,
  responderSugestao,
  conversaCom,
  getUtilizadorAtual,
  getEquipas,
  criarProjeto,
  editarProjeto,
  arquivarProjeto,
} from "../api/client.js";
import {
  cartaoProjeto, ESTADOS_PROJETO, esc, dataCurta, dataCompleta, intervalo, extensao, icone, avatar, porId,
  abrirFormulario, aviso, confirmar, carregando, estaAtrasada, chaveDia,
} from "../comum.js";

const ESTADOS_TAREFA = {
  por_fazer: { rotulo: "Por fazer", classe: "aviso" },
  em_progresso: { rotulo: "Em progresso", classe: "aviso" },
  concluida: { rotulo: "Concluída", classe: "sucesso" },
};

const vazio = (texto) => `<li class="vazio">${texto}</li>`;

// --- Lista ----------------------------------------------------------------

const FILTROS = {
  ativos: (p) => !p.arquivado && p.estado !== "concluido",
  concluidos: (p) => !p.arquivado && p.estado === "concluido",
  arquivados: (p) => p.arquivado,
  todos: () => true,
};

async function mostrarLista() {
  document.querySelector('[data-vista="lista"]').hidden = false;
  const lista = document.querySelector("[data-lista-projetos]");
  lista.innerHTML = carregando("A carregar projetos…");
  const projetos = await getProjetos();
  let filtro = "ativos";

  const desenhar = () => {
    const visiveis = projetos.filter(FILTROS[filtro]);
    lista.innerHTML = visiveis.length ? visiveis.map(cartaoProjeto).join("") : vazio("Não há projetos nesta lista.");
    for (const b of document.querySelectorAll("[data-filtro]")) b.setAttribute("aria-pressed", String(b.dataset.filtro === filtro));
  };
  desenhar();

  document.querySelector(".filtros-projetos").addEventListener("click", (e) => {
    const botao = e.target.closest("[data-filtro]");
    if (!botao) return;
    filtro = botao.dataset.filtro;
    desenhar();
  });

  document.querySelector("[data-novo-projeto]").addEventListener("click", async () => {
    const criado = await formularioProjeto();
    if (criado) {
      aviso(`Projeto «${criado.nome}» criado.`);
      location.href = criado.id ? `projetos.html?id=${criado.id}` : "projetos.html";
    }
  });
}

// Criar (sem projeto) ou editar (com projeto)
async function formularioProjeto(projeto = null) {
  const hoje = chaveDia(new Date());
  const campos = [
    { nome: "nome", rotulo: "Nome do projeto", valor: projeto?.nome ?? "", obrigatorio: true, ajuda: projeto ? "" : "Ex.: Trabalho prático de Sistemas Distribuídos" },
    { nome: "descricao", rotulo: "Descrição", tipo: "textarea", valor: projeto?.descricao ?? "" },
    { nome: "inicio", rotulo: "Data de início", tipo: "date", valor: projeto?.inicio?.slice(0, 10) ?? hoje, obrigatorio: true },
    { nome: "fim", rotulo: "Prazo de entrega", tipo: "date", valor: projeto?.fim?.slice(0, 10) ?? "", obrigatorio: true },
  ];
  if (projeto) {
    campos.push({ nome: "estado", rotulo: "Estado", tipo: "select", valor: projeto.estado, obrigatorio: true,
      opcoes: Object.entries(ESTADOS_PROJETO).map(([v, e]) => [v, e.rotulo]) });
  } else {
    const equipas = await getEquipas();
    campos.splice(2, 0, { nome: "equipaId", rotulo: "Grupo", tipo: "select", obrigatorio: true,
      valor: (equipas.find((e) => e.ultima) ?? equipas[0])?.id ?? "",
      opcoes: [["", "Escolhe o grupo…"], ...equipas.map((e) => [e.id, e.nome])],
      ajuda: "Os membros do grupo passam a fazer parte do projeto." });
  }
  return abrirFormulario({
    titulo: projeto ? "Editar projeto" : "Novo projeto académico",
    rotuloBotao: projeto ? "Guardar" : "Criar projeto",
    campos,
    validar: (d) => (d.inicio && d.fim && d.fim < d.inicio ? { fim: "A entrega não pode ser antes do início." } : null),
    enviar: (d) => (projeto ? editarProjeto(projeto.id, d).then(() => d) : criarProjeto({ ...d, equipaId: Number(d.equipaId) })),
  });
}

// --- Detalhe --------------------------------------------------------------

// Botão de mensagem ao lado de cada membro: abre (ou cria) a conversa com essa pessoa
document.addEventListener("click", async (e) => {
  const botao = e.target.closest("[data-conversar]");
  if (botao) location.href = `mensagens.html?c=${await conversaCom(Number(botao.dataset.conversar))}`;
});

function membro(u, gestorId) {
  const coroa = u.id === gestorId
    ? `<img src="../assets/icons/crown.svg" alt="Gestor do projeto" title="Gestor do projeto" width="24" height="24">`
    : "";
  return `
    <li>
      <div class="membro">
        <a class="membro__link" href="perfil.html?id=${u.id}">
          ${avatar(u, "lg")}
          <span class="membro__texto">
            <span class="membro__nome">${esc(u.nome)}</span>
            <span class="membro__funcao">${esc(u.funcao)}</span>
          </span>
        </a>
        ${coroa}
        <button class="botao-icone membro__conversar" type="button" data-conversar="${u.id}" aria-label="Enviar mensagem a ${esc(u.nome)}" title="Enviar mensagem">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12Z"/></svg>
        </button>
      </div>
    </li>`;
}

function linhaTarefa(t, pessoas) {
  const e = ESTADOS_TAREFA[t.estado];
  const atrasada = t.estado !== "concluida" && estaAtrasada(t.prazo);
  const nomes = t.responsaveis.map((id) => pessoas.get(id)?.nome).filter(Boolean).join(", ");
  return `
    <li class="linha${atrasada ? " linha--atrasada" : ""}">
      <div class="linha__principal">
        <p class="linha__titulo"><a href="tarefas.html?tarefa=${t.id}">${esc(t.titulo)}</a></p>
        <p class="linha__meta">${esc(nomes || "Sem responsável")} · ${atrasada ? "atrasada desde" : "até"} ${dataCurta(t.prazo)}</p>
      </div>
      <span class="etiqueta etiqueta--${e.classe}">${e.rotulo}</span>
    </li>`;
}

function linhaDocumento(d) {
  return `
    <li class="linha">
      <div class="linha__principal">
        <p class="linha__titulo">${esc(d.nome)}</p>
        <p class="linha__meta">${extensao(d.nome)} · modificado a ${dataCompleta(d.modificadoEm)}</p>
      </div>
    </li>`;
}

function linhaReuniao(r) {
  return `
    <li class="linha">
      ${icone("meeting.svg", 26)}
      <div class="linha__principal">
        <p class="linha__titulo">${esc(r.titulo)}</p>
        <p class="linha__meta">${intervalo(r.inicio, r.fim)}</p>
      </div>
      <span class="linha__meta">${r.participantes.length} participantes</span>
    </li>`;
}

function ativarSeparadores() {
  const separadores = [...document.querySelectorAll('[role="tab"]')];

  const escolher = (alvo) => {
    for (const s of separadores) {
      const ativo = s === alvo;
      s.setAttribute("aria-selected", String(ativo));
      s.tabIndex = ativo ? 0 : -1;
      document.getElementById(s.getAttribute("aria-controls")).hidden = !ativo;
    }
    alvo.focus();
  };

  for (const [i, s] of separadores.entries()) {
    s.addEventListener("click", () => escolher(s));
    // Setas esquerda/direita mudam de separador (padrão de acessibilidade para tabs)
    s.addEventListener("keydown", (e) => {
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (passo) escolher(separadores[(i + passo + separadores.length) % separadores.length]);
    });
  }
}

// --- Sugestões da IA ---------------------------------------------------------

const ESTADOS_SUGESTAO = { pendente: "aviso", aceite: "sucesso", rejeitada: "erro" };

// Só o gestor do projeto gera e responde às sugestões; os outros só as veem
let gestorDoProjeto = false;

function renderSugestoes(sugestoes) {
  document.querySelector("[data-sugestoes]").innerHTML = sugestoes.map((s, i) => `
    <li class="linha">
      <div class="linha__principal">
        <p class="linha__titulo">${esc(s.texto)}</p>
        <p class="linha__meta">${esc(s.motivo)}</p>
      </div>
      ${s.estado === "pendente" && gestorDoProjeto ? `
        <button class="botao-texto" type="button" data-sugestao="${i}" data-estado="aceite">Aceitar</button>
        <button class="botao-texto" type="button" data-sugestao="${i}" data-estado="rejeitada">Rejeitar</button>`
        : `<span class="etiqueta etiqueta--${ESTADOS_SUGESTAO[s.estado]}">${esc(s.estado)}</span>`}
    </li>`).join("") || vazio("Ainda não há sugestões. Carrega em \"Gerar sugestões\".");
}

async function ligarSugestoes(projetoId, gestor) {
  if (!(await usarApi())) return;
  gestorDoProjeto = gestor;
  document.getElementById("tab-sugestoes").hidden = false;
  document.querySelector("[data-gerar-sugestoes]").hidden = !gestor;
  let sugestoes = await getSugestoes(projetoId);
  renderSugestoes(sugestoes);

  document.querySelector("[data-gerar-sugestoes]").addEventListener("click", async () => {
    await gerarSugestoes(projetoId);
    sugestoes = await getSugestoes(projetoId);
    renderSugestoes(sugestoes);
  });
  document.querySelector("[data-sugestoes]").addEventListener("click", async (e) => {
    const botao = e.target.closest("[data-sugestao]");
    if (!botao) return;
    const s = sugestoes[botao.dataset.sugestao];
    await responderSugestao(s, botao.dataset.estado);
    s.estado = botao.dataset.estado;
    renderSugestoes(sugestoes);
  });
}

async function mostrarDetalhe(id) {
  const [projeto, pessoasLista, tarefas, documentos, reunioes] = await Promise.all([
    getProjeto(id),
    getUtilizadores(),
    getTarefas(),
    getDocumentos(),
    getReunioes(),
  ]);
  const pessoas = porId(pessoasLista);
  const membros = projeto.membros.map((m) => pessoas.get(m)).filter(Boolean);
  const estado = ESTADOS_PROJETO[projeto.estado] ?? ESTADOS_PROJETO.em_andamento;

  document.title = `${projeto.nome} · EloTask`;
  document.querySelector('[data-vista="detalhe"]').hidden = false;
  document.querySelector("[data-nome]").textContent = projeto.nome;

  const etiqueta = document.querySelector("[data-estado]");
  etiqueta.className = `etiqueta etiqueta--${estado.classe} projeto-meta__estado`;
  if (estado.classe !== "sucesso") {
    etiqueta.classList.add("etiqueta--ponto");
    etiqueta.querySelector("img").remove();
  }
  document.querySelector("[data-estado-texto]").textContent = estado.rotulo;
  if (projeto.arquivado) document.querySelector("[data-estado-texto]").textContent = `${estado.rotulo} · Arquivado`;
  document.querySelector("[data-datas]").textContent = projeto.inicio && projeto.fim
    ? `${dataCompleta(projeto.inicio)} – entrega a ${dataCompleta(projeto.fim)}`
    : "Sem datas definidas";
  const equipas = await getEquipas().catch(() => []);
  const equipa = projeto.equipa ?? equipas.find((e) => e.id === projeto.equipaId)?.nome;
  document.querySelector("[data-equipa]").textContent = equipa ?? "Sem grupo associado";

  // Atalhos para as outras páginas, já filtradas por este projeto
  const ir = { tarefas: `tarefas.html?projeto=${projeto.id}`, documentos: `documentos.html?projeto=${projeto.id}`,
    calendario: `calendario.html?projeto=${projeto.id}`, chat: "mensagens.html" };
  for (const a of document.querySelectorAll("[data-ir]")) a.href = ir[a.dataset.ir];

  document.querySelector("[data-descricao]").textContent = projeto.descricao || "Sem descrição.";
  document.querySelector("[data-bloco-objetivos]").hidden = !projeto.objetivos?.length;
  document.querySelector("[data-objetivos]").innerHTML = (projeto.objetivos ?? []).map((o) => `<li>${esc(o)}</li>`).join("");
  document.querySelector("[data-membros-resumo]").innerHTML = membros.map((u) => membro(u, projeto.gestorId)).join("");
  document.querySelector("[data-membros]").innerHTML = membros.map((u) => membro(u, projeto.gestorId)).join("");
  document.querySelector("[data-progresso]").innerHTML = `
    <div class="progresso__trilho" role="progressbar" aria-valuenow="${projeto.progresso}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso do projeto">
      <div class="progresso__barra" style="width: ${projeto.progresso}%"></div>
    </div>
    <span>${projeto.progresso}%</span>`;

  const doProjeto = (lista) => lista.filter((x) => x.projetoId === projeto.id);
  const tarefasProjeto = doProjeto(tarefas).sort((a, b) => a.prazo.localeCompare(b.prazo));
  const concluidas = tarefasProjeto.filter((t) => t.estado === "concluida").length;
  const atrasadas = tarefasProjeto.filter((t) => t.estado !== "concluida" && estaAtrasada(t.prazo)).length;
  document.querySelector("[data-progresso-numeros]").innerHTML = `
    <div><dt>Concluídas</dt><dd>${concluidas}</dd></div>
    <div><dt>Por fazer</dt><dd>${tarefasProjeto.length - concluidas}</dd></div>
    <div class="atrasadas"><dt>Atrasadas</dt><dd>${atrasadas}</dd></div>`;
  document.querySelector("[data-tarefas]").innerHTML = tarefasProjeto.length
    ? tarefasProjeto.map((t) => linhaTarefa(t, pessoas)).join("")
    : vazio("Este projeto ainda não tem tarefas.");
  document.querySelector("[data-documentos]").innerHTML = documentos === null
    ? vazio("Os documentos ainda não estão disponíveis no servidor.")
    : doProjeto(documentos).map(linhaDocumento).join("") || vazio("Sem documentos neste projeto.");
  document.querySelector("[data-reunioes]").innerHTML = doProjeto(reunioes).map(linhaReuniao).join("") || vazio("Sem reuniões neste projeto.");

  document.querySelector("[data-link-quadro]").href = `tarefas.html?projeto=${projeto.id}`;
  document.querySelector("[data-link-agendar]").href = `reunioes.html?agendar=1&projeto=${projeto.id}`;
  ativarSeparadores();

  const eu = await getUtilizadorAtual();
  const gestor = projeto.gestorId === eu.id || eu.tipo === "admin";
  ligarAcoesGestor(projeto, gestor);
  await ligarSugestoes(projeto.id, gestor);
}

function ligarAcoesGestor(projeto, gestor) {
  document.querySelector("[data-acoes-gestor]").hidden = !gestor;
  if (!gestor) return;
  const arquivar = document.querySelector("[data-arquivar-projeto]");
  arquivar.textContent = projeto.arquivado ? "Desarquivar" : "Arquivar";

  document.querySelector("[data-editar-projeto]").addEventListener("click", async () => {
    if (await formularioProjeto(projeto)) {
      aviso("Projeto atualizado.");
      location.reload();
    }
  });

  arquivar.addEventListener("click", async () => {
    const texto = projeto.arquivado
      ? "Voltar a mostrar este projeto na lista de projetos ativos?"
      : "Arquivar este projeto? Deixa de aparecer nos projetos ativos, mas nada é apagado.";
    if (!(await confirmar(texto, projeto.arquivado ? "Desarquivar" : "Arquivar"))) return;
    try {
      await arquivarProjeto(projeto.id, !projeto.arquivado);
      aviso(projeto.arquivado ? "Projeto desarquivado." : "Projeto arquivado.");
      location.reload();
    } catch (erro) {
      aviso(erro.message);
    }
  });
}

const id = new URLSearchParams(location.search).get("id");

(id ? mostrarDetalhe(id) : mostrarLista()).catch((erro) => {
  console.error(erro);
  document.querySelector(".conteudo").insertAdjacentHTML(
    "beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar o projeto. <a class="link" href="projetos.html">Ver todos os projetos</a></p>'
  );
});