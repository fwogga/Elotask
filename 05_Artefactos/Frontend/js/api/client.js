// Único sítio onde as páginas vão buscar e guardar dados.
//
// Servidor (Node + MySQL), sempre através do balanceador do backend:
//  - parte principal (raiz): login, equipas, projetos, tarefas, checklists,
//    eventos do calendário, histórico
//  - parte de comunicação (/api): utilizadores, mensagens, canais, chamadas, reuniões,
//    notificações, lembretes, assistente IA
// Se uma rota nova não existir no servidor (404), a página mostra
// «Esta funcionalidade ainda não está disponível no servidor.» em vez de dados falsos.
// Se o servidor não responder, tudo usa os dados de exemplo.
// As páginas não sabem de onde vêm os dados.
import * as seeds from "../mocks/dados.js";

// "auto": usa o servidor se estiver ligado, senão os dados de exemplo
// "api": usa sempre o servidor   |   "mocks": usa sempre os dados de exemplo
const MODO = "auto";
// Os pedidos vão sempre para o balanceador do backend (8081), que os reparte pelos dois servidores.
const SERVIDORES = [`${location.protocol}//${location.hostname}:8081`];
let API_PRINCIPAL = SERVIDORES.at(-1);
let API_URL = `${API_PRINCIPAL}/api`;
const CHAVE = "elotask-mocks-v2";
const CHAVE_SESSAO = "elotask-sessao";

// --- Ligação aos backends -------------------------------------------------

let escolha = null;

// Uma vez por página: o primeiro endereço que responder passa a ser o usado (no modo "auto")
function escolherServidor() {
  escolha ??= (async () => {
    if (MODO === "mocks") return false;
    for (const servidor of SERVIDORES) {
      const ok = await fetch(`${servidor}/api/health`, { signal: AbortSignal.timeout(1500) })
        .then((r) => r.ok)
        .catch(() => false);
      if (ok) {
        API_PRINCIPAL = servidor;
        API_URL = `${servidor}/api`;
        return true;
      }
    }
    return MODO === "api";
  })();
  return escolha;
}

export const usarApi = () => escolherServidor();
// A parte principal e a de comunicação estão no mesmo servidor
export const usarPrincipal = usarApi;

// "Manter sessão iniciada" guarda no localStorage; sem isso a sessão acaba ao fechar o browser
function lerSessao() {
  for (const armazem of [sessionStorage, localStorage]) {
    try {
      const sessao = JSON.parse(armazem.getItem(CHAVE_SESSAO));
      if (sessao) return sessao;
    } catch {
      // armazenamento indisponível
    }
  }
  return null;
}

function guardarSessao(sessao, manter = true) {
  try {
    localStorage.removeItem(CHAVE_SESSAO);
    sessionStorage.removeItem(CHAVE_SESSAO);
    if (sessao) (manter ? localStorage : sessionStorage).setItem(CHAVE_SESSAO, JSON.stringify(sessao));
  } catch {
    // sem armazenamento a sessão não sobrevive a um F5
  }
}

// Lê a validade do JWT sem o verificar (a verificação é feita no servidor)
function tokenExpirado(token) {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(base64));
    return Boolean(exp) && exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

// "ativa", "expirou" ou "nenhuma"; as páginas privadas só abrem com sessão ativa
export function estadoSessao() {
  const sessao = lerSessao();
  if (!sessao) return "nenhuma";
  if (sessao.token && tokenExpirado(sessao.token)) {
    guardarSessao(null);
    return "expirou";
  }
  return "ativa";
}

export const temSessao = () => estadoSessao() === "ativa";

const AINDA_NAO = "Esta funcionalidade ainda não está disponível no servidor.";

// Para rotas que o backend ainda não tem: um 404 passa a «ainda não disponível»
async function seExistir(acao) {
  if (!(await usarApi())) throw new Error(AINDA_NAO);
  try {
    return await acao();
  } catch (erro) {
    if (erro.status === 404 || erro.status === 405) throw new Error(AINDA_NAO);
    throw erro;
  }
}

// raiz = true para as rotas da parte principal (/projetos...); as outras ficam em /api
async function pedido(rota, { metodo = "GET", corpo, formulario, raiz = false, keepalive = false } = {}) {
  await escolherServidor();
  const base = raiz ? API_PRINCIPAL : API_URL;
  const sessao = lerSessao();
  const cabecalhos = { Accept: "application/json" };
  if (sessao?.token) cabecalhos.Authorization = `Bearer ${sessao.token}`;
  if (corpo) cabecalhos["Content-Type"] = "application/json";

  const resposta = await fetch(`${base}${rota}`, {
    method: metodo,
    headers: cabecalhos,
    body: formulario ?? (corpo ? JSON.stringify(corpo) : undefined),
    keepalive,
  });
  const json = await resposta.json().catch(() => null);

  // Token inválido ou expirado numa página privada: volta ao login
  if (resposta.status === 401 && sessao?.token) {
    guardarSessao(null);
    location.href = "login.html?expirou=1";
  }
  if (!resposta.ok) {
    const erro = new Error(json?.erro ?? json?.mensagem ?? `Erro ${resposta.status} em ${rota}`);
    erro.status = resposta.status;
    erro.detalhes = json?.detalhes;
    throw erro;
  }
  return json?.dados ?? json;
}

const principal = (rota, opcoes = {}) => pedido(rota, { ...opcoes, raiz: true });

// O backend usa "AAAA-MM-DD HH:MM:SS" em hora local; as páginas usam ISO
const daBd = (texto) => (texto ? new Date(texto.replace(" ", "T")).toISOString() : null);

function paraBd(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

const CORES_AVATAR = ["primaria", "violeta", "menta", "laranja"];

const pessoaDaApi = (u) => ({
  id: u.id_utilizador,
  nome: u.nome,
  email: u.email,
  telefone: u.telefone,
  funcao: u.cargo || (u.tipo_utilizador === "admin" ? "Administrador" : "Colaborador"),
  tipo: u.tipo_utilizador,
  estado: u.estado,
  numeroEstudante: u.numero_estudante ?? "",
  curso: u.curso ?? "",
  // A foto é servida pelo backend (/uploads/perfis/...), não pelo frontend
  foto: u.foto_perfil ? new URL(u.foto_perfil, API_PRINCIPAL).href : null,
  cor: CORES_AVATAR[(u.id_utilizador - 1) % CORES_AVATAR.length],
});

// Uma mensagem só com ficheiro é enviada com o nome do ficheiro como texto; aqui esconde-se
const mensagemDaApi = (m) => ({
  id: m.id_mensagem,
  conversaId: m.id_conversa,
  autorId: m.id_remetente,
  texto: m.anexos?.length && m.conteudo === m.anexos[0].nome_ficheiro ? "" : m.conteudo ?? "",
  enviadaEm: daBd(m.data_envio),
  ...(m.anexos?.length ? { anexo: { id: m.anexos[0].id_anexo, nome: m.anexos[0].nome_ficheiro, tamanho: m.anexos[0].tamanho_bytes } } : {}),
});

const reuniaoDaApi = (r) => ({
  id: r.id_reuniao,
  titulo: r.titulo,
  descricao: r.descricao ?? "",
  inicio: daBd(r.data_inicio),
  fim: daBd(r.data_fim),
  local: r.link_reuniao || r.localizacao || "",
  projetoId: r.id_projeto ?? null,
  organizadorId: r.id_criador,
  estado: r.estado,
  participantes: (r.participantes ?? []).map((p) => p.id_utilizador),
});

// --- Store dos mocks ------------------------------------------------------

function estadoInicial() {
  return structuredClone({
    utilizadorAtualId: seeds.utilizadorAtualId,
    utilizadores: seeds.utilizadores,
    projetos: seeds.projetos,
    tarefas: seeds.tarefas,
    reunioes: seeds.reunioes,
    conversas: seeds.conversas,
    mensagens: seeds.mensagens,
    naoLidas: seeds.naoLidas,
    documentos: seeds.documentos,
    equipas: seeds.equipas,
    convites: seeds.convites,
    notificacoes: seeds.notificacoes,
    conversasIa: [],
  });
}

function carregar() {
  try {
    const guardado = localStorage.getItem(CHAVE);
    // Junta com o estado inicial para não faltarem listas novas
    if (guardado) return { ...estadoInicial(), ...JSON.parse(guardado) };
  } catch {
    // localStorage indisponível (ex.: modo privado): usa só memória
  }
  return estadoInicial();
}

let db = carregar();

function guardar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(db));
  } catch {
    // sem localStorage os dados ficam só até recarregar a página
  }
}

