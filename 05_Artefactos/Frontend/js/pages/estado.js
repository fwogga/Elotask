// Arquitetura (estado.html) — só para administradores, no separador "Arquitetura".
// Desenha o esquema da arquitetura distribuída em SVG (balanceadores, frontends, servidores,
// IA e bases de dados) e pinta cada peça com o estado que o monitor devolve (de 3 em 3 s).
// Clicar numa peça mostra os detalhes; "Pausar" para as atualizações.
import { getMonitor, getQuemResponde } from "../api/client.js";
import { esc, exigirAdmin } from "../comum.js";

const INTERVALO_MS = 3000;

// x, y = centro da caixa no esquema (viewBox 1060 x 530)
const NOS = {
  browser: { nome: "Browser", x: 465, y: 50, l: 220, papel: "Quem usa o EloTask. Abre as páginas na porta 8080 e fala com a API na porta 8081." },
  "balanceador-frontend": { nome: "Balanceador 1 · :8080", x: 200, y: 150, l: 220, balanceador: true, papel: "nginx. Reparte os pedidos das páginas pelos dois frontends; se um falhar, usa o outro. Ponto único de falha." },
  "balanceador-backend": { nome: "Balanceador 2 · :8081", x: 730, y: 150, l: 220, balanceador: true, papel: "nginx. Reparte os pedidos à API pelos dois servidores (sempre o mesmo para o mesmo browser) e liga os servidores à base de dados: db1 principal, db2 de reserva. Ponto único de falha." },
  frontend1: { nome: "Frontend 1", x: 110, y: 260, l: 160, papel: "nginx a servir as páginas HTML, CSS e JavaScript." },
  frontend2: { nome: "Frontend 2", x: 290, y: 260, l: 160, papel: "Cópia do frontend 1." },
  ia1: { nome: "IA 1", x: 470, y: 260, l: 120, papel: "Serviço Python (FastAPI) usado pelo servidor 1: CSP de horários de reunião e assistente." },
  servidor1: { nome: "Servidor 1", x: 640, y: 260, l: 150, papel: "Node.js + Socket.IO: API, tempo real e lembretes." },
  servidor2: { nome: "Servidor 2", x: 820, y: 260, l: 150, papel: "Cópia do servidor 1. Os dois enviam lembretes: cada lembrete é reservado na base de dados, por isso nunca sai a dobrar." },
  ia2: { nome: "IA 2", x: 990, y: 260, l: 120, papel: "Serviço de IA usado pelo servidor 2." },
  db1: { nome: "db1 · MySQL", x: 600, y: 440, l: 180, papel: "Base de dados principal (IDs ímpares). Copia as alterações do db2." },
  db2: { nome: "db2 · MySQL", x: 840, y: 440, l: 180, papel: "Base de dados de reserva (IDs pares). Copia as alterações do db1 e passa a receber os pedidos se o db1 falhar." },
  redis: { nome: "Redis", x: 1000, y: 440, l: 110, papel: "Liga o Socket.IO dos dois servidores: uma mensagem ou notificação emitida num servidor chega a quem está ligado ao outro." },
};
const ALTURA = 64;

const LIGACOES = [
  ["browser", "balanceador-frontend"], ["browser", "balanceador-backend"],
  ["balanceador-frontend", "frontend1"], ["balanceador-frontend", "frontend2"],
  ["balanceador-backend", "servidor1"], ["balanceador-backend", "servidor2"],
  ["servidor1", "ia1"], ["servidor2", "ia2"],
  ["servidor1", "db1"], ["servidor2", "db1"],
  ["servidor1", "db2", "reserva"], ["servidor2", "db2", "reserva"],
  ["servidor1", "redis"], ["servidor2", "redis"],
];

let dados = null;        // resposta do monitor: estado de cada peça e IPs
let quem = {};           // que frontend e que servidor responderam a este browser
let selecionado = null;  // peça escolhida (mostrada no painel de detalhes)
let pausado = false;

// Estado de uma peça: classe da cor (ok / aviso / falha) e o texto por baixo do nome
function estadoNo(id) {
  if (id === "browser") return { classe: "ok", texto: "Este computador" };
  const n = dados?.nos?.[id];
  if (!n) return { classe: "falha", texto: "Sem dados" };
  if (!n.ok) return { classe: "falha", texto: n.erro ?? "Não responde" };
  if (id.startsWith("servidor") && !n.bd_ok) return { classe: "aviso", texto: "Sem base de dados" };
  if (id.startsWith("db")) {
    const r = n.replicacao;
    if (!r) return { classe: "aviso", texto: "Replicação desligada" };
    if (!r.io || !r.sql) return { classe: "aviso", texto: `Não copia do ${r.origem}` };
    return { classe: "ok", texto: `Copia do ${r.origem} · ${r.atraso_s ?? 0} s` };
  }
  return { classe: "ok", texto: `${n.ms} ms` };
}

