// O meu progresso: números das minhas tarefas, gráfico de prazos, barras por projeto,
// próximas entregas e o modo foco (temporizador). Os dados vêm das tarefas e projetos;
// só o número de sessões de foco fica guardado neste navegador (localStorage).
import { getUtilizadorAtual, getTarefas, getProjetos, atualizarTarefa } from "../api/client.js";
import { esc, aviso, porId, diaRelativo, estaAtrasada, chaveDia } from "../comum.js";

const $ = (seletor) => document.querySelector(seletor);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const pct = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);
const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

let minhas = [];
let projetos = new Map();

// --- Números do topo ----------------------------------------------------------

function renderNumeros() {
  const feitas = minhas.filter((t) => t.estado === "concluida").length;
  const emProgresso = minhas.filter((t) => t.estado === "em_progresso").length;
  const porFazer = minhas.filter((t) => t.estado === "por_fazer").length;
  const atrasadas = minhas.filter((t) => t.estado !== "concluida" && estaAtrasada(t.prazo)).length;

  const cartoes = [
    { rotulo: "Concluídas", valor: `${pct(feitas, minhas.length)}%`, nota: `${feitas} de ${minhas.length} tarefas`, classe: "destaque" },
    { rotulo: "Em progresso", valor: emProgresso, nota: "a ser feitas agora" },
    { rotulo: "Por fazer", valor: porFazer, nota: "ainda não começadas" },
    { rotulo: "Atrasadas", valor: atrasadas, nota: atrasadas ? "prazo ultrapassado" : "nenhuma em atraso", classe: atrasadas ? "alerta" : "" },
  ];
  $("[data-numeros]").innerHTML = cartoes.map((c) => `
    <li class="cartao pg-numero ${c.classe ? `pg-numero--${c.classe}` : ""}">
      <span class="pg-numero__rotulo">${c.rotulo}</span>
      <span class="pg-numero__valor">${c.valor}</span>
      <span class="pg-numero__nota">${esc(c.nota)}</span>
    </li>`).join("");
}

// --- Gráfico de colunas: prazos nos próximos 14 dias ---------------------------

function renderColunas() {
  const pendentes = minhas.filter((t) => t.estado !== "concluida");
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const dias = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(hoje);
    d.setDate(hoje.getDate() + i);
    const chave = chaveDia(d);
    return { d, chave, tarefas: pendentes.filter((t) => chaveDia(t.prazo) === chave) };
  });
  // Pelo menos 3 de altura máxima, para 1 tarefa não encher a coluna toda
  const maximo = Math.max(3, ...dias.map((x) => x.tarefas.length));
  const atrasadas = pendentes.filter((t) => estaAtrasada(t.prazo)).length;

  $("[data-nota-prazos]").textContent = atrasadas ? `+ ${plural(atrasadas, "atrasada", "atrasadas")}` : "";
  $("[data-colunas]").innerHTML = dias.map(({ d, tarefas }, i) => {
    const n = tarefas.length;
    const titulo = n ? `${diaRelativo(d)}: ${tarefas.map((t) => t.titulo).join(", ")}` : `${diaRelativo(d)}: sem prazos`;
    return `
      <div class="pg-coluna ${i === 0 ? "pg-coluna--hoje" : ""}" title="${esc(titulo)}">
        <span class="pg-coluna__n">${n || ""}</span>
        <span class="pg-coluna__barra" style="height:${n ? Math.max(12, (n / maximo) * 100) : 4}%"></span>
        <span class="pg-coluna__dia">${i === 0 ? "Hoje" : DIAS_SEMANA[d.getDay()]}</span>
        <span class="pg-coluna__data">${d.getDate()}</span>
      </div>`;
  }).join("");
}

// --- Barras empilhadas por projeto --------------------------------------------

function renderBarras() {
  const porProjeto = new Map();
  for (const t of minhas) {
    const grupo = porProjeto.get(t.projetoId) ?? { concluida: 0, em_progresso: 0, por_fazer: 0 };
    grupo[t.estado] = (grupo[t.estado] ?? 0) + 1;
    porProjeto.set(t.projetoId, grupo);
  }

  $("[data-barras]").innerHTML = [...porProjeto].map(([id, c]) => {
    const total = c.concluida + c.em_progresso + c.por_fazer;
    const segmento = (n, classe, rotulo) => n
      ? `<span class="pg-segmento pg-amostra--${classe}" style="flex-grow:${n}" title="${rotulo}: ${n}">${n}</span>` : "";
    return `
      <div class="pg-barra">
        <p class="pg-barra__rotulo">
          <span>${esc(projetos.get(id)?.nome ?? "Projeto")}</span>
          <span class="pg-barra__resumo">${c.concluida} de ${total} · ${pct(c.concluida, total)}%</span>
        </p>
        <div class="pg-barra__trilho">
          ${segmento(c.concluida, "feita", "Concluídas")}${segmento(c.em_progresso, "progresso", "Em progresso")}${segmento(c.por_fazer, "fazer", "Por fazer")}
        </div>
      </div>`;
  }).join("") || '<p class="vazio">Ainda não tens tarefas atribuídas.</p>';
}

// --- Próximas entregas --------------------------------------------------------

