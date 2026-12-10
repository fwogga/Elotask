// Mensagens (mensagens.html): lista de conversas à esquerda e conversa aberta à direita.
// Conversas de grupo (canais) e individuais, anexos, partilha de documentos e tempo real
// com Socket.IO (sem tempo real, volta a perguntar ao servidor de 5 em 5 segundos).
import {
  getConversas,
  getMensagens,
  getUtilizadores,
  getUtilizadorAtual,
  marcarComoLida,
  enviarMensagem,
  getCanais,
  criarCanal,
  usarApi,
  tempoReal,
  descarregarAnexo,
  getDocumentos,
  getProjetos,
} from "../api/client.js";
import {
  renderSidebar, esc, hora, horaMensagem, diaRelativo, chaveDia, tamanhoFicheiro, extensao, avatar, porId, pedirDados,
  aviso, abrirFormulario,
} from "../comum.js";

// Sem tempo real (ou com o tempo real ligado a outro servidor) a conversa aberta é relida a cada 5 s
const ATUALIZAR_MS = 5000;
// Mensagens que estão no ecrã: servem para ver se chegaram novas e para encontrar os anexos
let mensagensAtuais = [];

// Conversas e canais estão na mesma lista; a chave ("c3" ou "k3") distingue-os
const estado = { conversas: [], pessoas: new Map(), eu: null, ativa: null, filtro: "" };
const chave = (c) => `${c.canal ? "k" : "c"}${c.id}`;
const ativa = () => estado.conversas.find((c) => chave(c) === estado.ativa);

const lista = document.querySelector("[data-conversas]");
const caixa = document.querySelector("[data-mensagens]");
const compositor = document.querySelector("[data-compositor]");

const TIPOS_ANEXO = { DOC: "doc", DOCX: "doc", PPT: "ppt", PPTX: "ppt", XLS: "xls", XLSX: "xls" };

// --- Ajudas ---------------------------------------------------------------

const outroMembro = (c) => estado.pessoas.get(c.membros.find((id) => id !== estado.eu.id));

function nomeConversa(c) {
  if (c.canal) return `# ${c.nome}`;
  return c.tipo === "grupo" ? c.nome : outroMembro(c)?.nome ?? "Conversa";
}

function avatarConversa(c, tamanho = "xl") {
  if (c.tipo !== "direta") {
    return '<span class="avatar-grupo" aria-hidden="true"><img src="../assets/icons/equipa.svg" alt=""></span>';
  }
  return avatar(outroMembro(c), tamanho);
}

function previa(c) {
  const m = c.ultima;
  if (!m) return "Sem mensagens";
  const texto = m.texto || `📎 ${m.anexo?.nome ?? "Anexo"}`;
  if (c.tipo === "direta") return texto;
  const autor = m.autorId === estado.eu.id ? "Tu" : estado.pessoas.get(m.autorId)?.nome.split(" ")[0];
  return `${autor}: ${texto}`;
}

// --- Lista de conversas ----------------------------------------------------

function renderLista() {
  const visiveis = estado.conversas.filter((c) => nomeConversa(c).toLowerCase().includes(estado.filtro));

  lista.innerHTML = visiveis.length ? visiveis.map((c) => `
    <li>
      <button class="conversa" type="button" data-conversa="${chave(c)}" aria-current="${chave(c) === estado.ativa}">
        ${avatarConversa(c)}
        <span class="conversa__texto">
          <span class="conversa__nome">${esc(nomeConversa(c))}</span>
          <span class="conversa__hora">${c.ultima ? horaMensagem(c.ultima.enviadaEm) : ""}</span>
          <span class="conversa__previa">${esc(previa(c))}</span>
          ${c.naoLidas ? `<span class="conversa__badge">${c.naoLidas}<span class="sr-only"> por ler</span></span>` : ""}
        </span>
      </button>
    </li>`).join("") : '<li class="vazio">Nenhuma conversa encontrada.</li>';
}

// --- Conversa aberta ------------------------------------------------------

// Ligações no texto ficam clicáveis (o resto do texto continua escapado)
function textoComLigacoes(texto) {
  return esc(texto).replace(/(https?:\/\/[^\s<]+)/g, '<a class="link" href="$1" target="_blank" rel="noopener">$1</a>');
}

function htmlAnexo(anexo, mensagemId) {
  const tipo = TIPOS_ANEXO[extensao(anexo.nome)];
  const glifo = { doc: "glifo-docx.svg", ppt: "glifo-pptx.svg", xls: "glifo-xlsx.svg" }[tipo] ?? "glifo-pdf.svg";
  return `
    <button class="anexo" type="button" data-anexo-msg="${mensagemId}" title="Descarregar ${esc(anexo.nome)}">
      <span class="anexo__icone${tipo ? ` anexo__icone--${tipo}` : ""}"><img src="../assets/icons/${glifo}" alt="" width="36" height="36"></span>
      <div>
        <p class="anexo__nome">${esc(anexo.nome)}</p>
        <p class="anexo__tamanho">${tamanhoFicheiro(anexo.tamanho)} · descarregar</p>
      </div>
    </button>`;
}

