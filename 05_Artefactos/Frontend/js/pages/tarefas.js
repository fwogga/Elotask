// Tarefas (tarefas.html): quadro Kanban com 3 colunas (Por fazer, Em progresso, Concluída).
// Arrastar um cartão muda o estado; filtros por projeto, responsável, prioridade e estado;
// barra de progresso por projeto; formulário para criar/editar com checklists.
import {
  getTarefas,
  getProjetos,
  getUtilizadores,
  criarTarefa,
  atualizarTarefa,
  apagarTarefa,
  getUtilizadorAtual,
  getChecklists,
  criarChecklist,
  criarItemChecklist,
  marcarItemChecklist,
  getMembrosProjeto,
} from "../api/client.js";
import { esc, dataCurta, estaAtrasada, chaveDia, icone, avatar, porId, aviso, confirmar, pedirDados } from "../comum.js";

const PRIORIDADES = {
  alta: { rotulo: "Alta", classe: "erro" },
  media: { rotulo: "Média", classe: "aviso" },
  baixa: { rotulo: "Baixa", classe: "sucesso" },
};

const estado = { tarefas: [], projetos: new Map(), pessoas: new Map(), editarId: null, eu: null, soLeitura: false };

// Só o gestor do projeto (quem o criou) cria, edita e apaga tarefas; os outros só mudam o estado
const gereProjeto = (projetoId) => estado.projetos.get(projetoId)?.gestorId === estado.eu?.id;
const filtros = { texto: "", projeto: "", responsavel: "", prioridade: "", estado: "" };
const ATUALIZAR_MS = 30000;

const dialogo = document.querySelector("[data-dialogo-tarefa]");
const form = document.querySelector("[data-form-tarefa]");

// --- Quadro ---------------------------------------------------------------

const atrasadaT = (t) => t.estado !== "concluida" && estaAtrasada(t.prazo);

function passaFiltros(t) {
  return (!filtros.texto || t.titulo.toLowerCase().includes(filtros.texto))
    && (!filtros.projeto || t.projetoId === Number(filtros.projeto))
    && (!filtros.responsavel || t.responsaveis.includes(Number(filtros.responsavel)))
    && (!filtros.prioridade || t.prioridade === filtros.prioridade)
    && (!filtros.estado || (filtros.estado === "atrasada" ? atrasadaT(t) : t.estado === filtros.estado));
}

function cartao(t) {
  const prioridade = PRIORIDADES[t.prioridade] ?? PRIORIDADES.media;
  const atrasada = atrasadaT(t);
  const pessoas = t.responsaveis.map((id) => avatar(estado.pessoas.get(id), "sm")).join("");

  return `
    <li class="cartao tarefa-cartao${atrasada ? " tarefa-cartao--atrasada" : ""}" draggable="true" data-id="${t.id}">
      ${atrasada ? '<span class="tarefa-cartao__alerta">Atrasada</span>' : ""}
      <h3 class="tarefa-cartao__titulo">
        <button class="tarefa-cartao__abrir" type="button" data-abrir="${t.id}">${esc(t.titulo)}</button>
      </h3>
      <p class="tarefa-cartao__projeto">${icone("folder.svg", 20)} ${esc(estado.projetos.get(t.projetoId)?.nome ?? "Sem projeto")}</p>
      <div class="tarefa-cartao__rodape">
        <span class="pilha-avatares">${pessoas}</span>
        <span class="tarefa-cartao__prazo${atrasada ? " tarefa-cartao__prazo--atrasada" : ""}">
          ${icone("calendar-plain.svg", 20)} ${dataCurta(t.prazo)}${atrasada ? '<span class="sr-only"> (atrasada)</span>' : ""}
        </span>
        <span class="etiqueta etiqueta--${prioridade.classe}">${prioridade.rotulo}</span>
      </div>
    </li>`;
}

function renderQuadro() {
  const visiveis = estado.tarefas
    .filter(passaFiltros)
    .sort((a, b) => a.prazo.localeCompare(b.prazo));

  renderProgresso();
  for (const coluna of document.querySelectorAll(".coluna")) {
    const daColuna = visiveis.filter((t) => t.estado === coluna.dataset.estado);
    coluna.querySelector("[data-contagem]").textContent = `(${daColuna.length})`;
    coluna.querySelector("[data-lista]").innerHTML = daColuna.length
      ? daColuna.map(cartao).join("")
      : '<li class="coluna__vazia">Sem tarefas. Arrasta uma para aqui.</li>';
  }
}