// Repõe os dados de exemplo (útil antes de uma demonstração)
export function reporDados() {
  db = estadoInicial();
  guardar();
}

const proximoId = (lista) => Math.max(0, ...lista.map((x) => x.id)) + 1;
const copia = (dados) => Promise.resolve(structuredClone(dados));
const naoEncontrado = (o) => Promise.reject(new Error(`${o} não encontrado`));

function comProgresso(projeto) {
  const doProjeto = db.tarefas.filter((t) => t.projetoId === projeto.id);
  const concluidas = doProjeto.filter((t) => t.estado === "concluida").length;
  return {
    ...projeto,
    progresso: doProjeto.length ? Math.round((concluidas / doProjeto.length) * 100) : 0,
    tarefasPendentes: doProjeto.length - concluidas,
  };
}

const eHoje = (iso) => new Date(iso).toDateString() === new Date().toDateString();

// --- Utilizadores ---------------------------------------------------------

// gestor = criou pelo menos uma equipa;
// cada projeto tem o seu gestor em projeto.gestorId
export async function getUtilizadorAtual() {
  if (await usarApi()) {
    const [eu, naoLidas, { equipas }] = await Promise.all([
      pedido("/utilizadores/eu"),
      pedido("/notificacoes/nao-lidas"),
      principal("/equipas"),
    ]);
    return {
      ...pessoaDaApi(eu),
      gestor: equipas.some((e) => e.id_criador === eu.id_utilizador),
      naoLidas: { notificacoes: naoLidas.total },
    };
  }
  const eu = db.utilizadores.find((u) => u.id === db.utilizadorAtualId);
  const totalNaoLidas = Object.values(db.naoLidas).reduce((a, b) => a + b, 0);
  const notificacoes = db.notificacoes.filter((n) => !n.lida).length;
  return copia({ ...eu, gestor: true, naoLidas: { mensagens: totalNaoLidas, notificacoes } });
}

export async function getUtilizadores() {
  if (await usarApi()) return (await pedido("/utilizadores")).map(pessoaDaApi);
  return copia(db.utilizadores);
}

// --- Sessão ---------------------------------------------------------------

// Aceita "ana.silva" sem o @. Sem servidor entra nos dados de exemplo só com o email.
export async function iniciarSessao({ identificador, palavra, manter = true }) {
  const procura = identificador.trim().toLowerCase();
  const email = procura.includes("@") ? procura : `${procura}@elotask.pt`;

  if (await usarApi()) {
    const r = await principal("/autenticacao/login", { metodo: "POST", corpo: { email, password: palavra } });
    guardarSessao({ id: r.utilizador.id_utilizador, token: r.token }, manter);
    return pessoaDaApi(r.utilizador);
  }
  const u = db.utilizadores.find((x) => x.email === email);
  if (!u) throw new Error("Email ou palavra-passe incorretos.");
  db.utilizadorAtualId = u.id;
  guardar();
  guardarSessao({ id: u.id }, manter);
  return copia(u);
}

export async function registar({ nome, email, telefone, numeroEstudante, curso, palavra }) {
  if (await usarApi()) {
    const corpo = { nome, email, telefone, numero_estudante: numeroEstudante, curso, palavra };
    return pessoaDaApi(await pedido("/auth/registar", { metodo: "POST", corpo }));
  }
  if (db.utilizadores.some((u) => u.email === email)) throw new Error("Já existe uma conta com este email.");
  const id = proximoId(db.utilizadores);
  const novo = {
    id, nome, email, telefone, numeroEstudante, curso,
    funcao: "Estudante",
    tipo: "colaborador",
    estado: "ativo",
    cor: CORES_AVATAR[db.utilizadores.length % CORES_AVATAR.length],
  };
  db.utilizadores.push(novo);
  guardar();
  return copia(novo);
}

// Nome, email e telefone já existem no backend; número de estudante e curso ainda não
export async function atualizarPerfil({ nome, email, telefone, numeroEstudante, curso }) {
  if (await usarApi()) {
    const atual = await pedido("/utilizadores/eu");
    await principal("/utilizadores/meu-perfil", { metodo: "PATCH", corpo: { nome, email, telefone } });
    const academicoMudou = (numeroEstudante ?? "") !== (atual.numero_estudante ?? "") || (curso ?? "") !== (atual.curso ?? "");
    if (academicoMudou) {
      try {
        await principal("/utilizadores/meu-perfil", { metodo: "PATCH", corpo: { numero_estudante: numeroEstudante, curso } });
      } catch (erro) {
        if (erro.status === 400 || erro.status === 404) {
          throw new Error(`Nome, email e telefone guardados. O número de estudante e o curso: ${AINDA_NAO.toLowerCase()}`);
        }
        throw erro;
      }
    }
    return pessoaDaApi(await pedido("/utilizadores/eu"));
  }
  const eu = db.utilizadores.find((u) => u.id === db.utilizadorAtualId);
  if (db.utilizadores.some((u) => u.email === email && u.id !== eu.id)) throw new Error("Já existe uma conta com este email.");
  Object.assign(eu, { nome, email, telefone, numeroEstudante, curso });
  guardar();
  return copia(eu);
}

export function enviarFotoPerfil(ficheiro) {
  const formulario = new FormData();
  formulario.append("foto", ficheiro);
  return seExistir(() => principal("/utilizadores/meu-perfil/foto", { metodo: "POST", formulario }));
}

// Recuperar e alterar a palavra-passe
export const pedirRecuperacao = (email) =>
  seExistir(() => principal("/autenticacao/recuperar", { metodo: "POST", corpo: { email } }));

export const redefinirPalavraPasse = (token, password) =>
  seExistir(() => principal("/autenticacao/redefinir", { metodo: "POST", corpo: { token, password } }));

export const alterarPalavraPasse = (atual, nova) =>
  seExistir(() => principal("/utilizadores/meu-perfil/palavra-passe", { metodo: "PATCH", corpo: { password_atual: atual, password_nova: nova } }));

export function terminarSessao() {
  guardarSessao(null);
  return Promise.resolve(null);
}

// --- Dashboard ------------------------------------------------------------

export async function getResumo() {
  const [projetos, tarefas, reunioes, pessoas] = await Promise.all([getProjetos(), getTarefas(), getReunioes(), getUtilizadores()]);
  return {
    projetosAtivos: projetos.filter((p) => p.estado !== "concluido").length,
    tarefasPendentes: tarefas.filter((t) => t.estado !== "concluida").length,
    reunioesHoje: reunioes.filter((r) => eHoje(r.inicio)).length,
    membrosEquipa: pessoas.length,
  };
}

// --- Projetos --------------------------------------------------------------

