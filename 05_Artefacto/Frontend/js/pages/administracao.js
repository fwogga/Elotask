// Painel de administração (administracao.html) — só para administradores.
// Números da plataforma, tarefas por projeto (barras empilhadas), tabela de grupos e
// tabela de utilizadores com pesquisa e ficha lateral. A Arquitetura está noutro
// separador (estado.html). Quem não é administrador é mandado para o Início (exigirAdmin).
import { getUtilizadores, getProjetos, getTarefas, getEquipas } from "../api/client.js";
import { esc, avatar, estaAtrasada, exigirAdmin } from "../comum.js";

const PERFIS = { admin: "Administrador", colaborador: "Colaborador" };
const ESTADOS_PESSOA = { ativo: "sucesso", inativo: "aviso", suspenso: "erro" };

// Ordem fixa: do estado inicial ao final (cores do claro para o escuro)
const ESTADOS_TAREFA = [
  { id: "por_fazer", rotulo: "Por fazer", classe: "por-fazer" },
  { id: "em_progresso", rotulo: "Em progresso", classe: "em-progresso" },
  { id: "concluida", rotulo: "Concluída", classe: "concluida" },
];

const pct = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Estado da secção Utilizadores: a lista, as tarefas (para a ficha) e quem está escolhido
let pessoas = [];
let tarefas = [];
let escolhida = null;

// --- Números do topo --------------------------------------------------------

function numeros({ pessoas, equipas, projetos, tarefas }) {
  const ativas = pessoas.filter((p) => (p.estado ?? "ativo") === "ativo").length;
  const abertas = tarefas.filter((t) => t.estado !== "concluida");
  const concluidas = tarefas.length - abertas.length;
  const atrasadas = abertas.filter((t) => estaAtrasada(t.prazo)).length;
  const projetosAtivos = projetos.filter((p) => p.estado !== "concluido").length;

  const cartoes = [
    ["Utilizadores", pessoas.length, `${ativas} ativos`],
    ["Grupos", equipas.length, ""],
    ["Projetos", projetos.length, `${projetosAtivos} em curso`],
    ["Tarefas abertas", abertas.length, `de ${tarefas.length} no total`],
    ["Tarefas concluídas", `${pct(concluidas, tarefas.length)}%`, plural(concluidas, "tarefa", "tarefas")],
    ["Tarefas atrasadas", atrasadas, atrasadas ? "prazo ultrapassado" : "nenhuma em atraso"],
  ];
  document.querySelector("[data-numeros]").innerHTML = cartoes
    .map(([rotulo, valor, nota]) => `
      <div class="cartao">
        <dt>${rotulo}</dt>
        <dd>${valor}${nota ? `<span class="resumo-numeros__nota">${esc(nota)}</span>` : ""}</dd>
      </div>`).join("");
}

// --- Tarefas por projeto: uma barra empilhada por projeto + a mesma informação em tabela