const ROTULOS_ESTADO = { por_fazer: "Por fazer", em_progresso: "Em progresso", concluida: "Concluída" };

// Muda logo no quadro; se o servidor recusar, volta atrás e mostra o erro
async function mudarEstado(id, novoEstado) {
  const tarefa = estado.tarefas.find((t) => t.id === id);
  if (!tarefa || tarefa.estado === novoEstado) return;
  const anterior = tarefa.estado;
  tarefa.estado = novoEstado;
  renderQuadro();
  try {
    await atualizarTarefa(id, { estado: novoEstado });
    aviso(`«${tarefa.titulo}» passou para ${ROTULOS_ESTADO[novoEstado]}.`);
  } catch (erro) {
    tarefa.estado = anterior;
    renderQuadro();
    aviso(`Não foi possível mover a tarefa: ${erro.message}`);
  }
}

// Barra de progresso de cada projeto (ou só do projeto filtrado)
function renderProgresso() {
  const caixa = document.querySelector("[data-progresso-projetos]");
  const projetos = [...estado.projetos.values()].filter((p) => !p.arquivado && (!filtros.projeto || p.id === Number(filtros.projeto)));
  caixa.innerHTML = projetos.map((p) => {
    const doProjeto = estado.tarefas.filter((t) => t.projetoId === p.id);
    if (!doProjeto.length) return "";
    const feitas = doProjeto.filter((t) => t.estado === "concluida").length;
    const atrasadas = doProjeto.filter(atrasadaT).length;
    const pct = Math.round((feitas / doProjeto.length) * 100);
    return `
      <div class="progresso-projeto">
        <p class="progresso-projeto__nome"><a href="projetos.html?id=${p.id}">${esc(p.nome)}</a></p>
        <div class="progresso">
          <div class="progresso__trilho" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso de ${esc(p.nome)}">
            <div class="progresso__barra" style="width: ${pct}%"></div>
          </div>
          <span>${pct}%</span>
        </div>
        <p class="progresso-projeto__meta">${feitas}/${doProjeto.length} concluídas${atrasadas ? ` · <strong>${atrasadas} atrasada${atrasadas > 1 ? "s" : ""}</strong>` : ""}</p>
      </div>`;
  }).join("");
}

// --- Arrastar entre colunas ------------------------------------------------

function ativarArrastar() {
  const quadro = document.querySelector(".quadro");

  quadro.addEventListener("dragstart", (e) => {
    const el = e.target.closest(".tarefa-cartao");
    if (!el) return;
    e.dataTransfer.setData("text/plain", el.dataset.id);
    e.dataTransfer.effectAllowed = "move";
    el.classList.add("tarefa-cartao--a-arrastar");
  });

  quadro.addEventListener("dragend", (e) => {
    e.target.closest(".tarefa-cartao")?.classList.remove("tarefa-cartao--a-arrastar");
    document.querySelectorAll(".coluna--alvo").forEach((c) => c.classList.remove("coluna--alvo"));
  });

  for (const coluna of document.querySelectorAll(".coluna")) {
    coluna.addEventListener("dragover", (e) => {
      e.preventDefault();
      coluna.classList.add("coluna--alvo");
    });
    coluna.addEventListener("dragleave", (e) => {
      if (!coluna.contains(e.relatedTarget)) coluna.classList.remove("coluna--alvo");
    });
    coluna.addEventListener("drop", (e) => {
      e.preventDefault();
      coluna.classList.remove("coluna--alvo");
      mudarEstado(Number(e.dataTransfer.getData("text/plain")), coluna.dataset.estado);
    });
  }
}

// --- Checklists (dentro da janela da tarefa; só com o backend) -------------

const caixaChecklists = document.querySelector("[data-checklists]");

