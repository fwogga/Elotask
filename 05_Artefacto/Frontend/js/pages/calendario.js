// Calendário (calendario.html): junta reuniões, prazos de tarefas e eventos num só sítio.
// Vistas de mês, semana e lista; filtro por projeto; painel "Próximos eventos" à direita;
// criar, editar e apagar eventos. Atualiza-se sozinho a cada minuto.
import { getReunioes, getTarefas, getEventos, criarEvento, editarEvento, apagarEvento, getProjetos } from "../api/client.js";
import { esc, hora, chaveDia, diaRelativo, dataCurta, mesAno, paraData, abrirFormulario, confirmar, aviso, estaAtrasada } from "../comum.js";

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MAX_POR_DIA = 3;

const ATUALIZAR_MS = 60000;

// dados: respostas da API guardadas, para o filtro não ter de pedir tudo outra vez
const estado = { vista: "mes", ref: new Date(), eventos: [], pessoais: [], projeto: "", dados: null };
const TIPOS_EVENTO = [["evento", "Evento"], ["entrega", "Entrega"], ["apresentacao", "Apresentação"], ["estudo", "Sessão de estudo"], ["outro", "Outro"]];
const corpo = document.querySelector("[data-corpo]");

// Reuniões, eventos criados, prazos de tarefas e entregas de projetos, no mesmo formato.
// Cada tipo tem cor própria e o texto da hora diz o tipo, para não depender só da cor.
function prepararEventos(reunioes, tarefas, eventos, projetos) {
  const doProjeto = (projetoId) => !estado.projeto || projetoId === Number(estado.projeto);
  const nomeTipo = Object.fromEntries(TIPOS_EVENTO);

  const criados = eventos.map((e) => ({
    id: e.id,
    titulo: e.titulo,
    descricao: e.descricao,
    dia: chaveDia(e.inicio),
    ordem: e.inicio,
    hora: `${nomeTipo[e.tipo] ?? "Evento"} · ${hora(e.inicio)} – ${hora(e.fim)}`,
    horaCurta: hora(e.inicio),
    classe: "evento--pessoal",
    tipo: "evento",
    link: `#evento-${e.id}`,
  }));

  const deReunioes = reunioes.filter((r) => !estado.projeto || !r.projetoId || doProjeto(r.projetoId)).map((r) => ({
    titulo: r.titulo,
    dia: chaveDia(r.inicio),
    ordem: r.inicio,
    hora: `Reunião · ${hora(r.inicio)} – ${hora(r.fim)}`,
    horaCurta: hora(r.inicio),
    classe: "",
    tipo: "reuniao",
    link: `reunioes.html?id=${r.id}`,
  }));

  const dePrazos = tarefas
    .filter((t) => t.estado !== "concluida" && doProjeto(t.projetoId))
    .map((t) => ({
      titulo: t.titulo,
      dia: t.prazo,
      ordem: `${t.prazo}T23:58`,
      hora: estaAtrasada(t.prazo) ? "Prazo de tarefa · atrasada" : "Prazo de tarefa",
      horaCurta: "Prazo",
      classe: estaAtrasada(t.prazo) ? "evento--alta" : "evento--media",
      tipo: "prazo",
      link: `tarefas.html?tarefa=${t.id}`,
    }));

  const deEntregas = projetos
    .filter((p) => p.fim && !p.arquivado && doProjeto(p.id))
    .map((p) => ({
      titulo: p.nome,
      dia: p.fim.slice(0, 10),
      ordem: `${p.fim.slice(0, 10)}T23:59`,
      hora: "Entrega do projeto",
      horaCurta: "Entrega",
      classe: "evento--entrega",
      tipo: "entrega",
      link: `projetos.html?id=${p.id}`,
    }));

  return [...deReunioes, ...criados, ...dePrazos, ...deEntregas].sort((a, b) => a.ordem.localeCompare(b.ordem));
}

const eventosDoDia = (dia) => estado.eventos.filter((e) => e.dia === dia);

function htmlEvento(e, horaTexto = e.horaCurta) {
  return `
    <a class="evento ${e.classe}" href="${e.link}" title="${esc(e.titulo)}">
      <span class="evento__titulo"><span>${esc(e.titulo)}</span></span>
      <span class="evento__hora">${horaTexto}</span>
    </a>`;
}

function htmlCelula(data, foraDoMes) {
  const dia = chaveDia(data);
  const eventos = eventosDoDia(dia);
  const visiveis = estado.vista === "semana" ? eventos : eventos.slice(0, MAX_POR_DIA);
  const resto = eventos.length - visiveis.length;
  const classes = ["celula", foraDoMes ? "celula--fora" : "", dia === chaveDia(new Date()) ? "celula--hoje" : ""].join(" ").trim();

  return `
    <div class="${classes}">
      <span class="celula__numero">${data.getDate()}</span>
      ${visiveis.map((e) => htmlEvento(e, estado.vista === "semana" ? e.hora : e.horaCurta)).join("")}
      ${resto > 0 ? `<span class="celula__mais">+${resto} mais</span>` : ""}
    </div>`;
}