// Nome do contentor que corresponde a um IP (os balanceadores mostram IPs)
const nomeDoIp = (ip) => Object.entries(dados?.ips ?? {}).find(([, v]) => v === ip)?.[0];

// Ligações por onde passam os pedidos deste browser (ficam animadas).
// Sem dados do monitor não se sabe o caminho, por isso nenhuma fica animada.
function caminhoAtivo() {
  if (!dados) return { ativos: new Set(), servidor: null, frontend: null };
  const servidor = nomeDoIp(quem.servidor);
  const frontend = nomeDoIp(quem.frontend);
  const ativos = new Set(["browser>balanceador-frontend", "browser>balanceador-backend"]);
  if (frontend) ativos.add(`balanceador-frontend>${frontend}`);
  if (servidor) {
    ativos.add(`balanceador-backend>${servidor}`);
    ativos.add(`${servidor}>ia${servidor.at(-1)}`);
    const bd = dados?.nos?.db1?.ok ? "db1" : "db2";
    ativos.add(`${servidor}>${bd}`);
  }
  return { ativos, servidor, frontend };
}

// Linha entre duas peças: em "L" (desce, vai para o lado, desce) ou reta se estão à mesma altura
function linha(a, b, tipo, ativo) {
  const A = NOS[a], B = NOS[b];
  const y1 = A.y + ALTURA / 2, y2 = B.y - ALTURA / 2;
  const lado = B.y === A.y;
  const d = lado
    ? `M${A.x + (B.x > A.x ? A.l / 2 : -A.l / 2)} ${A.y}H${B.x + (B.x > A.x ? -B.l / 2 : B.l / 2)}`
    : `M${A.x} ${y1}V${(y1 + y2) / 2}H${B.x}V${y2}`;
  const classes = ["arq-ligacao", ativo ? "arq-ligacao--ativa" : "", tipo === "reserva" ? "arq-ligacao--reserva" : ""].join(" ");
  return `<path class="${classes}" d="${d}"/>`;
}

// Caixa de uma peça: ícone (✓ ! ✕), nome e estado. Focável e clicável.
function no(id) {
  const n = NOS[id];
  const e = estadoNo(id);
  const icone = { ok: "✓", aviso: "!", falha: "✕" }[e.classe];
  const classes = ["arq-no", `arq-no--${e.classe}`, n.balanceador ? "arq-no--balanceador" : "", selecionado === id ? "arq-no--selecionado" : ""].join(" ");
  return `
    <g class="${classes}" data-no="${id}" tabindex="0" role="button" aria-label="${esc(`${n.nome}: ${e.texto}`)}">
      <rect x="${n.x - n.l / 2}" y="${n.y - ALTURA / 2}" width="${n.l}" height="${ALTURA}" rx="10"/>
      <text class="arq-no__icone" x="${n.x - n.l / 2 + 14}" y="${n.y - 4}">${icone}</text>
      <text class="arq-no__nome" x="${n.x - n.l / 2 + 32}" y="${n.y - 4}">${esc(n.nome)}</text>
      <text class="arq-no__detalhe" x="${n.x - n.l / 2 + 32}" y="${n.y + 16}">${esc(e.texto)}</text>
    </g>`;
}

// Redesenha o SVG inteiro: ligações, setas de replicação entre as BDs e as caixas
function desenhar() {
  const { ativos } = caminhoAtivo();
  const replicacaoOk = (id) => dados?.nos?.[id]?.replicacao?.io && dados.nos[id].replicacao.sql;
  const d1 = NOS.db1, d2 = NOS.db2;
  const ligacoes = LIGACOES.map(([a, b, tipo]) => linha(a, b, tipo, ativos.has(`${a}>${b}`))).join("");
  const replicacao = `
    <path class="arq-ligacao arq-ligacao--replicacao${replicacaoOk("db2") ? "" : " arq-ligacao--parada"}" d="M${d1.x + d1.l / 2} ${d1.y - 10}H${d2.x - d2.l / 2}" marker-end="url(#seta)"/>
    <path class="arq-ligacao arq-ligacao--replicacao${replicacaoOk("db1") ? "" : " arq-ligacao--parada"}" d="M${d2.x - d2.l / 2} ${d1.y + 10}H${d1.x + d1.l / 2}" marker-end="url(#seta)"/>
    <text class="arq-etiqueta" x="${(d1.x + d2.x) / 2}" y="${d1.y + ALTURA / 2 + 22}" text-anchor="middle">replicação nos dois sentidos (GTID)</text>
    <text class="arq-etiqueta" x="${(d1.x + d2.x) / 2}" y="${d1.y + ALTURA / 2 + 42}" text-anchor="middle">via balanceador 2 (3306): db1 principal, db2 de reserva</text>`;

  document.querySelector("[data-esquema]").innerHTML = `
    <svg viewBox="0 0 1060 530" role="group" aria-label="Esquema da arquitetura distribuída">
      <defs>
        <marker id="seta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill="var(--cor-destaque)"/>
        </marker>
      </defs>
      ${ligacoes}${replicacao}
      ${Object.keys(NOS).map(no).join("")}
    </svg>`;
}