function progressoProjetos(projetos, tarefas) {
  document.querySelector("[data-legenda]").innerHTML = ESTADOS_TAREFA
    .map((e) => `<li><span class="admin-amostra admin-amostra--${e.classe}" aria-hidden="true"></span>${e.rotulo}</li>`).join("");

  const linhas = projetos.map((p) => {
    const doProjeto = tarefas.filter((t) => t.projetoId === p.id);
    const contagem = Object.fromEntries(ESTADOS_TAREFA.map((e) => [e.id, doProjeto.filter((t) => t.estado === e.id).length]));
    return { projeto: p, total: doProjeto.length, contagem };
  }).sort((a, b) => b.total - a.total);

  document.querySelector("[data-barras]").innerHTML = linhas.map(({ projeto, total, contagem }) => {
    const segmentos = total
      ? ESTADOS_TAREFA.filter((e) => contagem[e.id]).map((e) => {
          const n = contagem[e.id];
          const texto = `${e.rotulo}: ${plural(n, "tarefa", "tarefas")} (${pct(n, total)}%)`;
          return `<span class="admin-barra__segmento admin-amostra--${e.classe}" style="flex-grow:${n}"
                        tabindex="0" aria-label="${esc(texto)}" data-texto="${esc(texto)}">${pct(n, total) >= 12 ? n : ""}</span>`;
        }).join("")
      : '<span class="admin-barra__vazia">Sem tarefas</span>';
    return `
      <div class="admin-barra">
        <p class="admin-barra__rotulo">
          <span class="admin-barra__nome">${esc(projeto.nome)}</span>
          <span class="admin-barra__resumo">${contagem.concluida} de ${total} concluídas · ${pct(contagem.concluida, total)}%</span>
        </p>
        <div class="admin-barra__trilho">${segmentos}</div>
      </div>`;
  }).join("") || '<p class="vazio">Ainda não há projetos.</p>';

  document.querySelector("[data-tabela-projetos]").innerHTML = `
    <thead><tr><th scope="col">Projeto</th>${ESTADOS_TAREFA.map((e) => `<th scope="col">${e.rotulo}</th>`).join("")}<th scope="col">Total</th></tr></thead>
    <tbody>${linhas.map(({ projeto, total, contagem }) => `
      <tr><td>${esc(projeto.nome)}</td>${ESTADOS_TAREFA.map((e) => `<td>${contagem[e.id]}</td>`).join("")}<td>${total}</td></tr>`).join("")}
    </tbody>`;
}

function tabelaEquipas(equipas) {
  document.querySelector("[data-tabela-equipas]").innerHTML = `
    <thead><tr><th scope="col">Grupo</th><th scope="col">Membros</th></tr></thead>
    <tbody>${equipas.map((e) => `<tr><td>${esc(e.nome)}</td><td>${e.membros ?? "—"}</td></tr>`).join("")
      || '<tr><td colspan="2" class="vazio">Ainda não há grupos.</td></tr>'}</tbody>`;
}

// --- Utilizadores: tabela com pesquisa e ficha lateral -----------------------

function tabelaPessoas() {
  const termo = document.querySelector("[data-pesquisa]").value.trim().toLowerCase();
  const visiveis = pessoas.filter((p) => !termo || p.nome.toLowerCase().includes(termo) || p.email.toLowerCase().includes(termo));
  document.querySelector("[data-contagem]").textContent = `· ${visiveis.length} de ${pessoas.length}`;
  document.querySelector("[data-linhas]").innerHTML = visiveis.map((p) => {
    const estado = p.estado ?? "ativo";
    return `
      <tr class="admin-linha ${p.id === escolhida ? "admin-linha--escolhida" : ""}" data-pessoa="${p.id}" tabindex="0"
          aria-label="Ver ficha de ${esc(p.nome)}">
        <td><span class="pessoa">${avatar(p, "sm")} <span>${esc(p.nome)}</span></span></td>
        <td>${esc(p.email)}</td>
        <td>${PERFIS[p.tipo] ?? "Colaborador"}</td>
        <td><span class="etiqueta etiqueta--${ESTADOS_PESSOA[estado] ?? "aviso"}">${esc(estado)}</span></td>
      </tr>`;
  }).join("") || '<tr><td colspan="4" class="vazio">Ninguém corresponde à pesquisa.</td></tr>';
}

