import { getUtilizadores, getProjetos, getTarefas, getEquipas } from "../api/client.js";
import { esc, linkPerfil } from "../comum.js";

const PERFIS = { admin: "Administrador", colaborador: "Colaborador" };
const ESTADOS_PESSOA = { ativo: "sucesso", inativo: "aviso", suspenso: "erro" };

// Ordem fixa: do estado inicial ao final (cores do claro para o escuro)
const ESTADOS_TAREFA = [
  { id: "por_fazer", rotulo: "Por fazer", classe: "por-fazer" },
  { id: "em_progresso", rotulo: "Em progresso", classe: "em-progresso" },
  { id: "concluida", rotulo: "Concluída", classe: "concluida" },
];

const hoje = () => new Date().toISOString().slice(0, 10);
const pct = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function numeros({ pessoas, equipas, projetos, tarefas }) {
  const ativas = pessoas.filter((p) => (p.estado ?? "ativo") === "ativo").length;
  const abertas = tarefas.filter((t) => t.estado !== "concluida");
  const concluidas = tarefas.length - abertas.length;
  const atrasadas = abertas.filter((t) => t.prazo < hoje()).length;
  const projetosAtivos = projetos.filter((p) => p.estado !== "concluido").length;

  const cartoes = [
    ["Utilizadores", pessoas.length, `${ativas} ativos`],
    ["Equipas", equipas.length, ""],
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
    <thead><tr><th scope="col">Equipa</th><th scope="col">Membros</th></tr></thead>
    <tbody>${equipas.map((e) => `<tr><td>${esc(e.nome)}</td><td>${e.membros ?? "—"}</td></tr>`).join("")
      || '<tr><td colspan="2" class="vazio">Ainda não há equipas.</td></tr>'}</tbody>`;
}

function tabelaPessoas(pessoas) {
  document.querySelector("[data-linhas]").innerHTML = pessoas.map((p) => {
    const estado = p.estado ?? "ativo";
    return `
      <tr>
        <td>${linkPerfil(p)}</td>
        <td>${esc(p.email)}</td>
        <td>${esc(p.funcao ?? "")}</td>
        <td>${PERFIS[p.tipo] ?? "Colaborador"}</td>
        <td><span class="etiqueta etiqueta--${ESTADOS_PESSOA[estado] ?? "aviso"}">${esc(estado)}</span></td>
      </tr>`;
  }).join("");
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
  const [pessoas, equipas, projetos, tarefas] = await Promise.all([getUtilizadores(), getEquipas(), getProjetos(), getTarefas()]);
  numeros({ pessoas, equipas, projetos, tarefas });
  progressoProjetos(projetos, tarefas);
  tabelaEquipas(equipas);
  tabelaPessoas(pessoas);
  ligarDicas();
  document.querySelector("[data-atualizado]").textContent =
    `Dados de ${new Date().toLocaleString("pt-PT", { dateStyle: "long", timeStyle: "short" })}`;
}

iniciar().catch((erro) => {
  console.error(erro);
  document.querySelector(".conteudo").insertAdjacentHTML(
    "beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar as estatísticas.</p>'
  );
});
