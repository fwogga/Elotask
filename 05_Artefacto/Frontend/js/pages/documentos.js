// Documentos (documentos.html): tabela com nome, formato, tamanho, autor e data;
// pesquisa, separadores e filtro por projeto; carregar, descarregar, mudar nome e apagar.
import {
  getDocumentos,
  getProjetos,
  getUtilizadorAtual,
  getUtilizadores,
  carregarDocumento,
  descarregarDocumento,
  renomearDocumento,
  apagarDocumento,
} from "../api/client.js";
import { esc, dataCompleta, extensao, tamanhoFicheiro, porId, aviso, confirmar } from "../comum.js";

const DIAS_RECENTES = 7;
const TIPOS = {
  PDF: { classe: "", glifo: "glifo-pdf.svg" },
  DOC: { classe: "doc", glifo: "glifo-docx.svg" },
  DOCX: { classe: "doc", glifo: "glifo-docx.svg" },
  PPT: { classe: "ppt", glifo: "glifo-pptx.svg" },
  PPTX: { classe: "ppt", glifo: "glifo-pptx.svg" },
  XLS: { classe: "xls", glifo: "glifo-xlsx.svg" },
  XLSX: { classe: "xls", glifo: "glifo-xlsx.svg" },
};

const estado = {
  documentos: [], projetos: new Map(), pessoas: new Map(), eu: null,
  separador: "todos", texto: "", projeto: "", pendentes: [], renomearId: null,
};

const linhas = document.querySelector("[data-linhas]");
const inputFicheiro = document.querySelector("[data-ficheiro]");
const dialogoCarregar = document.querySelector("[data-dialogo-carregar]");
const formCarregar = document.querySelector("[data-form-carregar]");
const dialogoNome = document.querySelector("[data-dialogo-nome]");
const formNome = document.querySelector("[data-form-nome]");

// Apaga quem carregou o documento, o gestor do projeto ou o administrador
function podeGerir(d) {
  if (estado.eu.tipo === "admin" || d.donoId === estado.eu.id) return true;
  return d.projetoId !== null && estado.projetos.get(d.projetoId)?.gestorId === estado.eu.id;
}

// --- Tabela ---------------------------------------------------------------

function filtrar(d) {
  if (estado.texto && !d.nome.toLowerCase().includes(estado.texto)) return false;
  if (estado.projeto && d.projetoId !== Number(estado.projeto)) return false;
  if (estado.separador === "projetos") return d.projetoId !== null;
  if (estado.separador === "pessoais") return d.projetoId === null;
  if (estado.separador === "recentes") return Date.now() - new Date(d.modificadoEm) < DIAS_RECENTES * 86400000;
  return true;
}

function linha(d) {
  const ext = extensao(d.nome);
  const tipo = TIPOS[ext] ?? { classe: "outro", glifo: "glifo-docx.svg" };
  const projeto = d.projetoId ? estado.projetos.get(d.projetoId)?.nome : "Pessoal";
  const autor = d.autor || estado.pessoas.get(d.donoId)?.nome || "—";
  const gerir = podeGerir(d);

  return `
    <tr>
      <td>
        <div class="documento">
          <span class="documento__icone${tipo.classe ? ` documento__icone--${tipo.classe}` : ""}">
            <img src="../assets/icons/${tipo.glifo}" alt="" width="30" height="30">
          </span>
          <div>
            <p class="documento__nome"><button class="documento__abrir" type="button" data-acao="descarregar" data-id="${d.id}" title="Descarregar">${esc(d.nome)}</button></p>
            <p class="documento__tamanho">${tamanhoFicheiro(d.tamanho)}</p>
          </div>
        </div>
      </td>
      <td>${d.projetoId ? `<a class="link" href="projetos.html?id=${d.projetoId}">${esc(projeto ?? "")}</a>` : "Pessoal"}</td>
      <td class="documento__tipo">${ext || "—"}</td>
      <td>${esc(autor)}</td>
      <td>${dataCompleta(d.modificadoEm)}</td>
      <td>
        <div class="menu">
          <button class="botao-menu" type="button" aria-haspopup="true" aria-expanded="false" aria-label="Opções de ${esc(d.nome)}" data-menu="${d.id}">
            <img src="../assets/icons/menu-vertical.svg" alt="" width="8" height="24">
          </button>
          <div class="menu__lista" hidden>
            <button class="menu__item" type="button" data-acao="descarregar" data-id="${d.id}">Descarregar</button>
            ${gerir ? `<button class="menu__item" type="button" data-acao="renomear" data-id="${d.id}">Mudar nome</button>
            <button class="menu__item menu__item--perigo" type="button" data-acao="apagar" data-id="${d.id}">Apagar</button>` : ""}
          </div>
        </div>
      </td>
    </tr>`;
}