const ESTADO_PROJETO = { em_curso: "em_andamento", planeado: "planeamento", concluido: "concluido", suspenso: "planeamento", cancelado: "concluido" };
const ICONES_PROJETO = ["proj-globe.svg", "proj-mobile.svg", "proj-megafone.svg", "proj-pesquisa.svg"];

function projetoDaApi(p, tarefas, membros = []) {
  const doProjeto = tarefas.filter((t) => t.projetoId === p.id_projeto);
  const concluidas = doProjeto.filter((t) => t.estado === "concluida").length;
  return {
    id: p.id_projeto,
    nome: p.nome,
    descricao: p.descricao ?? "",
    objetivos: [],
    estado: ESTADO_PROJETO[p.estado] ?? "planeamento",
    inicio: p.data_inicio,
    fim: p.data_fim,
    icone: ICONES_PROJETO[(p.id_projeto - 1) % ICONES_PROJETO.length],
    cor: "",
    gestorId: p.id_criador,
    equipaId: p.id_equipa ?? null,
    equipa: p.nome_equipa ?? null,
    arquivado: Boolean(p.arquivado),
    estadoBd: p.estado,
    membros,
    progresso: doProjeto.length ? Math.round((concluidas / doProjeto.length) * 100) : 0,
    tarefasPendentes: doProjeto.length - concluidas,
  };
}

export async function getProjetos() {
  if (await usarPrincipal()) {
    const [{ projetos }, tarefas] = await Promise.all([principal("/projetos"), getTarefas()]);
    return projetos.map((p) => projetoDaApi(p, tarefas));
  }
  return copia(db.projetos.map(comProgresso).map(projetoMock));
}

const projetoMock = (p) => ({ equipaId: 1, arquivado: false, ...p, equipa: db.equipas.find((e) => e.id === (p.equipaId ?? 1))?.nome ?? null });

const ESTADO_PROJETO_BD = { em_andamento: "em_curso", planeamento: "planeado", concluido: "concluido" };

// O projeto fica ligado à equipa (id_equipa) e os membros da equipa
// são adicionados ao projeto um a um, para o projeto ficar com o grupo certo
export async function criarProjeto({ nome, descricao, inicio, fim, equipaId }) {
  if (await usarPrincipal()) {
    const r = await principal("/projetos", {
      metodo: "POST",
      corpo: { nome, descricao, data_inicio: inicio, data_fim: fim, id_equipa: equipaId },
    });
    const id = r.id_projeto ?? r.projeto?.id_projeto;
    if (equipaId && id) {
      const eu = lerSessao()?.id;
      const { membros } = await principal(`/equipas/${equipaId}/membros`);
      for (const m of membros.filter((x) => x.id_utilizador !== eu)) {
        await principal(`/projetos/${id}/membros`, { metodo: "POST", corpo: { id_utilizador: m.id_utilizador, funcao: "Membro" } }).catch(() => {});
      }
    }
    return { id, nome };
  }
  const membros = db.membrosEquipa?.[equipaId] ?? [db.utilizadorAtualId];
  const projeto = {
    id: proximoId(db.projetos), nome, descricao, objetivos: [], estado: "planeamento", inicio, fim,
    icone: ICONES_PROJETO[db.projetos.length % ICONES_PROJETO.length], cor: "", gestorId: db.utilizadorAtualId,
    membros: [...new Set([db.utilizadorAtualId, ...membros])], equipaId: Number(equipaId), arquivado: false,
  };
  db.projetos.push(projeto);
  guardar();
  return copia(projeto);
}

export async function editarProjeto(id, { nome, descricao, inicio, fim, estado }) {
  if (await usarPrincipal()) {
    return principal(`/projetos/${id}`, {
      metodo: "PUT",
      corpo: { nome, descricao, data_inicio: inicio, data_fim: fim, estado: ESTADO_PROJETO_BD[estado] ?? estado },
    });
  }
  Object.assign(db.projetos.find((p) => p.id === Number(id)), { nome, descricao, inicio, fim, estado });
  guardar();
  return null;
}

export async function arquivarProjeto(id, arquivar = true) {
  if (await usarPrincipal()) {
    return seExistir(() => principal(`/projetos/${id}/arquivo`, { metodo: "PUT", corpo: { arquivado: arquivar } }));
  }
  db.projetos.find((p) => p.id === Number(id)).arquivado = arquivar;
  guardar();
  return null;
}

export async function getProjeto(id) {
  if (await usarPrincipal()) {
    const [{ projeto }, { membros }, tarefas] = await Promise.all([
      principal(`/projetos/${id}`),
      principal(`/projetos/${id}/membros`),
      getTarefas(),
    ]);
    return projetoDaApi(projeto, tarefas, membros.map((m) => m.id_utilizador));
  }
  const projeto = db.projetos.find((p) => p.id === Number(id));
  return projeto ? copia(projetoMock(comProgresso(projeto))) : naoEncontrado("Projeto");
}

// Quem pode ser responsável por tarefas do projeto: o criador e os membros ativos
export async function getMembrosProjeto(id) {
  if (await usarPrincipal()) {
    const [{ projeto }, { membros }] = await Promise.all([principal(`/projetos/${id}`), principal(`/projetos/${id}/membros`)]);
    return [...new Set([projeto.id_criador, ...membros.map((m) => m.id_utilizador)])];
  }
  return db.projetos.find((p) => p.id === Number(id))?.membros ?? [];
}

// --- Tarefas ---------------------------------------------------------------

// Na base de dados: pendente / em_curso / concluida; no quadro: por_fazer / em_progresso / concluida
const ESTADO_TAREFA = { pendente: "por_fazer", em_curso: "em_progresso", concluida: "concluida" };
const ESTADO_TAREFA_BD = { por_fazer: "pendente", em_progresso: "em_curso", concluida: "concluida" };

// As rotas das tarefas precisam do projeto; guarda-se aqui de que projeto é cada tarefa
const projetoDaTarefa = new Map();

async function tarefasDaApi() {
  const { projetos } = await principal("/projetos");
  const porProjeto = await Promise.all(projetos.map((p) => principal(`/projetos/${p.id_projeto}/tarefas`)));
  const lista = porProjeto.flatMap((r) => r.tarefas).filter((t) => t.estado !== "cancelada");
  const responsaveis = await Promise.all(
    lista.map((t) => principal(`/projetos/${t.id_projeto}/tarefas/${t.id_tarefa}/responsaveis`))
  );
  return lista.map((t, i) => {
    projetoDaTarefa.set(t.id_tarefa, t.id_projeto);
    return {
      id: t.id_tarefa,
      titulo: t.titulo,
      descricao: t.descricao ?? "",
      projetoId: t.id_projeto,
      responsaveis: responsaveis[i].responsaveis.map((r) => r.id_utilizador),
      prazo: t.prazo ?? chaveHoje(),
      prioridade: t.prioridade === "urgente" ? "alta" : t.prioridade,
      estado: ESTADO_TAREFA[t.estado] ?? "por_fazer",
    };
  });
}

function chaveHoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function getTarefas() {
  if (await usarPrincipal()) return tarefasDaApi();
  return copia(db.tarefas);
}

export async function getTarefasRecentes() {
  const pendentes = (await getTarefas())
    .filter((t) => t.estado !== "concluida")
    .sort((a, b) => a.prazo.localeCompare(b.prazo));
  return pendentes.slice(0, 3);
}

async function definirResponsaveis(projetoId, tarefaId, novos, atuais = []) {
  const rota = `/projetos/${projetoId}/tarefas/${tarefaId}/responsaveis`;
  for (const id of novos.filter((x) => !atuais.includes(x))) {
    await principal(rota, { metodo: "POST", corpo: { id_utilizador: id } });
  }
  for (const id of atuais.filter((x) => !novos.includes(x))) {
    await principal(`${rota}/${id}`, { metodo: "DELETE" });
  }
}