async function renderChecklists() {
  const tarefaId = estado.editarId;
  const admin = gereProjeto(estado.tarefas.find((t) => t.id === tarefaId)?.projetoId);
  const checklists = tarefaId ? await getChecklists(tarefaId) : [];
  if (tarefaId !== estado.editarId) return;
  caixaChecklists.hidden = !checklists.length && !admin;
  if (caixaChecklists.hidden) return;

  caixaChecklists.innerHTML = `
    <p class="campo__rotulo">Checklist</p>
    ${checklists.map((c) => `
      <div class="checklist">
        <p class="checklist__titulo">${esc(c.titulo)}</p>
        ${c.itens.map((i) => `
          <label class="checklist__item">
            <input type="checkbox" data-item="${c.id}:${i.id}"${i.feito ? " checked" : ""}> ${esc(i.texto)}
          </label>`).join("")}
        ${admin ? `
          <div class="checklist__novo">
            <input type="text" data-novo-item="${c.id}" placeholder="Novo item" aria-label="Novo item em ${esc(c.titulo)}">
            <button class="botao-texto" type="button" data-adicionar-item="${c.id}">Adicionar</button>
          </div>` : ""}
      </div>`).join("")}
    ${admin ? '<button class="botao-texto" type="button" data-nova-checklist>+ Nova checklist</button>' : ""}`;
}

async function adicionarItem(checklistId) {
  const campo = caixaChecklists.querySelector(`[data-novo-item="${checklistId}"]`);
  if (!campo.value.trim()) return;
  await criarItemChecklist(estado.editarId, checklistId, campo.value.trim());
  await renderChecklists();
}

function ligarChecklists() {
  caixaChecklists.addEventListener("change", (e) => {
    const item = e.target.closest("[data-item]");
    if (!item) return;
    const [checklistId, itemId] = item.dataset.item.split(":");
    marcarItemChecklist(estado.editarId, checklistId, itemId, item.checked);
  });
  caixaChecklists.addEventListener("click", async (e) => {
    const adicionar = e.target.closest("[data-adicionar-item]");
    if (adicionar) await adicionarItem(adicionar.dataset.adicionarItem);
    if (e.target.closest("[data-nova-checklist]")) {
      const d = await pedirDados("Nova checklist", [{ nome: "titulo", rotulo: "Título" }], "Criar");
      if (!d) return;
      await criarChecklist(estado.editarId, d.titulo);
      await renderChecklists();
    }
  });
  // Enter no campo de novo item adiciona o item em vez de guardar a tarefa
  caixaChecklists.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.dataset.novoItem) return;
    e.preventDefault();
    adicionarItem(e.target.dataset.novoItem);
  });
}

// --- Formulário (criar / editar) ------------------------------------------

function preencherOpcoes() {
  const projetos = [...estado.projetos.values()];
  const pessoas = [...estado.pessoas.values()];

  const opcoesProjeto = projetos.filter((p) => gereProjeto(p.id))
    .map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join("");
  form.projetoId.innerHTML = `<option value="">Escolher projeto</option>${opcoesProjeto}`;
  document.querySelector('[data-filtro="projeto"]').insertAdjacentHTML(
    "beforeend",
    projetos.map((p) => `<option value="${p.id}">Projeto: ${esc(p.nome)}</option>`).join("")
  );
  document.querySelector('[data-filtro="responsavel"]').insertAdjacentHTML(
    "beforeend",
    pessoas.map((u) => `<option value="${u.id}">Responsável: ${esc(u.nome)}</option>`).join("")
  );
  document.querySelector("[data-responsaveis]").innerHTML = pessoas.map((u) => `
    <label class="escolha">
      <input type="checkbox" name="responsaveis" value="${u.id}">
      ${avatar(u, "sm")} ${esc(u.nome)}
    </label>`).join("");
}

function limparErros() {
  form.querySelectorAll(".campo__erro").forEach((p) => (p.textContent = ""));
  form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
}

function erro(campo, texto) {
  document.getElementById(`erro-tarefa-${campo}`).textContent = texto;
  form.querySelector(`[name="${campo === "projeto" ? "projetoId" : campo}"]`)?.setAttribute("aria-invalid", "true");
}