function render() {
  const visiveis = estado.documentos.filter(filtrar);
  linhas.innerHTML = visiveis.length
    ? visiveis.map(linha).join("")
    : '<tr><td colspan="6" class="vazio">Nenhum documento encontrado.</td></tr>';
}

// --- Menu de opções -------------------------------------------------------

function fecharMenus() {
  document.querySelectorAll(".menu__lista").forEach((m) => (m.hidden = true));
  document.querySelectorAll("[data-menu]").forEach((b) => b.setAttribute("aria-expanded", "false"));
}

async function executar(acao, id) {
  const doc = estado.documentos.find((d) => d.id === id);
  fecharMenus();

  if (acao === "descarregar") {
    try {
      aviso(`A descarregar «${doc.nome}»…`);
      await descarregarDocumento(doc);
    } catch (erro) {
      aviso(erro.message);
    }
  }

  if (acao === "renomear") {
    estado.renomearId = id;
    formNome.nome.value = doc.nome;
    document.getElementById("erro-novo-nome").textContent = "";
    dialogoNome.showModal();
    // Seleciona o nome sem a extensão, como no explorador de ficheiros
    const ponto = doc.nome.lastIndexOf(".");
    formNome.nome.setSelectionRange(0, ponto > 0 ? ponto : doc.nome.length);
  }

  if (acao === "apagar" && (await confirmar(`Apagar «${doc.nome}»? Esta ação não pode ser desfeita.`, "Apagar"))) {
    try {
      await apagarDocumento(id);
      estado.documentos = estado.documentos.filter((d) => d.id !== id);
      render();
      aviso("Documento apagado.");
    } catch (erro) {
      aviso(`Não foi possível apagar: ${erro.message}`);
    }
  }
}

// --- Carregar -------------------------------------------------------------

const envio = {
  caixa: document.querySelector("[data-envio]"),
  trilho: document.querySelector("[data-envio-trilho]"),
  barra: document.querySelector("[data-envio-barra]"),
  texto: document.querySelector("[data-envio-texto]"),
  erro: document.querySelector("[data-erro-envio]"),
  botao: document.querySelector("[data-botao-carregar]"),
};

function mostrarProgresso(pct, texto = `${pct}%`) {
  envio.caixa.hidden = false;
  envio.barra.style.width = `${pct}%`;
  envio.trilho.setAttribute("aria-valuenow", String(pct));
  envio.texto.textContent = texto;
}

function abrirCarregar(ficheiros) {
  estado.pendentes = [...ficheiros];
  const nomes = estado.pendentes.map((f) => `${f.name} (${tamanhoFicheiro(f.size)})`).join(", ");
  document.querySelector("[data-ficheiros-escolhidos]").textContent =
    estado.pendentes.length === 1 ? nomes : `${estado.pendentes.length} ficheiros: ${nomes}`;
  envio.caixa.hidden = true;
  envio.erro.hidden = true;
  envio.botao.disabled = false;
  // Começa no projeto que estás a filtrar (ou em "Pessoais"), e não na escolha da vez anterior
  formCarregar.projetoId.value = estado.projeto;
  dialogoCarregar.showModal();
}

async function confirmarCarregar(e) {
  e.preventDefault();
  const projetoId = Number(formCarregar.projetoId.value) || null;
  const total = estado.pendentes.length;
  envio.botao.disabled = true;
  envio.erro.hidden = true;
  let enviados = 0;
  try {
    for (const [i, f] of estado.pendentes.entries()) {
      const prefixo = total > 1 ? `${i + 1}/${total} · ` : "";
      mostrarProgresso(0, `${prefixo}0%`);
      const doc = await carregarDocumento({ ficheiro: f, projetoId }, (pct) => mostrarProgresso(pct, `${prefixo}${pct}%`));
      estado.documentos.unshift(doc);
      enviados++;
    }
    aviso(total === 1 ? "Documento carregado." : `${total} documentos carregados.`);
    dialogoCarregar.close();
  } catch (erro) {
    envio.erro.textContent = enviados ? `${enviados} de ${total} enviados. ${erro.message}` : erro.message;
    envio.erro.hidden = false;
    envio.botao.disabled = false;
  } finally {
    inputFicheiro.value = "";
    render();
  }
}

// --- Arranque -------------------------------------------------------------

