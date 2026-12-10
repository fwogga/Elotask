// Perfil (perfil.html): os teus dados, editar, palavra-passe, foto, grupos e projetos.
// Com ?id=5 mostra o perfil de outro colega (só os dados e "Enviar mensagem").
import {
  getUtilizadorAtual, getUtilizadores, conversaCom, atualizarPerfil, alterarPalavraPasse,
  enviarFotoPerfil, getEquipas, getProjetos,
} from "../api/client.js";
import { esc, iniciais, sair, abrirFormulario, aviso, carregando, ESTADOS_PROJETO } from "../comum.js";

const $ = (seletor) => document.querySelector(seletor);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function renderDados(u) {
  const campos = [
    ["Nome", u.nome],
    ["Email", u.email],
    ["Telefone", u.telefone || "—"],
    ["Número de estudante", u.numeroEstudante || "—"],
    ["Curso", u.curso || "—"],
  ];
  return campos.map(([rotulo, valor]) => `<div><dt>${rotulo}</dt><dd>${esc(valor)}</dd></div>`).join("");
}

function renderTopo(u) {
  const avatarEl = $("[data-avatar]");
  avatarEl.innerHTML = u.foto ? `<img src="${esc(u.foto)}" alt="">` : esc(iniciais(u.nome));
  $("[data-nome]").textContent = u.nome;
  $("[data-funcao]").textContent = [u.curso, u.numeroEstudante && `nº ${u.numeroEstudante}`].filter(Boolean).join(" · ") || u.funcao;
  $("[data-email]").textContent = u.email;
  $("[data-dados]").innerHTML = renderDados(u);
}

// Separadores: clicar mostra o painel; as setas ← → passam ao separador do lado
function ligarSeparadores() {
  const separadores = [...document.querySelectorAll('[role="tab"]')];
  const escolher = (tab) => {
    for (const t of separadores) {
      const ativo = t === tab;
      t.setAttribute("aria-selected", String(ativo));
      t.tabIndex = ativo ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !ativo;
    }
  };
  for (const [i, tab] of separadores.entries()) {
    tab.addEventListener("click", () => escolher(tab));
    tab.addEventListener("keydown", (e) => {
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!passo) return;
      const outro = separadores[(i + passo + separadores.length) % separadores.length];
      escolher(outro);
      outro.focus();
    });
  }
}

async function renderEquipasEProjetos(eu) {
  $("[data-equipas]").innerHTML = carregando();
  $("[data-projetos]").innerHTML = carregando();
  const [equipas, projetos] = await Promise.all([getEquipas(), getProjetos()]);

  $("[data-equipas]").innerHTML = equipas.length ? equipas.map((e) => `
    <li>
      <a class="perfil__item" href="equipas.html?id=${e.id}">
        <span class="perfil__item-nome">${esc(e.nome)}</span>
        <span class="perfil__item-meta">${esc(e.papel)}${e.membros ? ` · ${e.membros} ${e.membros === 1 ? "membro" : "membros"}` : ""}</span>
      </a>
    </li>`).join("") : '<li class="vazio">Ainda não fazes parte de nenhum grupo. <a class="link" href="equipas.html">Ver grupos</a></li>';

  // Projetos em que participa (quando a lista de membros é conhecida) ou todos os que pode ver
  const meus = projetos.filter((p) => !p.membros?.length || p.membros.includes(eu.id) || p.gestorId === eu.id);
  $("[data-projetos]").innerHTML = meus.length ? meus.map((p) => {
    const estado = ESTADOS_PROJETO[p.estado] ?? ESTADOS_PROJETO.em_andamento;
    return `
    <li>
      <a class="perfil__item" href="projetos.html?id=${p.id}">
        <span class="perfil__item-nome">${esc(p.nome)}</span>
        <span class="perfil__item-meta">${estado.rotulo} · ${p.progresso ?? 0}% concluído</span>
      </a>
    </li>`;
  }).join("") : '<li class="vazio">Ainda não participas em nenhum projeto.</li>';
}