function abrirFormulario(tarefa = null) {
  estado.editarId = tarefa?.id ?? null;
  form.reset();
  limparErros();
  estado.soLeitura = Boolean(tarefa) && !gereProjeto(tarefa.projetoId);
  document.getElementById("dialogo-tarefa-titulo").textContent = !tarefa ? "Nova tarefa" : estado.soLeitura ? "Tarefa" : "Editar tarefa";
  form.querySelector("[data-apagar]").hidden = !tarefa || estado.soLeitura;
  for (const campo of form.querySelectorAll("input:not([data-novo-item]), select, textarea")) {
    campo.disabled = estado.soLeitura && campo.name !== "estado" && !campo.dataset.item;
  }

  if (tarefa) {
    // Uma tarefa de um projeto que não gero pode não estar na lista de projetos do formulário
    if (![...form.projetoId.options].some((o) => o.value === String(tarefa.projetoId))) {
      form.projetoId.insertAdjacentHTML("beforeend", `<option value="${tarefa.projetoId}">${esc(estado.projetos.get(tarefa.projetoId)?.nome ?? "")}</option>`);
    }
    form.titulo.value = tarefa.titulo;
    form.descricao.value = tarefa.descricao ?? "";
    form.projetoId.value = tarefa.projetoId;
    form.prazo.value = tarefa.prazo;
    form.prioridade.value = tarefa.prioridade;
    form.estado.value = tarefa.estado;
    form.querySelectorAll('[name="responsaveis"]').forEach((c) => (c.checked = tarefa.responsaveis.includes(Number(c.value))));
  } else {
    form.prazo.value = chaveDia(new Date());
    if (filtros.projeto) form.projetoId.value = filtros.projeto;
  }

  caixaChecklists.hidden = true;
  caixaChecklists.innerHTML = "";
  if (tarefa) renderChecklists();
  mostrarResponsaveis();

  dialogo.showModal();
  (estado.soLeitura ? form.estado : form.titulo).focus();
}

// Só os membros do projeto escolhido podem ser responsáveis (os já escolhidos ficam sempre visíveis)
async function mostrarResponsaveis() {
  const id = Number(form.projetoId.value);
  const membros = id ? new Set(await getMembrosProjeto(id).catch(() => [])) : null;
  if (id !== Number(form.projetoId.value)) return;
  for (const caixa of form.querySelectorAll('[name="responsaveis"]')) {
    caixa.closest(".escolha").hidden = Boolean(membros) && !membros.has(Number(caixa.value)) && !caixa.checked;
  }
}

function lerFormulario() {
  limparErros();
  const dados = {
    titulo: form.titulo.value.trim(),
    descricao: form.descricao.value.trim(),
    projetoId: Number(form.projetoId.value) || null,
    prazo: form.prazo.value,
    prioridade: form.prioridade.value,
    estado: form.estado.value,
    responsaveis: [...form.querySelectorAll('[name="responsaveis"]:checked')].map((c) => Number(c.value)),
  };

  let valido = true;
  if (!dados.titulo) { erro("titulo", "Escreve um título."); valido = false; }
  if (!dados.projetoId) { erro("projeto", "Escolhe o projeto."); valido = false; }
  if (!dados.prazo) { erro("prazo", "Escolhe a data-limite."); valido = false; }
  if (!dados.responsaveis.length) { erro("responsaveis", "Escolhe pelo menos um responsável."); valido = false; }

  if (!valido) form.querySelector('[aria-invalid="true"], .campo__erro:not(:empty)')?.closest(".campo")?.querySelector("input, select")?.focus();
  return valido ? dados : null;
}

async function guardar(e) {
  e.preventDefault();
  if (estado.soLeitura) {
    await mudarEstado(estado.editarId, form.estado.value);
    dialogo.close();
    return;
  }
  const dados = lerFormulario();
  if (!dados) return;

  const botao = form.querySelector("[type=submit]");
  botao.disabled = true;
  try {
    if (estado.editarId) {
      const atualizada = await atualizarTarefa(estado.editarId, dados);
      Object.assign(estado.tarefas.find((t) => t.id === estado.editarId), dados, atualizada);
      aviso("Tarefa atualizada.");
    } else {
      estado.tarefas.push(await criarTarefa(dados));
      aviso("Tarefa criada.");
    }
    dialogo.close();
    renderQuadro();
  } catch (erro) {
    aviso(`Não foi possível guardar: ${erro.message}`);
  } finally {
    botao.disabled = false;
  }
}