export async function criarTarefa(dados) {
  if (await usarPrincipal()) {
    const r = await principal(`/projetos/${dados.projetoId}/tarefas`, {
      metodo: "POST",
      corpo: { titulo: dados.titulo, descricao: dados.descricao, prioridade: dados.prioridade, prazo: dados.prazo },
    });
    const id = r.id_tarefa ?? r.tarefa?.id_tarefa;
    projetoDaTarefa.set(id, dados.projetoId);
    await definirResponsaveis(dados.projetoId, id, dados.responsaveis ?? []);
    if (dados.estado && dados.estado !== "por_fazer") {
      await principal(`/projetos/${dados.projetoId}/tarefas/${id}/estado`, { metodo: "PUT", corpo: { estado: ESTADO_TAREFA_BD[dados.estado] } });
    }
    return { estado: "por_fazer", ...dados, id };
  }
  const tarefa = { estado: "por_fazer", ...dados, id: proximoId(db.tarefas) };
  db.tarefas.push(tarefa);
  guardar();
  return copia(tarefa);
}

// Mudar de projeto não é possível na API; a tarefa fica no projeto onde foi criada
export async function atualizarTarefa(id, alteracoes) {
  if (await usarPrincipal()) {
    const projetoId = projetoDaTarefa.get(id);
    const base = `/projetos/${projetoId}/tarefas/${id}`;
    if (alteracoes.titulo !== undefined) {
      const { tarefa } = await principal(base);
      await principal(base, {
        metodo: "PUT",
        corpo: { titulo: alteracoes.titulo, descricao: alteracoes.descricao ?? tarefa.descricao, prioridade: alteracoes.prioridade, data_inicio: tarefa.data_inicio, prazo: alteracoes.prazo },
      });
    }
    if (alteracoes.estado) {
      await principal(`${base}/estado`, { metodo: "PUT", corpo: { estado: ESTADO_TAREFA_BD[alteracoes.estado] } });
    }
    if (alteracoes.responsaveis) {
      const { responsaveis } = await principal(`${base}/responsaveis`);
      await definirResponsaveis(projetoId, id, alteracoes.responsaveis, responsaveis.map((r) => r.id_utilizador));
    }
    return { ...alteracoes, id, projetoId };
  }
  const tarefa = db.tarefas.find((t) => t.id === id);
  if (!tarefa) return naoEncontrado("Tarefa");
  Object.assign(tarefa, alteracoes);
  guardar();
  return copia(tarefa);
}

export async function apagarTarefa(id) {
  if (await usarPrincipal()) {
    await principal(`/projetos/${projetoDaTarefa.get(id)}/tarefas/${id}`, { metodo: "DELETE" });
    return null;
  }
  db.tarefas = db.tarefas.filter((t) => t.id !== id);
  guardar();
  return null;
}

// --- Reuniões -------------------------------------------------------------

export async function getReunioes() {
  if (await usarApi()) {
    // A lista não traz os participantes: pede o detalhe de cada reunião
    const lista = await pedido("/reunioes");
    const detalhes = await Promise.all(lista.map((r) => pedido(`/reunioes/${r.id_reuniao}`)));
    return detalhes
      .filter((r) => r.estado !== "cancelada")
      .map(reuniaoDaApi)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  }
  return copia([...db.reunioes].sort((a, b) => a.inicio.localeCompare(b.inicio)));
}

export async function getProximasReunioes() {
  const agora = new Date().toISOString();
  return (await getReunioes()).filter((r) => r.fim >= agora).slice(0, 2);
}

export async function criarReuniao(dados) {
  if (await usarApi()) {
    const online = /^https?:\/\//.test(dados.local);
    const eu = lerSessao()?.id;
    const r = await pedido("/reunioes", {
      metodo: "POST",
      corpo: {
        titulo: dados.titulo,
        descricao: dados.descricao,
        data_inicio: paraBd(dados.inicio),
        data_fim: paraBd(dados.fim),
        tipo_reuniao: online ? "online" : "presencial",
        ...(online ? { link_reuniao: dados.local } : { localizacao: dados.local }),
        participantes: dados.participantes.filter((id) => id !== eu),
        id_projeto: dados.projetoId,
      },
    });
    return reuniaoDaApi(r);
  }
  const reuniao = { ...dados, id: proximoId(db.reunioes), organizadorId: db.utilizadorAtualId };
  db.reunioes.push(reuniao);
  guardar();
  return copia(reuniao);
}

// --- Mensagens ------------------------------------------------------------

export async function getConversas() {
  if (await usarApi()) {
    const lista = await pedido("/conversas");
    const completas = await Promise.all(lista.map(async (c) => {
      const [detalhe, mensagens] = await Promise.all([
        pedido(`/conversas/${c.id_conversa}`),
        pedido(`/conversas/${c.id_conversa}/mensagens?limite=1`),
      ]);
      const ultima = mensagens.mensagens.at(-1);
      return {
        id: c.id_conversa,
        tipo: c.tipo === "grupo" ? "grupo" : "direta",
        nome: c.nome,
        membros: detalhe.membros.map((m) => m.id_utilizador),
        ultima: ultima ? mensagemDaApi(ultima) : null,
        naoLidas: 0,
      };
    }));
    return completas.sort((a, b) => (b.ultima?.enviadaEm ?? "").localeCompare(a.ultima?.enviadaEm ?? ""));
  }
  const lista = db.conversas.filter((c) => c.membros.includes(db.utilizadorAtualId)).map((c) => {
    const msgs = db.mensagens.filter((m) => m.conversaId === c.id);
    return { ...c, ultima: msgs.at(-1) ?? null, naoLidas: db.naoLidas[c.id] ?? 0 };
  });
  lista.sort((a, b) => (b.ultima?.enviadaEm ?? "").localeCompare(a.ultima?.enviadaEm ?? ""));
  return copia(lista);
}

// Conversa direta com uma pessoa; se já existir, o servidor devolve essa
export async function conversaCom(pessoaId) {
  if (await usarApi()) {
    const c = await pedido("/conversas", { metodo: "POST", corpo: { tipo: "individual", participantes: [pessoaId] } });
    return c.id_conversa;
  }
  const eu = db.utilizadorAtualId;
  let c = db.conversas.find((x) => x.tipo === "direta" && x.membros.includes(eu) && x.membros.includes(pessoaId));
  if (!c) {
    c = { id: proximoId(db.conversas), tipo: "direta", membros: [eu, pessoaId] };
    db.conversas.push(c);
    guardar();
  }
  return c.id;
}

// canal = true quando o id é de um canal de equipa e não de uma conversa
const rotaMensagens = (id, canal) => `/${canal ? "canais" : "conversas"}/${id}/mensagens`;

export async function getMensagens(conversaId, canal = false) {
  if (await usarApi()) {
    const { mensagens } = await pedido(`${rotaMensagens(conversaId, canal)}?limite=100`);
    return mensagens.map(mensagemDaApi);
  }
  return copia(db.mensagens.filter((m) => m.conversaId === conversaId));
}

// O backend ainda não guarda o que cada pessoa já leu
export async function marcarComoLida(conversaId) {
  if (await usarApi()) return null;
  delete db.naoLidas[conversaId];
  guardar();
  return null;
}