function inicioDaSemana(d) {
  const inicio = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  inicio.setDate(inicio.getDate() - inicio.getDay());
  return inicio;
}

function renderGrelha() {
  const ref = estado.ref;
  let inicio;
  let totalDias;

  if (estado.vista === "semana") {
    inicio = inicioDaSemana(ref);
    totalDias = 7;
    const fim = new Date(inicio);
    fim.setDate(fim.getDate() + 6);
    document.querySelector("[data-periodo]").textContent = `${dataCurta(inicio)} – ${dataCurta(fim)} ${fim.getFullYear()}`;
  } else {
    const primeiro = new Date(ref.getFullYear(), ref.getMonth(), 1);
    const ultimo = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
    inicio = inicioDaSemana(primeiro);
    totalDias = Math.ceil((primeiro.getDay() + ultimo.getDate()) / 7) * 7;
    document.querySelector("[data-periodo]").textContent = mesAno(ref);
  }

  const celulas = [];
  for (let i = 0; i < totalDias; i++) {
    const d = new Date(inicio);
    d.setDate(d.getDate() + i);
    celulas.push(htmlCelula(d, estado.vista === "mes" && d.getMonth() !== ref.getMonth()));
  }

  corpo.innerHTML = `
    <div class="grelha${estado.vista === "semana" ? " grelha--semana" : ""}">
      ${DIAS_SEMANA.map((d) => `<div class="grelha__dia-semana">${d}</div>`).join("")}
      ${celulas.join("")}
    </div>`;
}

function renderLista() {
  const prefixo = chaveDia(estado.ref).slice(0, 7);
  const doMes = estado.eventos.filter((e) => e.dia.startsWith(prefixo));
  document.querySelector("[data-periodo]").textContent = mesAno(estado.ref);

  const dias = [...new Set(doMes.map((e) => e.dia))];
  corpo.innerHTML = `
    <div class="cartao agenda">
      ${dias.length ? dias.map((dia) => `
        <section class="agenda__dia">
          <h3>${diaRelativo(dia)} · ${paraData(dia).toLocaleDateString("pt-PT", { weekday: "long" })}</h3>
          <div class="agenda__eventos">${eventosDoDia(dia).map((e) => htmlEvento(e, e.hora)).join("")}</div>
        </section>`).join("") : '<p class="vazio">Sem eventos neste mês.</p>'}
    </div>`;
}

function renderProximos() {
  const hoje = chaveDia(new Date());
  const proximos = estado.eventos.filter((e) => e.dia >= hoje).slice(0, 6);
  const dias = [...new Set(proximos.map((e) => e.dia))];

  document.querySelector("[data-proximos]").innerHTML = dias.length ? dias.map((dia) => `
    <h3 class="proximos__dia">${diaRelativo(dia)}</h3>
    ${proximos.filter((e) => e.dia === dia).map((e) => `
      <a class="proximo proximo--${e.tipo}" href="${e.link}">
        <span class="proximo__titulo">${esc(e.titulo)}</span>
        <span class="proximo__hora">${e.hora}</span>
      </a>`).join("")}`).join("") : '<p class="vazio">Sem eventos marcados.</p>';
}

function render() {
  for (const b of document.querySelectorAll("[data-vista]")) {
    b.setAttribute("aria-pressed", String(b.dataset.vista === estado.vista));
  }
  if (estado.vista === "lista") renderLista();
  else renderGrelha();
}

function mover(passo) {
  const r = estado.ref;
  estado.ref = estado.vista === "semana"
    ? new Date(r.getFullYear(), r.getMonth(), r.getDate() + passo * 7)
    : new Date(r.getFullYear(), r.getMonth() + passo, 1);
  render();
}

// Os eventos vêm de um ano para trás até um ano para a frente
async function carregar() {
  const hoje = new Date();
  const de = chaveDia(new Date(hoje.getFullYear() - 1, hoje.getMonth(), 1));
  const ate = chaveDia(new Date(hoje.getFullYear() + 1, hoje.getMonth(), 1));
  const [reunioes, tarefas, eventos, projetos] = await Promise.all([
    getReunioes(), getTarefas(), getEventos(de, ate), getProjetos(),
  ]);
  estado.pessoais = eventos;
  estado.dados = { reunioes, tarefas, eventos, projetos };
  estado.eventos = prepararEventos(reunioes, tarefas, eventos, projetos);
  preencherFiltroProjeto(projetos);
  render();
  renderProximos();
}

function preencherFiltroProjeto(projetos) {
  const select = document.querySelector("[data-filtro-projeto]");
  if (select.options.length > 1) return;
  select.insertAdjacentHTML("beforeend", projetos.filter((p) => !p.arquivado)
    .map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join(""));
  select.value = estado.projeto;
}