function ativarSeparadores() {
  const separadores = [...document.querySelectorAll("[data-separador]")];
  const escolher = (alvo) => {
    for (const s of separadores) {
      s.setAttribute("aria-selected", String(s === alvo));
      s.tabIndex = s === alvo ? 0 : -1;
    }
    document.getElementById("tabela-documentos").setAttribute("aria-labelledby", alvo.id);
    estado.separador = alvo.dataset.separador;
    render();
  };

  for (const [i, s] of separadores.entries()) {
    s.addEventListener("click", () => escolher(s));
    s.addEventListener("keydown", (e) => {
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!passo) return;
      const outro = separadores[(i + passo + separadores.length) % separadores.length];
      escolher(outro);
      outro.focus();
    });
  }
}

function ligarEventos() {
  document.querySelector("[data-pesquisa]").addEventListener("submit", (e) => e.preventDefault());
  document.getElementById("pesquisa").addEventListener("input", (e) => {
    estado.texto = e.target.value.trim().toLowerCase();
    render();
  });
  document.querySelector("[data-filtro-projeto]").addEventListener("change", (e) => {
    estado.projeto = e.target.value;
    render();
  });

  document.querySelector("[data-carregar]").addEventListener("click", () => inputFicheiro.click());
  inputFicheiro.addEventListener("change", () => {
    if (inputFicheiro.files.length) abrirCarregar(inputFicheiro.files);
  });
  formCarregar.addEventListener("submit", confirmarCarregar);

  formNome.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nome = formNome.nome.value.trim();
    if (!nome) {
      document.getElementById("erro-novo-nome").textContent = "O nome não pode ficar vazio.";
      return;
    }
    try {
      const atualizado = await renomearDocumento(estado.renomearId, nome);
      Object.assign(estado.documentos.find((d) => d.id === estado.renomearId), atualizado);
      dialogoNome.close();
      render();
      aviso("Nome alterado.");
    } catch (erro) {
      document.getElementById("erro-novo-nome").textContent = erro.message;
    }
  });

  for (const botao of document.querySelectorAll("dialog [data-cancelar]")) {
    botao.addEventListener("click", () => botao.closest("dialog").close());
  }

  linhas.addEventListener("click", (e) => {
    const acao = e.target.closest("[data-acao]");
    if (acao) return executar(acao.dataset.acao, Number(acao.dataset.id));

    const botao = e.target.closest("[data-menu]");
    if (!botao) return;
    const lista = botao.nextElementSibling;
    const abrir = lista.hidden;
    fecharMenus();
    lista.hidden = !abrir;
    botao.setAttribute("aria-expanded", String(abrir));
    if (abrir) lista.querySelector("button").focus();
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".menu")) fecharMenus();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fecharMenus();
  });
}

async function iniciar() {
  const [documentos, projetos, eu, pessoas] = await Promise.all([
    getDocumentos(), getProjetos(), getUtilizadorAtual(), getUtilizadores().catch(() => []),
  ]);
  estado.projetos = porId(projetos);
  estado.pessoas = porId(pessoas);
  estado.eu = eu;

  const opcoes = projetos.filter((p) => !p.arquivado).map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join("");
  document.getElementById("carregar-projeto").insertAdjacentHTML("beforeend", opcoes);
  document.querySelector("[data-filtro-projeto]").insertAdjacentHTML("beforeend",
    projetos.map((p) => `<option value="${p.id}">Projeto: ${esc(p.nome)}</option>`).join(""));

  const params = new URLSearchParams(location.search);
  estado.projeto = params.get("projeto") ?? "";
  document.querySelector("[data-filtro-projeto]").value = estado.projeto;

  ativarSeparadores();

  if (documentos === null) {
    document.querySelector("[data-indisponivel]").hidden = false;
    document.querySelector("[data-carregar]").disabled = true;
    linhas.innerHTML = '<tr><td colspan="6" class="vazio">Sem documentos.</td></tr>';
    return;
  }
  estado.documentos = documentos;
  ligarEventos();
  render();
  // ?carregar=1 (vindo de outra página): o browser só abre o seletor de ficheiros com um clique
  // do utilizador, por isso o foco fica no botão "Carregar documento", pronto a carregar no Enter
  if (params.get("carregar")) document.querySelector("[data-carregar]").focus();
}

iniciar().catch((erro) => {
  console.error(erro);
  linhas.innerHTML = '<tr><td colspan="6" class="erro-carregar" role="alert">Não foi possível carregar os documentos. Tenta novamente.</td></tr>';
});