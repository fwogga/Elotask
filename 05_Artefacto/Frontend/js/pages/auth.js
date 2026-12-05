// Usado por login.html, registro.html, recuperar.html e nova-palavra-passe.html;
// o atributo data-form diz qual é.
import { iniciarSessao, registar, pedirRecuperacao, redefinirPalavraPasse, temSessao } from "../api/client.js";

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
  if (!v) return "Indique a palavra-passe.";
  if (v.length < 8) return "A palavra-passe precisa de pelo menos 8 caracteres.";
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return "Use pelo menos uma letra e um número.";
  return null;
}

const regraConfirmar = (v) =>
  !v ? "Repita a palavra-passe." : v !== form.palavra.value.trim() ? "As palavras-passe não coincidem." : null;

const regraEmail = (v) => (!v ? "Indique o email." : EMAIL.test(v) ? null : "Este email não parece válido.");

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
      ? "Não foi possível contactar o servidor. Tente novamente."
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
  registo: "Conta criada com sucesso. Já pode iniciar sessão.",
  redefinida: "Palavra-passe alterada. Já pode iniciar sessão com a nova palavra-passe.",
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
    erroGeral.textContent = "A sua sessão expirou. Inicie sessão novamente.";
    erroGeral.hidden = false;
  }

  aoSubmeter(
    {
      identificador: obrigatorio("Indique o email."),
      palavra: obrigatorio("Indique a palavra-passe."),
    },
    async () => {
      const pessoa = await iniciarSessao({
        identificador: form.identificador.value,
        palavra: form.palavra.value,
        manter: form.manter.checked,
      });
      // O administrador só acompanha o sistema: entra direto no painel
      location.href = pessoa?.tipo === "admin" ? "administracao.html" : "dashboard.html";
    },
  );
}

// --- Registo --------------------------------------------------------------

function iniciarRegisto() {
  aoSubmeter(
    {
      nome: (v) => (!v ? "Indique o nome completo." : v.length < 3 ? "O nome é demasiado curto." : null),
      email: regraEmail,
      telefone: (v) => (!v || /^\+?[\d\s]{9,16}$/.test(v) ? null : "Use só números, com ou sem indicativo."),
      numero: (v) => (!v ? "Indique o número de estudante." : /^\d{4,12}$/.test(v) ? null : "O número de estudante só tem algarismos."),
      curso: obrigatorio("Indique o curso."),
      palavra: regraPalavra,
      confirmar: regraConfirmar,
    },
    async () => {
      await registar({
        nome: form.nome.value.trim(),
        email: form.email.value.trim().toLowerCase(),
        telefone: form.telefone.value.trim(),
        numeroEstudante: form.numero.value.trim(),
        curso: form.curso.value.trim(),
        palavra: form.palavra.value,
      });
      location.href = "login.html?registo=1";
    },
  );
}

// --- Recuperar palavra-passe ----------------------------------------------

function iniciarRecuperar() {
  aoSubmeter({ email: regraEmail }, async () => {
    await pedirRecuperacao(form.email.value.trim().toLowerCase());
    // Mesma resposta exista ou não a conta, para não revelar que emails estão registados
    mostrarAviso("Se existir uma conta com este email, vai receber uma ligação para criar uma nova palavra-passe.");
    form.reset();
  });
}

// --- Nova palavra-passe (aberta a partir da ligação do email) -------------

function iniciarRedefinir() {
  const token = parametros.get("token");
  if (!token) {
    erroGeral.innerHTML = 'Esta ligação não é válida. <a href="recuperar.html">Peça uma nova ligação</a>.';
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