// Criar (sem evento) ou editar (com evento)
async function formularioEvento(evento = null) {
  const dia = evento ? chaveDia(evento.inicio) : chaveDia(estado.ref);
  return abrirFormulario({
    titulo: evento ? "Editar evento" : "Novo evento",
    rotuloBotao: evento ? "Guardar" : "Criar evento",
    campos: [
      { nome: "titulo", rotulo: "Título", valor: evento?.titulo ?? "", obrigatorio: true },
      { nome: "tipo", rotulo: "Tipo", tipo: "select", valor: evento?.tipo ?? "evento", opcoes: TIPOS_EVENTO, obrigatorio: true },
      { nome: "dia", rotulo: "Dia", tipo: "date", valor: dia, obrigatorio: true },
      { nome: "inicio", rotulo: "Início", tipo: "time", valor: evento ? hora(evento.inicio) : "09:00", obrigatorio: true },
      { nome: "fim", rotulo: "Fim", tipo: "time", valor: evento ? hora(evento.fim) : "10:00", obrigatorio: true },
      { nome: "descricao", rotulo: "Descrição", tipo: "textarea", valor: evento?.descricao ?? "" },
    ],
    validar: (d) => (d.inicio && d.fim && d.fim <= d.inicio ? { fim: "O fim tem de ser depois do início." } : null),
    enviar: (d) => {
      const dados = {
        titulo: d.titulo,
        descricao: d.descricao,
        tipo: d.tipo,
        inicio: new Date(`${d.dia}T${d.inicio}`).toISOString(),
        fim: new Date(`${d.dia}T${d.fim}`).toISOString(),
      };
      return evento ? editarEvento(evento.id, dados).then(() => dados) : criarEvento(dados).then(() => dados);
    },
  });
}

async function novoEvento() {
  if (await formularioEvento()) {
    aviso("Evento criado.");
    await carregar();
  }
}

// Clicar num evento criado abre os detalhes, com editar e cancelar
function abrirEvento(id) {
  const e = estado.pessoais.find((x) => x.id === id);
  if (!e) return;
  const dialogo = document.createElement("dialog");
  dialogo.className = "dialogo dialogo--pequeno";
  dialogo.innerHTML = `
    <div>
      <h2 class="dialogo__titulo">${esc(e.titulo)}</h2>
      <p class="evento-detalhe__quando">${diaRelativo(e.inicio)}, ${hora(e.inicio)} – ${hora(e.fim)}</p>
      ${e.descricao ? `<p class="evento-detalhe__descricao">${esc(e.descricao)}</p>` : ""}
      <div class="dialogo__acoes">
        <button class="botao-texto botao--perigo-texto" type="button" data-acao="cancelar">Cancelar evento</button>
        <button class="botao botao--secundario" type="button" data-acao="editar">Editar</button>
        <button class="botao" type="button" data-acao="fechar">Fechar</button>
      </div>
    </div>`;
  document.body.append(dialogo);
  dialogo.addEventListener("close", () => dialogo.remove());
  dialogo.showModal();
  dialogo.addEventListener("click", async (ev) => {
    const acao = ev.target.closest("[data-acao]")?.dataset.acao;
    if (!acao) return;
    dialogo.close();
    try {
      if (acao === "editar" && (await formularioEvento(e))) {
        aviso("Evento atualizado.");
        await carregar();
      }
      if (acao === "cancelar" && (await confirmar(`Cancelar o evento «${e.titulo}»?`, "Cancelar evento"))) {
        await apagarEvento(id);
        aviso("Evento cancelado.");
        await carregar();
      }
    } catch (erro) {
      aviso(erro.message);
    }
  });
}

async function iniciar() {
  estado.projeto = new URLSearchParams(location.search).get("projeto") ?? "";
  document.querySelector("[data-novo-evento]").hidden = false;
  document.querySelector("[data-novo-evento]").addEventListener("click", novoEvento);
  document.querySelector("[data-filtro-projeto]").addEventListener("change", (e) => {
    estado.projeto = e.target.value;
    const { reunioes, tarefas, eventos, projetos } = estado.dados;
    estado.eventos = prepararEventos(reunioes, tarefas, eventos, projetos);
    render();
    renderProximos();
  });
  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#evento-"]');
    if (!link) return;
    e.preventDefault();
    abrirEvento(Number(link.getAttribute("href").slice(8)));
  });

  document.querySelector("[data-anterior]").addEventListener("click", () => mover(-1));
  document.querySelector("[data-seguinte]").addEventListener("click", () => mover(1));
  document.querySelector("[data-hoje]").addEventListener("click", () => {
    estado.ref = new Date();
    render();
  });
  for (const b of document.querySelectorAll("[data-vista]")) {
    b.addEventListener("click", () => {
      estado.vista = b.dataset.vista;
      render();
    });
  }

  await carregar();
  setInterval(() => {
    if (!document.hidden && !document.querySelector("dialog[open]")) carregar().catch(() => {});
  }, ATUALIZAR_MS);
}

iniciar().catch((erro) => {
  console.error(erro);
  corpo.innerHTML = '<p class="erro-carregar" role="alert">Não foi possível carregar o calendário. Tenta novamente.</p>';
});