// anexo = { nome, tamanho, ficheiro }; o ficheiro só é enviado com a API
export async function enviarMensagem(conversaId, { texto = "", anexo = null }, canal = false) {
  if (await usarApi()) {
    const m = await pedido(rotaMensagens(conversaId, canal), {
      metodo: "POST",
      corpo: { conteudo: texto || anexo?.nome },
    });
    if (anexo?.ficheiro) {
      const formulario = new FormData();
      formulario.append("ficheiros", anexo.ficheiro);
      await pedido(`/mensagens/${m.id_mensagem}/anexos`, { metodo: "POST", formulario });
      return { ...mensagemDaApi(m), texto: texto, anexo: { nome: anexo.nome, tamanho: anexo.tamanho } };
    }
    return mensagemDaApi(m);
  }
  const mensagem = {
    id: proximoId(db.mensagens),
    conversaId,
    autorId: db.utilizadorAtualId,
    texto,
    enviadaEm: new Date().toISOString(),
    ...(anexo ? { anexo: { nome: anexo.nome, tamanho: anexo.tamanho } } : {}),
  };
  db.mensagens.push(mensagem);
  guardar();
  return copia(mensagem);
}

// --- Documentos ------------------------------------------------------------
// Com o servidor: rotas do backend (ficheiros guardados no volume partilhado
// pelos dois servidores). Sem servidor: dados de exemplo; os ficheiros carregados ficam só em memória.

const LIMITE_DOCUMENTO = 20 * 1024 * 1024;
const ficheirosMock = new Map();

const documentoDaApi = (d) => ({
  id: d.id_documento,
  nome: d.nome_ficheiro,
  tamanho: d.tamanho_bytes,
  tipo: d.tipo_mime ?? "",
  projetoId: d.id_projeto ?? null,
  donoId: d.id_autor,
  autor: d.nome_autor ?? "",
  modificadoEm: daBd(d.data_envio),
});

// null = o servidor ainda não tem documentos
export async function getDocumentos() {
  if (await usarApi()) {
    const lista = await listaSeExistir(() => pedido("/documentos"));
    return lista && lista.map(documentoDaApi);
  }
  return copia([...db.documentos].sort((a, b) => b.modificadoEm.localeCompare(a.modificadoEm)));
}