// Os três números do topo
function resumo() {
  const ids = Object.keys(NOS).filter((id) => id !== "browser");
  const ok = ids.filter((id) => estadoNo(id).classe === "ok").length;
  const { servidor, frontend } = caminhoAtivo();
  const cartoes = [
    ["Peças a funcionar", `${ok}/${ids.length}`],
    ["Servidor deste browser", servidor ? NOS[servidor].nome : "—"],
    ["Frontend deste browser", frontend ? NOS[frontend].nome : "—"],
  ];
  document.querySelector("[data-resumo]").innerHTML = cartoes
    .map(([rotulo, valor]) => `<div class="cartao"><dt>${rotulo}</dt><dd>${esc(valor)}</dd></div>`).join("");
}

// Painel de detalhes da peça escolhida: o papel dela e os números que o monitor devolve
function painel() {
  const el = document.querySelector("[data-painel]");
  if (!selecionado) return;
  const n = NOS[selecionado];
  const e = estadoNo(selecionado);
  const m = dados?.nos?.[selecionado] ?? {};
  const linhas = [["Estado", e.texto]];
  if (m.ms !== undefined) linhas.push(["Tempo de resposta", `${m.ms} ms`]);
  if (dados?.ips?.[selecionado]) linhas.push(["Endereço", dados.ips[selecionado]]);
  if (m.servidor_id) linhas.push(["server-id", m.servidor_id]);
  if (m.registos) {
    linhas.push(["Utilizadores", m.registos.utilizadores], ["Tarefas", m.registos.tarefas], ["Mensagens", m.registos.mensagens]);
  }
  if (m.replicacao) {
    const r = m.replicacao;
    linhas.push(["Copia de", r.origem], ["Leitura (IO)", r.io ? "Sim" : "Não"], ["Aplicação (SQL)", r.sql ? "Sim" : "Não"], ["Atraso", `${r.atraso_s ?? "—"} s`]);
    if (r.erro) linhas.push(["Último erro", r.erro]);
  }
  el.innerHTML = `
    <h2>${esc(n.nome)}</h2>
    <p>${esc(n.papel)}</p>
    <dl>${linhas.map(([t, v]) => `<dt>${esc(t)}</dt><dd>${esc(String(v))}</dd>`).join("")}</dl>`;
}

async function atualizar() {
  if (pausado) return;
  const estado = document.querySelector("[data-atualizado]");
  try {
    [dados, quem] = await Promise.all([getMonitor(), getQuemResponde()]);
    estado.textContent = `Atualizado às ${new Date(dados.gerado_em).toLocaleTimeString("pt-PT")} · de ${INTERVALO_MS / 1000} em ${INTERVALO_MS / 1000} segundos`;
  } catch (erro) {
    dados = null;
    estado.textContent = /failed to fetch|networkerror/i.test(erro.message)
      ? "Não foi possível ligar ao monitor. O backend está a correr?"
      : erro.message;
  }
  desenhar();
  resumo();
  painel();
}

function escolher(alvo) {
  const g = alvo.closest("[data-no]");
  if (!g) return;
  selecionado = g.dataset.no;
  desenhar();
  painel();
  document.querySelector(`[data-no="${selecionado}"]`)?.focus();
}

const esquema = document.querySelector("[data-esquema]");
esquema.addEventListener("click", (e) => escolher(e.target));
esquema.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    escolher(e.target);
  }
});

document.querySelector("[data-pausar]").addEventListener("click", (e) => {
  pausado = !pausado;
  e.currentTarget.textContent = pausado ? "Continuar" : "Pausar";
  e.currentTarget.setAttribute("aria-pressed", String(pausado));
  if (!pausado) atualizar();
});

// Só administradores: os outros são mandados para o Início antes de se ligar ao monitor
exigirAdmin().then((admin) => {
  if (!admin) return;
  document.querySelector("[data-so-admin]").hidden = false;
  atualizar();
  // Com o separador escondido não vale a pena perguntar ao monitor
  setInterval(() => !document.hidden && atualizar(), INTERVALO_MS);
});