function editarPerfil(u) {
  return abrirFormulario({
    titulo: "Editar perfil",
    campos: [
      { nome: "nome", rotulo: "Nome completo", valor: u.nome, obrigatorio: true },
      { nome: "email", rotulo: "Email", tipo: "email", valor: u.email, obrigatorio: true },
      { nome: "telefone", rotulo: "Telefone", tipo: "tel", valor: u.telefone ?? "" },
      { nome: "numeroEstudante", rotulo: "Número de estudante", valor: u.numeroEstudante ?? "" },
      { nome: "curso", rotulo: "Curso", valor: u.curso ?? "" },
    ],
    validar: (d) => ({
      ...(d.nome && d.nome.length < 3 ? { nome: "O nome é demasiado curto." } : {}),
      ...(d.email && !EMAIL.test(d.email) ? { email: "Este email não parece válido." } : {}),
      ...(d.telefone && !/^\+?[\d\s]{9,16}$/.test(d.telefone) ? { telefone: "Usa só números, com ou sem indicativo." } : {}),
      ...(d.numeroEstudante && !/^\d{4,12}$/.test(d.numeroEstudante) ? { numeroEstudante: "Só algarismos." } : {}),
    }),
    enviar: (d) => atualizarPerfil({ ...d, email: d.email.toLowerCase() }),
  });
}

function mudarPalavraPasse() {
  const regra = (v) => (v.length < 8 ? "Pelo menos 8 caracteres." : !/[A-Za-z]/.test(v) || !/\d/.test(v) ? "Usa pelo menos uma letra e um número." : null);
  return abrirFormulario({
    titulo: "Alterar palavra-passe",
    rotuloBotao: "Alterar",
    campos: [
      { nome: "atual", rotulo: "Palavra-passe atual", tipo: "password", obrigatorio: true },
      { nome: "nova", rotulo: "Nova palavra-passe", tipo: "password", obrigatorio: true },
      { nome: "confirmar", rotulo: "Confirmar nova palavra-passe", tipo: "password", obrigatorio: true },
    ],
    validar: (d) => ({
      ...(d.nova && regra(d.nova) ? { nova: regra(d.nova) } : {}),
      ...(d.confirmar && d.confirmar !== d.nova ? { confirmar: "As palavras-passe não coincidem." } : {}),
      ...(d.nova && d.nova === d.atual ? { nova: "A nova palavra-passe tem de ser diferente da atual." } : {}),
    }),
    enviar: (d) => alterarPalavraPasse(d.atual, d.nova),
  });
}

async function iniciar() {
  const eu = await getUtilizadorAtual();
  const outroId = Number(new URLSearchParams(location.search).get("id"));
  const outro = outroId && outroId !== eu.id ? (await getUtilizadores()).find((p) => p.id === outroId) : null;
  const u = outro ?? eu;

  renderTopo(u);
  ligarSeparadores();

  // Perfil de outra pessoa: só os dados e o botão para conversar
  if (outro) {
    document.title = `${u.nome} · EloTask`;
    $(".subtitulo-pagina").textContent = `O perfil de ${u.nome.split(" ")[0]}, colega do teu grupo.`;
    $(".separadores").hidden = true;
    $("[data-mudar-foto]").hidden = true;
    $(".perfil__acoes").innerHTML = '<button class="botao botao--compacto" type="button" data-conversar>Enviar mensagem</button>';
    $("[data-conversar]").addEventListener("click", async () => {
      try {
        location.href = `mensagens.html?c=${await conversaCom(u.id)}`;
      } catch (erro) {
        aviso(erro.message);
      }
    });
    return;
  }

  renderEquipasEProjetos(eu).catch(() => {
    $("[data-equipas]").innerHTML = '<li class="erro-carregar">Não foi possível carregar os grupos.</li>';
    $("[data-projetos]").innerHTML = '<li class="erro-carregar">Não foi possível carregar os projetos.</li>';
  });

  $("[data-sair]").addEventListener("click", sair);

  $("[data-editar]").addEventListener("click", async () => {
    const atualizado = await editarPerfil(await getUtilizadorAtual());
    if (atualizado) {
      renderTopo(atualizado);
      aviso("Perfil atualizado.");
    }
  });

  $("[data-alterar-senha]").addEventListener("click", async () => {
    if (await mudarPalavraPasse()) aviso("Palavra-passe alterada.");
  });

  $("[data-ficheiro-foto]").addEventListener("change", async (e) => {
    const ficheiro = e.target.files[0];
    e.target.value = "";
    if (!ficheiro) return;
    if (ficheiro.size > 2 * 1024 * 1024) {
      aviso("A foto não pode ter mais de 2 MB.");
      return;
    }
    try {
      await enviarFotoPerfil(ficheiro);
      renderTopo(await getUtilizadorAtual());
      aviso("Foto atualizada.");
    } catch (erro) {
      aviso(erro.message);
    }
  });
}

iniciar().catch((erro) => {
  console.error(erro);
  $("[data-conteudo]").insertAdjacentHTML(
    "beforeend",
    '<p class="erro-carregar" role="alert">Não foi possível carregar os dados. Tenta novamente.</p>'
  );
});