async function apagar() {
  const tarefa = estado.tarefas.find((t) => t.id === estado.editarId);
  dialogo.close();
  if (!(await confirmar(`Apagar a tarefa "${tarefa.titulo}"?`, "Apagar"))) return;
  try {
    await apagarTarefa(tarefa.id);
  } catch (erro) {
    aviso(`Não foi possível apagar: ${erro.message}`);
    return;
  }
  estado.tarefas = estado.tarefas.filter((t) => t.id !== tarefa.id);
  renderQuadro();
  aviso("Tarefa apagada.");
}

// --- Arranque -------------------------------------------------------------

function ligarEventos() {
  document.querySelector("[data-nova-tarefa]").addEventListener("click", () => abrirFormulario());
  document.querySelector(".quadro").addEventListener("click", (e) => {
    const botao = e.target.closest("[data-abrir]");
    if (botao) abrirFormulario(estado.tarefas.find((t) => t.id === Number(botao.dataset.abrir)));
  });

  form.addEventListener("submit", guardar);
  form.projetoId.addEventListener("change", mostrarResponsaveis);
  form.addEventListener("input", (e) => {
    const campo = e.target.closest(".campo");
    if (!campo) return;
    const erro = campo.querySelector(".campo__erro");
    if (erro) erro.textContent = "";
    campo.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
  });
  form.querySelector("[data-cancelar]").addEventListener("click", () => dialogo.close());
  form.querySelector("[data-apagar]").addEventListener("click", apagar);
  ligarChecklists();

  document.querySelector("[data-pesquisa]").addEventListener("submit", (e) => e.preventDefault());
  document.getElementById("pesquisa").addEventListener("input", (e) => {
    filtros.texto = e.target.value.trim().toLowerCase();
    renderQuadro();
  });
  for (const select of document.querySelectorAll("[data-filtro]")) {
    select.addEventListener("change", () => {
      filtros[select.dataset.filtro] = select.value;
      renderQuadro();
    });
  }
  ativarArrastar();
}

async function iniciar() {
  const [tarefas, projetos, pessoas, eu] = await Promise.all([getTarefas(), getProjetos(), getUtilizadores(), getUtilizadorAtual()]);
  estado.eu = eu;
  estado.tarefas = tarefas;
  estado.projetos = porId(projetos);
  estado.pessoas = porId(pessoas);

  preencherOpcoes();
  ligarEventos();
  document.querySelector("[data-nova-tarefa]").hidden = !projetos.some((p) => gereProjeto(p.id));

  // Links vindos de outras páginas: ?projeto=1 filtra, ?tarefa=3 abre a tarefa, ?nova=1 abre o formulário,
  // ?pesquisa=texto já vem pesquisado (pesquisa do Início)
  const params = new URLSearchParams(location.search);
  if (params.get("pesquisa")) {
    document.getElementById("pesquisa").value = params.get("pesquisa");
    filtros.texto = params.get("pesquisa").trim().toLowerCase();
  }
  if (params.get("projeto")) {
    filtros.projeto = params.get("projeto");
    document.querySelector('[data-filtro="projeto"]').value = filtros.projeto;
  }
  renderQuadro();
  if (params.get("tarefa")) {
    const tarefa = estado.tarefas.find((t) => t.id === Number(params.get("tarefa")));
    if (tarefa) abrirFormulario(tarefa);
  } else if (params.get("nova") && !document.querySelector("[data-nova-tarefa]").hidden) {
    abrirFormulario();
  }

  // Atualização automática (o que os colegas mudaram), sem mexer enquanto há uma janela aberta
  setInterval(async () => {
    if (document.hidden || dialogo.open || document.querySelector("dialog[open]")) return;
    estado.tarefas = await getTarefas().catch(() => estado.tarefas);
    renderQuadro();
  }, ATUALIZAR_MS);
}

iniciar().catch((erro) => {
  console.error(erro);
  document.querySelector(".conteudo").insertAdjacentHTML(
    "beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar as tarefas. Tenta novamente.</p>'
  );
});