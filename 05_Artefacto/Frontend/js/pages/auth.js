// Usado por login.html, registro.html, recuperar.html e nova-palavra-passe.html;
// o atributo data-form diz qual é.
import { iniciarSessao, registar, pedirRecuperacao, redefinirPalavraPasse, temSessao } from "../api/client.js";
import { jaFezBoasVindas } from "../primeira-vez.js";

const form = document.querySelector("[data-form]");
const erroGeral = form.querySelector("[data-erro-geral]");
const aviso = document.querySelector("[data-aviso]");
const botaoSubmeter = form.querySelector("[type=submit]");
const parametros = new URLSearchParams(location.search);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// --- Mostrar / esconder palavra-passe -------------------------------------

for (const botao of form.querySelectorAll("[data-alternar-senha]")) {
  botao.addEventListener("click", () => {
    const input = botao.parentElement.querySelector("input");
    const mostrar = input.type === "password";
    input.type = mostrar ? "text" : "password";
    botao.setAttribute("aria-pressed", String(mostrar));
    botao.setAttribute("aria-label", mostrar ? "Esconder palavra-passe" : "Mostrar palavra-passe");
  });
}

// --- Validação ------------------------------------------------------------

function marcarErro(nome, mensagem) {
  const input = form.elements[nome];
  input.setAttribute("aria-invalid", mensagem ? "true" : "false");
  form.querySelector(`#erro-${nome}`).textContent = mensagem ?? "";
}

// regras: { campo: (valor) => mensagem de erro ou null }; foca o primeiro campo errado
function validar(regras) {
  let primeiro = null;
  for (const [nome, regra] of Object.entries(regras)) {
    const mensagem = regra(form.elements[nome].value.trim());
    marcarErro(nome, mensagem);
    if (mensagem && !primeiro) primeiro = form.elements[nome];
  }
  primeiro?.focus();
  return !primeiro;
}

// O erro de um campo desaparece assim que se volta a escrever nele
form.addEventListener("input", (e) => {
  if (e.target.getAttribute("aria-invalid") === "true") marcarErro(e.target.name, null);
});

const obrigatorio = (mensagem) => (v) => (v ? null : mensagem);

function regraPalavra(v) {
  if (!v) return "Indica a palavra-passe.";
  if (v.length < 8) return "A palavra-passe precisa de pelo menos 8 caracteres.";
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return "Usa pelo menos uma letra e um número.";
  return null;
}

const regraConfirmar = (v) =>
  !v ? "Repete a palavra-passe." : v !== form.palavra.value.trim() ? "As palavras-passe não coincidem." : null;

const regraEmail = (v) => (!v ? "Indica o email." : EMAIL.test(v) ? null : "Este email não parece válido.");

// --- Envio ----------------------------------------------------------------

function mostrarAviso(texto) {
  aviso.textContent = texto;
  aviso.hidden = !texto;
}

async function submeter(acao) {
  const rotulo = botaoSubmeter.textContent;
  botaoSubmeter.disabled = true;
  botaoSubmeter.textContent = "A enviar…";
  erroGeral.hidden = true;
  mostrarAviso("");
  try {
    await acao();
  } catch (erro) {
    erroGeral.textContent = erro.message === "Failed to fetch"
      ? "Não foi possível contactar o servidor. Tenta novamente."
      : erro.message;
    erroGeral.hidden = false;
  } finally {
    botaoSubmeter.disabled = false;
    botaoSubmeter.textContent = rotulo;
  }
}

function aoSubmeter(regras, acao) {
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (validar(regras)) submeter(acao);
  });
}

// --- Iniciar sessão -------------------------------------------------------

const AVISOS_LOGIN = {
  registo: "Conta criada. Inicia sessão para criares ou entrares no teu grupo.",
  redefinida: "Palavra-passe alterada. Já podes iniciar sessão com a nova palavra-passe.",
  saiu: "Sessão terminada.",
};

function iniciarLogin() {
  // Quem já tem sessão não precisa de voltar a entrar
  if (temSessao()) {
    location.replace("dashboard.html");
    return;
  }
  const motivo = Object.keys(AVISOS_LOGIN).find((k) => parametros.has(k));
  if (motivo) mostrarAviso(AVISOS_LOGIN[motivo]);
  if (parametros.has("expirou")) {
    erroGeral.textContent = "A tua sessão expirou. Inicia sessão novamente.";
    erroGeral.hidden = false;
  }

  aoSubmeter(
    {
      identificador: obrigatorio("Indica o email."),
      palavra: obrigatorio("Indica a palavra-passe."),
    },
    async () => {
      const pessoa = await iniciarSessao({
        identificador: form.identificador.value,
        palavra: form.palavra.value,
        manter: form.manter.checked,
      });
      // O administrador só acompanha o sistema: entra direto no painel.
      // Um estudante que ainda não passou pelas boas-vindas vai primeiro para comecar.html.
      if (pessoa?.tipo === "admin") location.href = "administracao.html";
      else location.href = jaFezBoasVindas(pessoa?.id) ? "dashboard.html" : "comecar.html";
    },
  );
}