// aoProgresso(0..100) é chamado durante o envio
export async function carregarDocumento({ ficheiro, projetoId = null }, aoProgresso = () => {}) {
  if (ficheiro.size > LIMITE_DOCUMENTO) throw new Error(`«${ficheiro.name}» tem mais de 20 MB.`);
  if (await usarApi()) {
    const formulario = new FormData();
    formulario.append("ficheiro", ficheiro);
    if (projetoId) formulario.append("id_projeto", String(projetoId));
    const sessao = lerSessao();
    const resposta = await new Promise((resolver, rejeitar) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_URL}/documentos`);
      if (sessao?.token) xhr.setRequestHeader("Authorization", `Bearer ${sessao.token}`);
      xhr.upload.onprogress = (e) => e.lengthComputable && aoProgresso(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => resolver({ status: xhr.status, json: (() => { try { return JSON.parse(xhr.responseText); } catch { return null; } })() });
      xhr.onerror = () => rejeitar(new Error("A ligação ao servidor falhou durante o envio."));
      xhr.send(formulario);
    });
    if (resposta.status === 404) throw new Error(AINDA_NAO);
    if (resposta.status < 200 || resposta.status >= 300) {
      throw new Error(resposta.json?.erro ?? resposta.json?.mensagem ?? `Erro ${resposta.status} ao enviar.`);
    }
    return documentoDaApi(resposta.json?.dados ?? resposta.json);
  }
  aoProgresso(100);
  const documento = {
    id: proximoId(db.documentos),
    nome: ficheiro.name,
    tamanho: ficheiro.size,
    tipo: ficheiro.type,
    projetoId,
    modificadoEm: new Date().toISOString(),
    donoId: db.utilizadorAtualId,
  };
  ficheirosMock.set(documento.id, ficheiro);
  db.documentos.push(documento);
  guardar();
  return copia(documento);
}

export async function descarregarDocumento(documento) {
  let blob;
  if (await usarApi()) {
    const sessao = lerSessao();
    const r = await fetch(`${API_URL}/documentos/${documento.id}/download`, {
      headers: sessao?.token ? { Authorization: `Bearer ${sessao.token}` } : {},
    });
    if (r.status === 404) throw new Error("O ficheiro não foi encontrado no servidor.");
    if (!r.ok) throw new Error(`Erro ${r.status} ao descarregar.`);
    blob = await r.blob();
  } else {
    blob = ficheirosMock.get(documento.id);
    if (!blob) throw new Error("Este documento de exemplo não tem ficheiro para descarregar.");
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: documento.nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function renomearDocumento(id, nome) {
  if (await usarApi()) return documentoDaApi(await seExistir(() => pedido(`/documentos/${id}`, { metodo: "PATCH", corpo: { nome_ficheiro: nome } })));
  const documento = db.documentos.find((d) => d.id === id);
  if (!documento) return naoEncontrado("Documento");
  Object.assign(documento, { nome, modificadoEm: new Date().toISOString() });
  guardar();
  return copia(documento);
}

export async function apagarDocumento(id) {
  if (await usarApi()) return seExistir(() => pedido(`/documentos/${id}`, { metodo: "DELETE" }));
  db.documentos = db.documentos.filter((d) => d.id !== id);
  ficheirosMock.delete(id);
  guardar();
  return null;
}

export async function descarregarAnexo(anexo) {
  if (!anexo.id || !(await usarApi())) throw new Error("Este anexo de exemplo não tem ficheiro para descarregar.");
  const sessao = lerSessao();
  const r = await fetch(`${API_URL}/anexos/${anexo.id}/download`, {
    headers: sessao?.token ? { Authorization: `Bearer ${sessao.token}` } : {},
  });
  if (!r.ok) throw new Error(r.status === 404 ? "O ficheiro já não existe no servidor." : `Erro ${r.status} ao descarregar.`);
  const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: anexo.nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- Notificações ---------------------------------------------------------

export async function getNotificacoes() {
  if (await usarApi()) {
    const { notificacoes } = await pedido("/notificacoes?limite=50");
    return notificacoes.map((n) => ({
      id: n.id_notificacao,
      tipo: n.tipo,
      titulo: n.titulo,
      mensagem: n.mensagem,
      lida: Boolean(n.lida),
      criadaEm: daBd(n.data_criacao),
      entidadeTipo: n.entidade_tipo,
      entidadeId: n.entidade_id,
    }));
  }
  return copia([...db.notificacoes].sort((a, b) => b.criadaEm.localeCompare(a.criadaEm)));
}

export async function marcarNotificacaoLida(id) {
  if (await usarApi()) return pedido(`/notificacoes/${id}/lida`, { metodo: "PATCH" });
  const n = db.notificacoes.find((x) => x.id === id);
  if (n) n.lida = true;
  guardar();
  return null;
}

export async function marcarTodasLidas() {
  if (await usarApi()) return pedido("/notificacoes/lidas", { metodo: "PATCH" });
  db.notificacoes.forEach((n) => { n.lida = true; });
  guardar();
  return null;
}

export async function apagarNotificacao(id) {
  if (await usarApi()) return pedido(`/notificacoes/${id}`, { metodo: "DELETE" });
  db.notificacoes = db.notificacoes.filter((n) => n.id !== id);
  guardar();
  return null;
}

// --- Assistente IA --------------------------------------------------------

// Uma conversa por projeto (ou uma geral, sem projeto): o servidor só dá à IA os dados
// do projeto da conversa, por isso mudar de projeto é mudar de conversa
export async function getConversaIa(projetoId = null) {
  if (await usarApi()) {
    const conversas = await pedido("/ia/conversas");
    const conversa = conversas.find((c) => (c.id_projeto ?? null) === (projetoId ? Number(projetoId) : null))
      ?? (await pedido("/ia/conversas", { metodo: "POST", corpo: projetoId ? { id_projeto: Number(projetoId) } : {} }));
    const { mensagens } = await pedido(`/ia/conversas/${conversa.id_conversa_ia}/mensagens?limite=100`);
    return {
      id: conversa.id_conversa_ia,
      mensagens: mensagens.map((m) => ({ id: m.id_mensagem_ia, autor: m.tipo_mensagem === "resposta" ? "ia" : "eu", texto: m.conteudo })),
    };
  }
  return copia({ id: 0, mensagens: db.conversasIa });
}

export async function perguntarIa(conversaId, pergunta) {
  if (await usarApi()) {
    const r = await pedido(`/ia/conversas/${conversaId}/mensagens`, { metodo: "POST", corpo: { pergunta } });
    return r.resposta.conteudo;
  }
  const resposta = "Sem o backend ligado o assistente não tem acesso aos dados. Inicia o servidor e tenta outra vez.";
  db.conversasIa.push({ id: db.conversasIa.length + 1, autor: "eu", texto: pergunta }, { id: db.conversasIa.length + 2, autor: "ia", texto: resposta });
  guardar();
  return resposta;
}

// --- Estado do sistema ----------------------------------------------------

async function verificar(nome, url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
    const json = await r.json().catch(() => ({}));
    return { nome, ok: r.ok, detalhe: json.mensagem ?? (r.ok ? "Disponível." : `Erro ${r.status}`) };
  } catch {
    return { nome, ok: false, detalhe: "Sem resposta." };
  }
}

export async function getEstadoSistema() {
  const modo = (await usarApi()) ? "api" : "mocks";
  const verificacoes = await Promise.all([
    verificar("Servidor", `${API_URL}/health`),
    verificar("Base de dados", `${API_URL}/health/database`),
    verificar("Serviço de IA", `${API_URL}/health/ia`),
  ]);
  return { modo, apiUrl: API_PRINCIPAL, verificacoes };
}

// --- Equipas e convites ---------------------------------------------------

const CORES_EQUIPA = ["violeta", "rosa", "escuro"];

// Responsável = quem criou a equipa; só o responsável (ou o administrador) gere membros e convites
export async function getEquipas() {
  if (await usarPrincipal()) {
    const { equipas } = await principal("/equipas");
    const eu = lerSessao()?.id;
    const escolhida = Number(localStorage.getItem("elotask-equipa"));
    const membros = await Promise.all(equipas.map((e) => principal(`/equipas/${e.id_equipa}/membros`)));
    const admin = (await pedido("/utilizadores/eu")).tipo_utilizador === "admin";
    // "As minhas equipas": cada pessoa vê só as equipas de que faz parte (o admin vê todas)
    return equipas.map((e, i) => ({
      id: e.id_equipa,
      nome: e.nome,
      descricao: e.descricao ?? "",
      criadorId: e.id_criador,
      responsavel: admin || e.id_criador === eu,
      papel: e.id_criador === eu ? "Responsável" : membros[i].membros.find((m) => m.id_utilizador === eu)?.funcao ?? "Membro",
      membros: membros[i].total_membros,
      projetos: null,
      cor: CORES_EQUIPA[(e.id_equipa - 1) % CORES_EQUIPA.length],
      ultima: e.id_equipa === escolhida,
      minha: admin || membros[i].membros.some((m) => m.id_utilizador === eu),
    })).filter((e) => e.minha);
  }
  return copia(db.equipas.map((e) => ({
    ...e,
    criadorId: e.criadorId ?? (e.papel === "Gestora" ? db.utilizadorAtualId : 2),
    responsavel: e.papel === "Gestora" || e.criadorId === db.utilizadorAtualId,
    membros: membrosMock(e.id).length,
  })));
}

function membrosMock(equipaId) {
  db.membrosEquipa ??= {};
  db.membrosEquipa[equipaId] ??= db.utilizadores.slice(0, 4).map((u) => u.id);
  return db.membrosEquipa[equipaId];
}

export async function getMembrosEquipa(equipaId) {
  if (await usarPrincipal()) {
    const { membros } = await principal(`/equipas/${equipaId}/membros`);
    return membros.map((m) => ({ ...pessoaDaApi(m), funcao: m.funcao || "Membro" }));
  }
  const ids = membrosMock(equipaId);
  return copia(db.utilizadores.filter((u) => ids.includes(u.id)));
}

export async function criarEquipa({ nome, descricao = "" }) {
  if (await usarPrincipal()) {
    await principal("/equipas", { metodo: "POST", corpo: { nome, descricao } });
    return { nome };
  }
  const equipa = { id: proximoId(db.equipas), nome, descricao, papel: "Gestora", criadorId: db.utilizadorAtualId, projetos: 0, cor: "violeta" };
  db.equipas.push(equipa);
  db.membrosEquipa ??= {};
  db.membrosEquipa[equipa.id] = [db.utilizadorAtualId];
  guardar();
  return copia(equipa);
}

export async function editarEquipa(id, { nome, descricao }) {
  if (await usarPrincipal()) return principal(`/equipas/${id}`, { metodo: "PUT", corpo: { nome, descricao } });
  Object.assign(db.equipas.find((e) => e.id === id), { nome, descricao });
  guardar();
  return null;
}

export async function removerMembroEquipa(equipaId, utilizadorId) {
  if (await usarPrincipal()) return principal(`/equipas/${equipaId}/membros/${utilizadorId}`, { metodo: "DELETE" });
  db.membrosEquipa[equipaId] = membrosMock(equipaId).filter((id) => id !== utilizadorId);
  guardar();
  return null;
}

// Marca a equipa como "última utilizada"
export async function escolherEquipa(id) {
  try {
    localStorage.setItem("elotask-equipa", String(id));
  } catch {
    // sem localStorage não se lembra da escolha
  }
  db.equipas.forEach((e) => { e.ultima = e.id === id; });
  guardar();
  return null;
}

// Convites (rotas da parte principal). Listas indisponíveis devolvem null.
async function listaSeExistir(acao) {
  try {
    return await seExistir(acao);
  } catch (erro) {
    if (erro.message === AINDA_NAO) return null;
    throw erro;
  }
}

const conviteDaApi = (c) => ({
  id: c.id_convite,
  equipaId: c.id_equipa,
  equipa: c.nome_equipa,
  convidadoPor: c.nome_convidante,
  email: c.email,
  estado: c.estado,
  criadoEm: daBd(c.data_criacao),
});

export async function getConvites() {
  if (await usarApi()) {
    const lista = (await listaSeExistir(() => pedido("/convites")))?.convites;
    return lista && lista.map(conviteDaApi);
  }
  return copia(db.convites);
}

export async function getConvitesEnviados(equipaId) {
  if (await usarApi()) {
    const lista = (await listaSeExistir(() => principal(`/equipas/${equipaId}/convites`)))?.convites;
    return lista && lista.map(conviteDaApi);
  }
  return copia((db.convitesEnviados ?? []).filter((c) => c.equipaId === equipaId));
}

export async function convidarParaEquipa(equipaId, email) {
  if (await usarApi()) return seExistir(() => principal(`/equipas/${equipaId}/convites`, { metodo: "POST", corpo: { email } }));
  db.convitesEnviados ??= [];
  if (db.convitesEnviados.some((c) => c.equipaId === equipaId && c.email === email)) throw new Error("Esta pessoa já tem um convite pendente.");
  db.convitesEnviados.push({ id: proximoId(db.convitesEnviados), equipaId, email, estado: "pendente", criadoEm: new Date().toISOString() });
  guardar();
  return null;
}

export async function cancelarConvite(id) {
  if (await usarApi()) return seExistir(() => pedido(`/convites/${id}`, { metodo: "DELETE" }));
  db.convitesEnviados = (db.convitesEnviados ?? []).filter((c) => c.id !== id);
  guardar();
  return null;
}

export async function responderConvite(id, aceitar) {
  if (await usarApi()) {
    return seExistir(() => pedido(`/convites/${id}`, { metodo: "PATCH", corpo: { estado: aceitar ? "aceite" : "recusado" } }));
  }
  const convite = db.convites.find((c) => c.id === id);
  if (!convite) return naoEncontrado("Convite");
  db.convites = db.convites.filter((c) => c.id !== id);
  if (aceitar) {
    db.equipas.push({ id: proximoId(db.equipas), nome: convite.equipa, papel: "Membro", criadorId: 2, projetos: 0, cor: "rosa" });
  }
  guardar();
  return null;
}

// ==========================================================================
// Funcionalidades só com backend: sem ele as listas vêm vazias
// ==========================================================================

// --- Canais de equipa ------------------------------------------------------

async function equipaAtual() {
  try {
    const guardada = Number(localStorage.getItem("elotask-equipa"));
    if (guardada) return guardada;
  } catch {
    // sem localStorage usa a primeira equipa
  }
  const { equipas } = await principal("/equipas");
  return equipas[0]?.id_equipa ?? null;
}

export async function getCanais() {
  if (!(await usarApi())) return [];
  const canais = await pedido("/canais");
  return Promise.all(canais.map(async (k) => {
    const [detalhe, { mensagens }] = await Promise.all([
      pedido(`/canais/${k.id_canal}`),
      pedido(`/canais/${k.id_canal}/mensagens?limite=1`),
    ]);
    const ultima = mensagens.at(-1);
    return {
      id: k.id_canal,
      canal: true,
      tipo: "canal",
      nome: k.nome,
      descricao: k.descricao ?? "",
      equipa: k.nome_equipa,
      membros: detalhe.membros.map((m) => m.id_utilizador),
      ultima: ultima ? mensagemDaApi(ultima) : null,
      naoLidas: 0,
    };
  }));
}

export async function criarCanal({ nome, descricao }) {
  const equipa = await equipaAtual();
  if (!equipa) throw new Error("Escolhe primeiro uma equipa.");
  const k = await pedido(`/equipas/${equipa}/canais`, { metodo: "POST", corpo: { nome, descricao } });
  return k.id_canal;
}

// --- Chamadas de vídeo (WebRTC; o servidor só passa a sinalização) ---------

let ligacao = null;

// Socket.IO do backend de comunicação; o próprio servidor serve o cliente
export async function tempoReal() {
  if (!lerSessao() || !(await usarApi())) return null;
  ligacao ??= import(`${API_PRINCIPAL}/socket.io/socket.io.esm.min.js`).then(({ io }) => {
    const sessao = lerSessao();
    return io(API_PRINCIPAL, { auth: sessao?.token ? { token: sessao.token } : { userId: sessao?.id } });
  });
  return ligacao;
}

export const getConfigChamadas = () => pedido("/chamadas/config-webrtc");
export const getChamada = (id) => pedido(`/chamadas/${id}`);
export const entrarChamada = (id) => pedido(`/chamadas/${id}/entrar`, { metodo: "POST" });
export const recusarChamada = (id) => pedido(`/chamadas/${id}/recusar`, { metodo: "POST" });
// keepalive deixa o pedido terminar mesmo que a página esteja a fechar
export const sairChamada = (id) => pedido(`/chamadas/${id}/sair`, { metodo: "POST", keepalive: true });

// Se já houver uma chamada nessa conversa ou reunião, entra nela
export async function comecarChamada({ conversaId = null, reuniaoId = null }) {
  try {
    return await pedido("/chamadas", {
      metodo: "POST",
      corpo: { tipo_chamada: "video", id_conversa: conversaId, id_reuniao: reuniaoId },
    });
  } catch (erro) {
    if (erro.detalhes?.id_chamada) return entrarChamada(erro.detalhes.id_chamada);
    throw erro;
  }
}

export function enviarSinal(socket, dados) {
  return new Promise((resolver, rejeitar) => {
    socket.emit("chamada:sinalizar", dados, (r) => (r?.sucesso ? resolver(r.dados) : rejeitar(new Error(r?.erro ?? "Falha na sinalização."))));
  });
}

// --- Lembretes de prazos ---------------------------------------------------

export async function getLembretes() {
  if (!(await usarApi())) return [];
  return (await pedido("/lembretes")).map((l) => ({
    id: l.id_lembrete,
    tarefaId: l.id_tarefa,
    tipo: l.tipo_lembrete,
    mensagem: l.mensagem,
    quando: daBd(l.data_lembrete),
  }));
}

// --- Eventos do calendário -------------------------------------------------

export async function getEventos(de, ate) {
  if (!(await usarPrincipal())) return copia(db.eventos ?? []);
  const { calendario } = await principal(`/calendario?data_inicio=${de}&data_fim=${ate}`);
  return calendario.filter((e) => e.origem === "evento").map((e) => ({
    id: e.id,
    titulo: e.titulo,
    descricao: e.descricao ?? "",
    tipo: e.tipo,
    inicio: daBd(e.data_inicio),
    fim: daBd(e.data_fim),
  }));
}

const eventoParaBd = ({ titulo, descricao, inicio, fim, tipo }) =>
  ({ titulo, descricao, data_inicio: paraBd(inicio), data_fim: paraBd(fim), tipo_evento: tipo });

export async function criarEvento(dados) {
  if (await usarPrincipal()) return principal("/calendario/eventos", { metodo: "POST", corpo: eventoParaBd(dados) });
  db.eventos ??= [];
  db.eventos.push({ ...dados, id: proximoId(db.eventos) });
  guardar();
  return null;
}

export async function editarEvento(id, dados) {
  if (await usarPrincipal()) return principal(`/calendario/eventos/${id}`, { metodo: "PUT", corpo: eventoParaBd(dados) });
  Object.assign(db.eventos.find((e) => e.id === id), dados);
  guardar();
  return null;
}

export async function apagarEvento(id) {
  if (await usarPrincipal()) return principal(`/calendario/eventos/${id}`, { metodo: "DELETE" });
  db.eventos = db.eventos.filter((e) => e.id !== id);
  guardar();
  return null;
}

// --- Checklists das tarefas ------------------------------------------------

const rotaChecklists = (tarefaId) => `/projetos/${projetoDaTarefa.get(tarefaId)}/tarefas/${tarefaId}/checklists`;

// Sem servidor as checklists ficam nos dados de exemplo: { tarefaId: [{ id, titulo, itens: [...] }] }
const checklistsMock = (tarefaId) => {
  db.checklists ??= {};
  db.checklists[tarefaId] ??= [];
  return db.checklists[tarefaId];
};

export async function getChecklists(tarefaId) {
  if (!(await usarPrincipal())) return copia(checklistsMock(tarefaId));
  if (!projetoDaTarefa.has(tarefaId)) return [];
  const { checklists } = await principal(rotaChecklists(tarefaId));
  return Promise.all(checklists.map(async (c) => {
    const { itens } = await principal(`${rotaChecklists(tarefaId)}/${c.id_checklist}/itens`);
    return {
      id: c.id_checklist,
      titulo: c.titulo,
      itens: itens.map((i) => ({ id: i.id_item, texto: i.descricao, feito: i.estado === "feito" })),
    };
  }));
}

export async function criarChecklist(tarefaId, titulo) {
  if (!(await usarPrincipal())) {
    const lista = checklistsMock(tarefaId);
    lista.push({ id: proximoId(Object.values(db.checklists).flat()), titulo, itens: [] });
    guardar();
    return null;
  }
  return principal(rotaChecklists(tarefaId), { metodo: "POST", corpo: { titulo } });
}

export async function criarItemChecklist(tarefaId, checklistId, texto) {
  if (!(await usarPrincipal())) {
    const c = checklistsMock(tarefaId).find((x) => x.id === Number(checklistId));
    c.itens.push({ id: proximoId(c.itens), texto, feito: false });
    guardar();
    return null;
  }
  return principal(`${rotaChecklists(tarefaId)}/${checklistId}/itens`, { metodo: "POST", corpo: { descricao: texto } });
}

export async function marcarItemChecklist(tarefaId, checklistId, itemId, feito) {
  if (!(await usarPrincipal())) {
    const c = checklistsMock(tarefaId).find((x) => x.id === Number(checklistId));
    c.itens.find((i) => i.id === Number(itemId)).feito = feito;
    guardar();
    return null;
  }
  return principal(`${rotaChecklists(tarefaId)}/${checklistId}/itens/${itemId}/estado`, {
    metodo: "PUT",
    corpo: { estado: feito ? "feito" : "por_fazer" },
  });
}

// --- Histórico de alterações -----------------------------------------------

export async function getHistorico() {
  if (!(await usarPrincipal())) return [];
  return (await principal("/historico")).historico.map((h) => ({
    id: h.id_alteracao,
    pessoa: h.nome_utilizador,
    projeto: h.nome_projeto,
    tipo: h.tipo_alteracao,
    descricao: h.descricao,
    quando: daBd(h.data_alteracao),
  }));
}

// --- Reuniões: estado, resumo e decisões -----------------------------------

export async function alterarEstadoReuniao(id, estado) {
  if (await usarApi()) return pedido(`/reunioes/${id}/estado`, { metodo: "PATCH", corpo: { estado } });
  const r = db.reunioes.find((x) => x.id === id);
  r.estado = estado;
  if (estado === "cancelada") db.reunioes = db.reunioes.filter((x) => x.id !== id);
  guardar();
  return null;
}

// Participantes novos são convidados; os que saíram da lista são retirados
export async function editarReuniao(id, dados, participantesAntes = []) {
  if (await usarApi()) {
    const online = /^https?:\/\//.test(dados.local);
    await pedido(`/reunioes/${id}`, {
      metodo: "PATCH",
      corpo: {
        titulo: dados.titulo,
        descricao: dados.descricao,
        data_inicio: paraBd(dados.inicio),
        data_fim: paraBd(dados.fim),
        tipo_reuniao: online ? "online" : "presencial",
        ...(online ? { link_reuniao: dados.local } : { localizacao: dados.local }),
      },
    });
    const eu = lerSessao()?.id;
    const novos = dados.participantes.filter((x) => !participantesAntes.includes(x) && x !== eu);
    if (novos.length) await pedido(`/reunioes/${id}/participantes`, { metodo: "POST", corpo: { participantes: novos } });
    for (const saiu of participantesAntes.filter((x) => !dados.participantes.includes(x) && x !== eu)) {
      await pedido(`/reunioes/${id}/participantes/${saiu}`, { metodo: "DELETE" });
    }
    return { ...dados, id };
  }
  Object.assign(db.reunioes.find((r) => r.id === id), dados);
  guardar();
  return { ...dados, id };
}

// IA (CSP): horários em que todos os participantes estão livres
export async function sugerirHorarios({ participantes, duracaoMin, de, ate }) {
  if (!(await usarApi())) throw new Error("As sugestões de horário precisam do servidor ligado.");
  const eu = lerSessao()?.id;
  return pedido("/reunioes/horarios-sugeridos", {
    metodo: "POST",
    corpo: {
      participantes: participantes.filter((x) => x !== eu),
      duracao_min: duracaoMin,
      janela_inicio: de.length > 10 ? de : `${de} 08:00:00`,
      janela_fim: `${ate} 20:00:00`,
      passo_min: 30,
      max_alternativas: 3,
      dias_uteis: true,
    },
  });
}

const decisaoDaApi = (d) => ({
  id: d.id_decisao,
  texto: d.descricao,
  responsavel: d.nome_responsavel,
  estado: d.estado_validacao,
});

export async function getResumos(reuniaoId) {
  if (!(await usarApi())) return { resumos: [], decisoes: [] };
  const r = await pedido(`/ia/reunioes/${reuniaoId}/resumos`);
  return {
    resumos: r.resumos.map((x) => ({ id: x.id_resumo, texto: x.conteudo_resumo, quando: daBd(x.data_geracao) })),
    decisoes: r.decisoes.map(decisaoDaApi),
  };
}

// notas = o que se falou na reunião (pelo menos 20 caracteres)
export const gerarResumo = (reuniaoId, notas) => pedido(`/ia/reunioes/${reuniaoId}/resumo`, { metodo: "POST", corpo: { texto: notas } });
export const validarDecisao = (id, estado) => pedido(`/ia/decisoes/${id}`, { metodo: "PATCH", corpo: { estado_validacao: estado } });

// --- Sugestões da IA para um projeto ---------------------------------------

function sugestoesDaApi(r) {
  return [
    ...r.sugestoes.map((s) => ({ id: s.id_sugestao, organizacao: false, texto: s.descricao, motivo: s.justificacao, estado: s.estado })),
    ...r.organizacao.map((s) => ({
      id: s.id_sugestao,
      organizacao: true,
      texto: `${s.titulo_tarefa}: prioridade ${s.prioridade_atual} → ${s.prioridade_sugerida}${s.prazo_sugerido ? `, prazo ${s.prazo_sugerido}` : ""}`,
      motivo: s.justificacao,
      estado: s.estado,
    })),
  ];
}

export async function getSugestoes(projetoId) {
  if (!(await usarApi())) return [];
  return sugestoesDaApi(await pedido(`/ia/projetos/${projetoId}/sugestoes`));
}

export async function gerarSugestoes(projetoId) {
  return sugestoesDaApi(await pedido(`/ia/projetos/${projetoId}/sugestoes`, { metodo: "POST" }));
}

export function responderSugestao({ id, organizacao }, estado) {
  return pedido(`/ia/${organizacao ? "sugestoes-organizacao" : "sugestoes"}/${id}`, { metodo: "PATCH", corpo: { estado } });
}

// --- Estado da arquitetura (só administração) ------------------------------

// Pergunta ao contentor monitor (através do balanceador do backend) o estado de cada peça
export async function getMonitor() {
  await escolherServidor();
  const sessao = lerSessao();
  const r = await fetch(`${API_PRINCIPAL}/monitor/estado`, {
    headers: sessao?.token ? { Authorization: `Bearer ${sessao.token}` } : {},
    signal: AbortSignal.timeout(5000),
  });
  if (r.status === 401) throw new Error("Só um administrador com sessão iniciada pode ver o estado.");
  if (!r.ok) throw new Error("O monitor não respondeu.");
  return r.json();
}

// Que servidor e que frontend estão a responder a este browser (cabeçalhos dos balanceadores)
export async function getQuemResponde() {
  await escolherServidor();
  const [api, pagina] = await Promise.all([
    fetch(`${API_URL}/health`, { cache: "no-store" }).catch(() => null),
    fetch(location.href, { method: "HEAD", cache: "no-store" }).catch(() => null),
  ]);
  const ultimo = (valor) => (valor ? valor.split(",").at(-1).trim().split(":")[0] : null);
  return {
    servidor: ultimo(api?.headers.get("X-Servidor")),
    frontend: ultimo(pagina?.headers.get("X-Frontend")),
  };
}