function htmlMensagem(m) {
  const autor = estado.pessoas.get(m.autorId);
  return `
    <li class="mensagem">
      ${avatar(autor, "lg")}
      <p class="mensagem__autor">${esc(autor?.nome ?? "")} <time class="mensagem__hora" datetime="${m.enviadaEm}">${hora(m.enviadaEm)}</time></p>
      ${m.texto ? `<p class="mensagem__balao">${textoComLigacoes(m.texto)}</p>` : ""}
      ${m.anexo ? htmlAnexo(m.anexo, m.id) : ""}
    </li>`;
}

// Desenha a conversa aberta: cabeçalho (nome, membros, videochamada) e mensagens separadas por dia
async function renderConversa({ silencioso = false } = {}) {
  const c = ativa();
  const mensagens = await getMensagens(c.id, c.canal);
  // Na atualização automática só se volta a desenhar se houver mensagens novas
  if (silencioso && mensagens.length === mensagensAtuais.length && mensagens.at(-1)?.id === mensagensAtuais.at(-1)?.id) return;
  const noFundo = caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 80;
  mensagensAtuais = mensagens;

  document.querySelector("[data-conversa-avatar]").innerHTML = avatarConversa(c, "lg");
  document.querySelector("[data-conversa-nome]").textContent = nomeConversa(c);
  document.querySelector("[data-conversa-info]").textContent = c.tipo === "direta"
    ? outroMembro(c)?.funcao ?? ""
    : `${c.membros.length} membros: ${c.membros.map((id) => estado.pessoas.get(id)?.nome.split(" ")[0]).filter(Boolean).join(", ")}${c.canal ? ` · ${c.equipa}` : ""}`;

  // As videochamadas são só para conversas (o backend não as tem em canais)
  const ligar = document.querySelector("[data-chamada]");
  ligar.hidden = c.canal || !(await usarApi());
  ligar.href = `chamada.html?conversa=${c.id}`;

  // Separador com o dia sempre que muda de dia
  let diaAnterior = "";
  caixa.innerHTML = mensagens.map((m) => {
    const dia = chaveDia(m.enviadaEm);
    const separador = dia !== diaAnterior ? `<li class="mensagens__dia">${diaRelativo(m.enviadaEm)}</li>` : "";
    diaAnterior = dia;
    return separador + htmlMensagem(m);
  }).join("") || '<li class="vazio">Ainda não há mensagens. Diz olá!</li>';
  if (!silencioso || noFundo) caixa.scrollTop = caixa.scrollHeight;
}

async function abrirConversa(id) {
  estado.ativa = id;
  mensagensAtuais = [];
  history.replaceState(null, "", `?c=${id}`);

  const c = ativa();
  if (c.naoLidas) {
    await marcarComoLida(c.id);
    c.naoLidas = 0;
    renderSidebar(document.querySelector("[data-sidebar]"));
  }
  renderLista();
  await renderConversa();
}

// Se o envio falhar, o texto volta para a caixa para se poder tentar de novo
async function enviar(dados) {
  const c = ativa();
  if (!c) return aviso("Escolhe primeiro uma conversa.");
  const botao = compositor.querySelector("[type=submit]");
  botao.disabled = true;
  let mensagem;
  try {
    mensagem = await enviarMensagem(c.id, dados, c.canal);
  } catch (erro) {
    if (dados.texto && !compositor.mensagem.value) compositor.mensagem.value = dados.texto;
    aviso(`A mensagem não foi enviada: ${erro.message}`);
    return;
  } finally {
    botao.disabled = false;
  }
  c.ultima = mensagem;
  estado.conversas.sort((a, b) => (b.ultima?.enviadaEm ?? "").localeCompare(a.ultima?.enviadaEm ?? ""));
  renderLista();
  await renderConversa();
}

// --- Arranque -------------------------------------------------------------

function ligarEventos() {
  lista.addEventListener("click", (e) => {
    const botao = e.target.closest("[data-conversa]");
    if (botao) abrirConversa(botao.dataset.conversa);
  });

  document.querySelector("[data-novo-canal]").addEventListener("click", async () => {
    const dados = await pedirDados("Novo canal", [
      { nome: "nome", rotulo: "Nome do canal" },
      { nome: "descricao", rotulo: "Descrição", tipo: "textarea" },
    ], "Criar canal");
    if (!dados) return;
    try {
      const id = await criarCanal(dados);
      estado.conversas = [...(await getCanais()), ...estado.conversas.filter((c) => !c.canal)];
      await abrirConversa(`k${id}`);
    } catch (erro) {
      aviso(`Não foi possível criar o canal: ${erro.message}`);
    }
  });

  document.querySelector("[data-pesquisa]").addEventListener("submit", (e) => e.preventDefault());
  document.getElementById("pesquisa").addEventListener("input", (e) => {
    estado.filtro = e.target.value.trim().toLowerCase();
    renderLista();
  });

  compositor.addEventListener("submit", async (e) => {
    e.preventDefault();
    const texto = compositor.mensagem.value.trim();
    if (!texto) return;
    if (!ativa()) return aviso("Escolhe primeiro uma conversa.");
    compositor.mensagem.value = "";
    await enviar({ texto });
    compositor.mensagem.focus();
  });

  caixa.addEventListener("click", async (e) => {
    const botao = e.target.closest("[data-anexo-msg]");
    if (!botao) return;
    const m = mensagensAtuais.find((x) => String(x.id) === botao.dataset.anexoMsg);
    try {
      await descarregarAnexo(m.anexo);
    } catch (erro) {
      aviso(erro.message);
    }
  });

  document.querySelector("[data-partilhar-documento]").addEventListener("click", partilharDocumento);

  // Nos mocks só se guarda o nome e o tamanho; com a API o ficheiro é enviado
  document.querySelector("[data-anexo]").addEventListener("change", async (e) => {
    const ficheiro = e.target.files[0];
    if (!ficheiro) return;
    if (ficheiro.size > 20 * 1024 * 1024) {
      aviso("O ficheiro não pode ter mais de 20 MB.");
      e.target.value = "";
      return;
    }
    await enviar({ texto: compositor.mensagem.value.trim(), anexo: { nome: ficheiro.name, tamanho: ficheiro.size, ficheiro } });
    compositor.mensagem.value = "";
    e.target.value = "";
  });
}