// --- Registo (em 2 passos) -------------------------------------------------
// Passo 1: dados da conta. Passo 2: dados de estudante.
// O formulário é um só; cada passo é um <fieldset data-passo> que se mostra ou esconde.
// O "Continuar" do passo 1 só valida os campos desse passo; o do passo 2 cria a conta.

const PASSOS_REGISTO = {
  1: {
    titulo: "Cria a tua conta",
    subtitulo: "Começa pelos dados com que vais entrar no EloTask.",
    regras: {
      nome: (v) => (!v ? "Indica o nome completo." : v.length < 3 ? "O nome é demasiado curto." : null),
      email: regraEmail,
      telefone: (v) => (!v || /^\+?[\d\s]{9,16}$/.test(v) ? null : "Usa só números, com ou sem indicativo."),
      palavra: regraPalavra,
      confirmar: regraConfirmar,
    },
  },
  2: {
    titulo: "Em que curso estás?",
    subtitulo: "Assim os teus colegas encontram-te quando criarem um grupo.",
    regras: {
      numero: (v) => (!v ? "Indica o número de estudante." : /^\d{4,12}$/.test(v) ? null : "O número de estudante só tem algarismos."),
      curso: obrigatorio("Indica o curso."),
    },
  },
};

// Força da palavra-passe: 0 a 4 pontos (tamanho, maiúsculas/minúsculas, números, símbolos)
function forcaPalavra(v) {
  let pontos = 0;
  if (v.length >= 8) pontos++;
  if (v.length >= 12) pontos++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) pontos++;
  if (/\d/.test(v) && /[^A-Za-z0-9]/.test(v)) pontos++;
  return Math.min(pontos, 4);
}

const NIVEIS_FORCA = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"];

function ligarMedidorForca() {
  const caixa = form.querySelector("[data-forca]");
  const texto = form.querySelector("[data-forca-texto]");
  form.palavra.addEventListener("input", () => {
    const valor = form.palavra.value;
    caixa.hidden = !valor;
    const pontos = forcaPalavra(valor);
    caixa.dataset.nivel = String(pontos); // o CSS pinta as barras conforme o nível
    texto.textContent = `Força: ${NIVEIS_FORCA[pontos]}`;
  });
}

function iniciarRegisto() {
  let passo = 1;
  const botaoVoltar = form.querySelector("[data-voltar]");

  function mostrarPasso(n) {
    passo = n;
    form.querySelectorAll("[data-passo]").forEach((f) => { f.hidden = Number(f.dataset.passo) !== n; });
    document.querySelectorAll("[data-indicador]").forEach((li) => {
      const numero = Number(li.dataset.indicador);
      li.classList.toggle("auth__passo--feito", numero < n);
      if (numero === n) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    document.querySelector("[data-passo-texto]").textContent = `Passo ${n} de 2`;
    document.querySelector("[data-passo-barra]").style.width = n === 1 ? "50%" : "100%";
    document.querySelector("[data-passo-titulo]").textContent = PASSOS_REGISTO[n].titulo;
    document.querySelector("[data-passo-subtitulo]").textContent = PASSOS_REGISTO[n].subtitulo;
    botaoVoltar.hidden = n === 1;
    botaoSubmeter.textContent = n === 1 ? "Continuar" : "Criar conta";
    form.querySelector(`[data-passo="${n}"] input`)?.focus();
  }

  botaoVoltar.addEventListener("click", () => mostrarPasso(1));
  ligarMedidorForca();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!validar(PASSOS_REGISTO[passo].regras)) return;
    if (passo === 1) return mostrarPasso(2);

    submeter(async () => {
      await registar({
        nome: form.nome.value.trim(),
        email: form.email.value.trim().toLowerCase(),
        telefone: form.telefone.value.trim(),
        numeroEstudante: form.numero.value.trim(),
        curso: form.curso.value.trim(),
        palavra: form.palavra.value,
      });
      location.href = "login.html?registo=1";
    });
  });

  mostrarPasso(1);
}

// --- Recuperar palavra-passe ----------------------------------------------

function iniciarRecuperar() {
  aoSubmeter({ email: regraEmail }, async () => {
    await pedirRecuperacao(form.email.value.trim().toLowerCase());
    // Mesma resposta exista ou não a conta, para não revelar que emails estão registados
    mostrarAviso("Se existir uma conta com este email, vais receber uma ligação para criar uma nova palavra-passe.");
    form.reset();
  });
}

// --- Nova palavra-passe (aberta a partir da ligação do email) -------------

function iniciarRedefinir() {
  const token = parametros.get("token");
  if (!token) {
    erroGeral.innerHTML = 'Esta ligação não é válida. <a href="recuperar.html">Pede uma nova ligação</a>.';
    erroGeral.hidden = false;
    botaoSubmeter.disabled = true;
    return;
  }
  aoSubmeter({ palavra: regraPalavra, confirmar: regraConfirmar }, async () => {
    await redefinirPalavraPasse(token, form.palavra.value);
    location.href = "login.html?redefinida=1";
  });
}

({ login: iniciarLogin, registo: iniciarRegisto, recuperar: iniciarRecuperar, redefinir: iniciarRedefinir })[form.dataset.form]();