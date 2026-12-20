// Início do estudante: contexto académico, resumo das tarefas, prazos, reuniões e notificações.
import {
  getUtilizadorAtual,
  getProjetos,
  getTarefas,
  getProximasReunioes,
  getNotificacoes,
  getEquipas,
} from "../api/client.js";
import {
  cartaoProjeto, esc, diaRelativo, intervalo, icone, porId, estaAtrasada, hora, linkNotificacao, aviso,
} from "../comum.js";

const PRIORIDADES = {
  alta: { rotulo: "Alta", classe: "erro", cor: "vermelho", icone: "task-edit.svg" },
  media: { rotulo: "Média", classe: "aviso", cor: "laranja", icone: "task-chat.svg" },
  baixa: { rotulo: "Baixa", classe: "sucesso", cor: "primaria", icone: "task-code.svg" },
};

const ATALHOS = [
  { rotulo: "Nova tarefa", pagina: "tarefas.html?nova=1", icone: "plus-roxo.svg" },
  { rotulo: "Marcar reunião", pagina: "reunioes.html?agendar=1", icone: "meeting.svg" },
  { rotulo: "Carregar documento", pagina: "documentos.html?carregar=1", icone: "paperclip.svg" },
  { rotulo: "Conversar com o grupo", pagina: "mensagens.html", icone: "users.svg" },
  { rotulo: "Perguntar à IA", pagina: "assistente.html", icone: "target.svg" },
];

function renderAtalhos() {
  return ATALHOS.map((a) => `<a class="atalho" href="${a.pagina}">${icone(a.icone, 20)} ${a.rotulo}</a>`).join("");
}

function renderEstatisticas(r) {
  const itens = [
    { rotulo: "Projetos ativos", valor: r.projetosAtivos, icone: "stat-projetos.svg", cor: "menta" },
    { rotulo: "Por fazer", valor: r.pendentes, icone: "stat-tarefas.svg", cor: "" },
    { rotulo: "Atrasadas", valor: r.atrasadas, icone: "clock.svg", cor: "coral", alerta: r.atrasadas > 0 },
    { rotulo: "Concluídas", valor: r.concluidas, icone: "calendar-check.svg", cor: "menta" },
  ];

  return itens.map((e) => `
    <li class="cartao estatistica${e.alerta ? " estatistica--alerta" : ""}">
      <span class="icone-bloco${e.cor ? ` icone-bloco--${e.cor}` : ""}">${icone(e.icone, 28)}</span>
      <div>
        <p class="estatistica__rotulo">${e.rotulo}</p>
        <p class="estatistica__valor">${esc(e.valor)}</p>
      </div>
    </li>`).join("");
}

function renderPrazos(tarefas, projetos) {
  if (!tarefas.length) return '<li class="vazio">Não tens tarefas por fazer. 🎉</li>';

  return tarefas.map((t) => {
    const p = PRIORIDADES[t.prioridade] ?? PRIORIDADES.media;
    const atrasada = estaAtrasada(t.prazo);
    return `
    <li>
      <a class="tarefa${atrasada ? " tarefa--atrasada" : ""}" href="tarefas.html?tarefa=${t.id}">
        <span class="icone-bloco icone-bloco--${p.cor}">${icone(p.icone, 22)}</span>
        <div class="tarefa__texto">
          <p class="tarefa__titulo">${esc(t.titulo)}</p>
          <p class="tarefa__projeto">${esc(projetos.get(t.projetoId)?.nome ?? "")}</p>
        </div>
        ${atrasada ? '<span class="etiqueta etiqueta--erro">Atrasada</span>' : `<span class="etiqueta etiqueta--${p.classe}">${p.rotulo}</span>`}
        <p class="tarefa__prazo">${diaRelativo(t.prazo)}</p>
      </a>
    </li>`;
  }).join("");
}

function renderReunioes(reunioes) {
  if (!reunioes.length) return '<li class="vazio">Sem reuniões marcadas.</li>';

  return reunioes.map((r) => `
    <li>
      <a class="reuniao" href="reunioes.html?id=${r.id}">
        <span class="icone-bloco">${icone("meeting.svg", 26)}</span>
        <div class="reuniao__texto">
          <p class="reuniao__titulo">${esc(r.titulo)}</p>
          <p class="reuniao__quando">${intervalo(r.inicio, r.fim)}</p>
        </div>
        ${icone("chevron-right.svg", 18)}
      </a>
    </li>`).join("");
}

