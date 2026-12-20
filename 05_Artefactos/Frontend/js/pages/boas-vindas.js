// Página inicial (index.html): barra de topo com fundo ao rolar, blocos que aparecem
// ao entrar no ecrã e o quadro Kanban de demonstração.
// Não usa a API: funciona mesmo sem backend.

// --- Barra de topo ganha fundo depois de rolar ------------------------------
const topo = document.querySelector("[data-topo]");
const atualizarTopo = () => topo.classList.toggle("bv-topo--fundo", window.scrollY > 10);
window.addEventListener("scroll", atualizarTopo, { passive: true });
atualizarTopo();

// --- Blocos .bv-revelar aparecem quando entram no ecrã ----------------------
const observador = new IntersectionObserver((entradas) => {
  for (const entrada of entradas) {
    if (!entrada.isIntersecting) continue;
    entrada.target.classList.add("bv-visivel");
    observador.unobserve(entrada.target); // só anima uma vez
  }
}, { threshold: 0.15 });

document.querySelectorAll(".bv-revelar").forEach((bloco, i) => {
  // Pequeno atraso entre blocos vizinhos, para entrarem um a seguir ao outro
  bloco.style.transitionDelay = `${(i % 4) * 80}ms`;
  observador.observe(bloco);
});

// --- Demonstração do Kanban -------------------------------------------------
// Clicar num cartão passa-o para a coluna seguinte; a barra mostra a % concluída.
const quadro = document.querySelector("[data-demo]");
const colunas = [...quadro.querySelectorAll("[data-coluna]")];
const barra = document.querySelector("[data-demo-barra]");
const aviso = document.querySelector("[data-demo-aviso]");

function atualizarBarra() {
  const total = quadro.querySelectorAll(".bv-demo__cartao").length;
  const feitas = colunas[2].querySelectorAll(".bv-demo__cartao").length;
  barra.style.width = `${Math.round((feitas / total) * 100)}%`;
}

quadro.addEventListener("click", (e) => {
  const cartao = e.target.closest(".bv-demo__cartao");
  if (!cartao) return;
  const atual = Number(cartao.closest("[data-coluna]").dataset.coluna);
  if (atual === 2) return; // já está concluída

  // Volta a pôr o cartão no DOM para repetir a animação de entrada
  colunas[atual + 1].append(cartao);

  if (atual + 1 === 2) {
    aviso.querySelector("b").textContent = "Concluíste uma tarefa";
    aviso.querySelector("small").textContent = `«${cartao.textContent}» · agora mesmo`;
    aviso.querySelector(".bv-demo__avatar").textContent = "TU";
  }
  atualizarBarra();
});

atualizarBarra();