function renderEntregas() {
  const proximas = minhas
    .filter((t) => t.estado !== "concluida")
    .sort((a, b) => a.prazo.localeCompare(b.prazo))
    .slice(0, 6);

  $("[data-entregas]").innerHTML = proximas.map((t) => {
    const atraso = estaAtrasada(t.prazo);
    return `
      <li class="pg-entrega ${atraso ? "pg-entrega--atrasada" : ""}">
        <span class="pg-entrega__ponto" aria-hidden="true"></span>
        <span class="pg-entrega__texto">
          <b>${esc(t.titulo)}</b>
          <small>${esc(projetos.get(t.projetoId)?.nome ?? "")}</small>
        </span>
        <span class="pg-entrega__quando">${atraso ? "Atrasada · " : ""}${esc(diaRelativo(t.prazo))}</span>
      </li>`;
  }).join("") || '<li class="vazio">Não tens entregas pendentes. Bom trabalho!</li>';
}

// --- Modo foco ----------------------------------------------------------------
// O tempo conta-se a partir da hora de fim (e não somando segundos), para não
// se atrasar quando o separador fica em segundo plano.

const foco = { minutos: 25, restante: 25 * 60, fim: null, intervalo: null };

const chaveSessoes = () => `elotask-foco-${chaveDia(new Date())}`;
function lerSessoes() {
  try { return Number(localStorage.getItem(chaveSessoes())) || 0; } catch { return 0; }
}
function somarSessao() {
  try { localStorage.setItem(chaveSessoes(), String(lerSessoes() + 1)); } catch { /* sem localStorage */ }
}

function desenharFoco() {
  const mm = String(Math.floor(foco.restante / 60)).padStart(2, "0");
  const ss = String(foco.restante % 60).padStart(2, "0");
  $("[data-tempo]").textContent = `${mm}:${ss}`;
  const feito = 1 - foco.restante / (foco.minutos * 60);
  $("[data-anel]").style.setProperty("--feito", `${feito * 360}deg`);
  $("[data-comecar]").textContent = foco.intervalo ? "Pausar" : foco.restante < foco.minutos * 60 ? "Continuar" : "Começar";
  $("[data-sessoes]").textContent = `${plural(lerSessoes(), "sessão", "sessões")} hoje`;
  document.title = foco.intervalo ? `${mm}:${ss} · Modo foco` : "O meu progresso · EloTask";
}

function pausar() {
  clearInterval(foco.intervalo);
  foco.intervalo = null;
}

function tique() {
  foco.restante = Math.max(0, Math.round((foco.fim - Date.now()) / 1000));
  if (foco.restante === 0) {
    pausar();
    if (foco.minutos !== 5) {
      somarSessao();
      $("[data-fim]").hidden = !$("[data-tarefa]").value;
    }
    aviso(foco.minutos === 5 ? "A pausa acabou. Vamos a isso!" : "Sessão de foco terminada. Faz uma pausa!");
  }
  desenharFoco();
}

function comecarOuPausar() {
  if (foco.intervalo) {
    pausar();
  } else {
    if (foco.restante === 0) foco.restante = foco.minutos * 60;
    foco.fim = Date.now() + foco.restante * 1000;
    foco.intervalo = setInterval(tique, 250);
    $("[data-fim]").hidden = true;
  }
  desenharFoco();
}

function escolherDuracao(minutos) {
  pausar();
  foco.minutos = minutos;
  foco.restante = minutos * 60;
  document.querySelectorAll("[data-minutos]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.minutos) === minutos)));
  desenharFoco();
}

function preencherTarefas() {
  const pendentes = minhas.filter((t) => t.estado !== "concluida").sort((a, b) => a.prazo.localeCompare(b.prazo));
  $("[data-tarefa]").innerHTML = '<option value="">Sem tarefa escolhida</option>'
    + pendentes.map((t) => `<option value="${t.id}">${esc(t.titulo)} · ${esc(projetos.get(t.projetoId)?.nome ?? "")}</option>`).join("");
  if (pendentes.length) $("[data-tarefa]").value = String(pendentes[0].id);
}

async function concluirTarefa() {
  const id = Number($("[data-tarefa]").value);
  if (!id) return;
  try {
    await atualizarTarefa(id, { estado: "concluida" });
    minhas = minhas.map((t) => (t.id === id ? { ...t, estado: "concluida" } : t));
    aviso("Tarefa concluída. Boa!");
    $("[data-fim]").hidden = true;
    renderTudo();
  } catch (erro) {
    aviso(erro.message);
  }
}

function ligarFoco() {
  document.querySelectorAll("[data-minutos]").forEach((b) => b.addEventListener("click", () => escolherDuracao(Number(b.dataset.minutos))));
  $("[data-comecar]").addEventListener("click", comecarOuPausar);
  $("[data-repor]").addEventListener("click", () => escolherDuracao(foco.minutos));
  $("[data-concluir]").addEventListener("click", concluirTarefa);
  // Ao voltar ao separador, atualiza logo o relógio
  document.addEventListener("visibilitychange", () => { if (foco.intervalo) tique(); });
  desenharFoco();
}

// --- Arranque -----------------------------------------------------------------

function renderTudo() {
  renderNumeros();
  renderColunas();
  renderBarras();
  renderEntregas();
  preencherTarefas();
}

async function iniciar() {
  const [eu, tarefas, listaProjetos] = await Promise.all([getUtilizadorAtual(), getTarefas(), getProjetos()]);
  projetos = porId(listaProjetos);
  // Como no Início: as tarefas atribuídas a mim; sem nenhuma, as dos meus projetos
  const atribuidas = tarefas.filter((t) => t.responsaveis?.includes(eu.id));
  minhas = atribuidas.length ? atribuidas : tarefas;
  renderTudo();
  ligarFoco();
}

iniciar().catch((erro) => {
  console.error(erro);
  $(".conteudo").insertAdjacentHTML("beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar o teu progresso. Tenta novamente.</p>');
});