function renderNotificacoes(notificacoes) {
  if (!notificacoes.length) return '<li class="vazio">Não tens notificações.</li>';

  return notificacoes.map((n) => {
    const texto = `
      <p class="notificacao__titulo">${esc(n.titulo)}${n.lida ? "" : '<span class="ponto-novo" aria-label="por ler"></span>'}</p>
      <p class="notificacao__mensagem">${esc(n.mensagem)}</p>
      <p class="notificacao__quando">${diaRelativo(n.criadaEm)}, ${hora(n.criadaEm)}</p>`;
    const link = linkNotificacao(n);
    return `<li>${link ? `<a class="notificacao" href="${link}">${texto}</a>` : `<div class="notificacao">${texto}</div>`}</li>`;
  }).join("");
}

// Contexto académico: curso e número de estudante, ou a equipa em que se está a trabalhar
function contexto(u, equipas) {
  const partes = [];
  if (u.curso) partes.push(esc(u.curso));
  if (u.numeroEstudante) partes.push(`nº ${esc(u.numeroEstudante)}`);
  const equipa = equipas.find((e) => e.ultima) ?? equipas[0];
  if (equipa) partes.push(esc(equipa.nome));
  return partes.length ? partes.join(" · ") : "Aqui está um resumo do teu trabalho.";
}

async function iniciar() {
  const [eu, projetos, tarefas, reunioes, notificacoes, equipas] = await Promise.all([
    getUtilizadorAtual(),
    getProjetos(),
    getTarefas(),
    getProximasReunioes(),
    getNotificacoes().catch(() => []),
    getEquipas().catch(() => []),
  ]);

  // As tarefas do estudante são as que lhe estão atribuídas; sem nenhuma, mostra as dos seus projetos
  const atribuidas = tarefas.filter((t) => t.responsaveis?.includes(eu.id));
  const minhas = atribuidas.length ? atribuidas : tarefas;
  const porFazer = minhas.filter((t) => t.estado !== "concluida");
  const ativos = projetos.filter((p) => p.estado !== "concluido" && !p.arquivado);

  document.querySelector("[data-primeiro-nome]").textContent = eu.nome.split(" ")[0];
  document.querySelector("[data-contexto]").innerHTML = contexto(eu, equipas);
  document.querySelector("[data-atalhos]").innerHTML = renderAtalhos();
  // Os números do resumo contam todas as tarefas dos projetos ativos, como a página de projetos
  const idsAtivos = new Set(ativos.map((p) => p.id));
  const doResumo = tarefas.filter((t) => idsAtivos.has(t.projetoId));
  const abertas = doResumo.filter((t) => t.estado !== "concluida");
  document.querySelector("[data-estatisticas]").innerHTML = renderEstatisticas({
    projetosAtivos: ativos.length,
    pendentes: abertas.length,
    atrasadas: abertas.filter((t) => estaAtrasada(t.prazo)).length,
    concluidas: doResumo.length - abertas.length,
  });
  document.querySelector("[data-projetos]").innerHTML = ativos.length
    ? ativos.slice(0, 4).map(cartaoProjeto).join("")
    : '<li class="vazio">Ainda não tens projetos ativos.</li>';
  document.querySelector("[data-tarefas]").innerHTML = renderPrazos(
    [...porFazer].sort((a, b) => a.prazo.localeCompare(b.prazo)).slice(0, 5),
    porId(projetos),
  );
  document.querySelector("[data-reunioes]").innerHTML = renderReunioes(reunioes);
  document.querySelector("[data-notificacoes]").innerHTML = renderNotificacoes(notificacoes.slice(0, 4));
}

// Quem tentou abrir uma página de administração sem ser administrador chega aqui com ?semAcesso=1
if (new URLSearchParams(location.search).has("semAcesso")) {
  aviso("Essa página é só para administradores da plataforma.");
  history.replaceState(null, "", location.pathname);
}

iniciar()
  .then(() => {
    // Visita guiada pedida no fim das boas-vindas (dashboard.html?visita=1)
    if (new URLSearchParams(location.search).has("visita")) {
      import("../visita.js").then((m) => m.iniciarVisita());
    }
  })
  .catch((erro) => {
    console.error(erro);
    document.querySelector(".conteudo").insertAdjacentHTML(
      "beforeend",
      '<p class="erro-carregar" role="alert">Não foi possível carregar os dados. Tenta novamente.</p>'
    );
  });