// Partilha um documento dos projetos: a mensagem leva o nome e a ligação para o documento
async function partilharDocumento() {
  const [documentos, projetos] = await Promise.all([getDocumentos().catch(() => null), getProjetos()]);
  if (!documentos?.length) {
    aviso(documentos === null ? "Os documentos ainda não estão disponíveis no servidor." : "Ainda não há documentos para partilhar.");
    return;
  }
  const nomes = porId(projetos);
  const escolha = await abrirFormulario({
    titulo: "Partilhar documento",
    rotuloBotao: "Partilhar",
    campos: [{ nome: "id", rotulo: "Documento", tipo: "select", obrigatorio: true,
      opcoes: [["", "Escolhe um documento…"], ...documentos.map((d) => [d.id, `${d.nome}${d.projetoId ? ` · ${nomes.get(d.projetoId)?.nome ?? ""}` : ""}`])] }],
  });
  if (!escolha) return;
  const d = documentos.find((x) => String(x.id) === escolha.id);
  const ligacao = new URL(`documentos.html${d.projetoId ? `?projeto=${d.projetoId}` : ""}`, location.href).href;
  await enviar({ texto: `📄 Partilhei o documento «${d.nome}»: ${ligacao}` });
}

// Tempo real: Socket.IO volta a ligar-se sozinho; o estado aparece no cabeçalho da conversa
async function ligarTempoReal() {
  const etiqueta = document.querySelector("[data-ligacao]");
  const mostrar = (texto, classe) => {
    etiqueta.hidden = false;
    etiqueta.textContent = texto;
    etiqueta.className = `ligacao-estado ligacao-estado--${classe}`;
  };
  const socket = await tempoReal().catch(() => null);
  if (!socket) {
    mostrar("Sem tempo real", "aviso");
  } else {
    if (socket.connected) mostrar("Em tempo real", "ok");
    socket.on("connect", () => {
      mostrar("Em tempo real", "ok");
      renderConversa({ silencioso: true }).catch(() => {});
    });
    socket.on("disconnect", () => mostrar("A voltar a ligar…", "aviso"));
    socket.io?.on("reconnect_failed", () => mostrar("Sem ligação", "erro"));
    // Mensagem nova numa conversa: chega como notificação ou como evento próprio
    const novo = () => renderConversa({ silencioso: true }).catch(() => {});
    socket.on("mensagem:nova", novo);
    socket.on("notificacao:nova", (n) => {
      if (/mensagem|conversa|canal/.test(`${n.tipo}${n.entidade_tipo ?? ""}`)) novo();
    });
  }
  setInterval(() => {
    if (!document.hidden && ativa()) renderConversa({ silencioso: true }).catch(() => {});
  }, ATUALIZAR_MS);
}

async function iniciar() {
  const [conversas, canais, pessoas, eu] = await Promise.all([getConversas(), getCanais(), getUtilizadores(), getUtilizadorAtual()]);
  estado.conversas = [...canais, ...conversas];
  estado.pessoas = porId(pessoas);
  estado.eu = eu;

  ligarEventos();
  document.querySelector("[data-novo-canal]").hidden = !(await usarApi());
  // Links antigos usam ?c=3 (só o número da conversa)
  const params = new URLSearchParams(location.search);
  let pedida = params.get("c") ?? (params.get("canal") ? `k${params.get("canal")}` : "");
  if (/^\d+$/.test(pedida)) pedida = `c${pedida}`;
  const inicial = estado.conversas.find((c) => chave(c) === pedida) ?? conversas[0] ?? canais[0];
  if (inicial) await abrirConversa(chave(inicial));
  else renderLista();
  ligarTempoReal();
}

iniciar().catch((erro) => {
  console.error(erro);
  document.querySelector(".conteudo").insertAdjacentHTML(
    "beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar as mensagens. Tenta novamente.</p>'
  );
});