// Ficha: dados da pessoa + resumo das tarefas que lhe estão atribuídas
function renderFicha() {
  const p = pessoas.find((x) => x.id === escolhida);
  if (!p) return;
  const dela = tarefas.filter((t) => t.responsaveis?.includes(p.id));
  const feitas = dela.filter((t) => t.estado === "concluida").length;
  const atrasadas = dela.filter((t) => t.estado !== "concluida" && estaAtrasada(t.prazo)).length;
  document.querySelector("[data-ficha]").innerHTML = `
    <div class="admin-ficha__topo">
      ${avatar(p, "lg")}
      <div>
        <h3 class="admin-ficha__nome">${esc(p.nome)}</h3>
        <p class="admin-ficha__perfil">${PERFIS[p.tipo] ?? "Colaborador"}${p.funcao ? ` · ${esc(p.funcao)}` : ""}</p>
      </div>
    </div>
    <dl class="admin-ficha__dados">
      <div><dt>Email</dt><dd>${esc(p.email)}</dd></div>
      ${p.curso ? `<div><dt>Curso</dt><dd>${esc(p.curso)}</dd></div>` : ""}
      ${p.numeroEstudante ? `<div><dt>N.º de estudante</dt><dd>${esc(p.numeroEstudante)}</dd></div>` : ""}
    </dl>
    <ul class="admin-ficha__numeros">
      <li><span>Tarefas</span><b>${dela.length}</b></li>
      <li><span>Concluídas</span><b>${feitas}</b></li>
      <li class="${atrasadas ? "admin-ficha__alerta" : ""}"><span>Atrasadas</span><b>${atrasadas}</b></li>
    </ul>
    <a class="botao botao--secundario admin-ficha__botao" href="perfil.html?id=${p.id}">Ver perfil completo</a>`;
}

function escolherPessoa(id) {
  escolhida = id;
  tabelaPessoas();
  renderFicha();
}

function ligarPessoas() {
  const corpo = document.querySelector("[data-linhas]");
  corpo.addEventListener("click", (e) => {
    const linha = e.target.closest("[data-pessoa]");
    if (linha) escolherPessoa(Number(linha.dataset.pessoa));
  });
  // Também se escolhe com o teclado (Enter ou Espaço na linha focada)
  corpo.addEventListener("keydown", (e) => {
    const linha = e.target.closest("[data-pessoa]");
    if (linha && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      escolherPessoa(Number(linha.dataset.pessoa));
    }
  });
  document.querySelector("[data-pesquisa]").addEventListener("input", tabelaPessoas);
}

// Dica ao passar o rato ou focar um segmento das barras
function ligarDicas() {
  const dica = document.querySelector("[data-dica]");
  const mostrar = (alvo) => {
    dica.textContent = alvo.dataset.texto;
    dica.hidden = false;
    const caixa = alvo.getBoundingClientRect();
    dica.style.left = `${caixa.left + caixa.width / 2 + window.scrollX}px`;
    dica.style.top = `${caixa.top + window.scrollY - 8}px`;
  };
  const esconder = () => { dica.hidden = true; };
  const barras = document.querySelector("[data-barras]");
  barras.addEventListener("pointerover", (e) => e.target.dataset.texto && mostrar(e.target));
  barras.addEventListener("pointerout", esconder);
  barras.addEventListener("focusin", (e) => e.target.dataset.texto && mostrar(e.target));
  barras.addEventListener("focusout", esconder);
}

async function iniciar() {
  // Só administradores: os outros são mandados para o Início antes de se carregar qualquer dado
  if (!(await exigirAdmin())) return;
  document.querySelector("[data-so-admin]").hidden = false;

  const [listaPessoas, equipas, projetos, listaTarefas] = await Promise.all([getUtilizadores(), getEquipas(), getProjetos(), getTarefas()]);
  pessoas = listaPessoas;
  tarefas = listaTarefas;
  numeros({ pessoas, equipas, projetos, tarefas });
  progressoProjetos(projetos, tarefas);
  tabelaEquipas(equipas);
  tabelaPessoas();
  ligarPessoas();
  if (pessoas.length) escolherPessoa(pessoas[0].id);
  ligarDicas();
  document.querySelector("[data-atualizado]").textContent =
    `Dados de ${new Date().toLocaleString("pt-PT", { dateStyle: "long", timeStyle: "short" })}`;
}

iniciar().catch((erro) => {
  console.error(erro);
  document.querySelector(".conteudo").insertAdjacentHTML(
    "beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar as estatísticas. Tenta novamente.</p>'
  );
});