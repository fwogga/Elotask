// Visita guiada: destaca, um de cada vez, os sítios principais da barra lateral
// e explica para que servem. Abre-se com dashboard.html?visita=1 (no fim das boas-vindas).
// Responde ao 2.º relatório (secção 4.3): os participantes hesitaram na navegação.

const PASSOS = [
  { alvo: '.sidebar a[href="tarefas.html"]', titulo: "Tarefas", texto: "Aqui vês o que tens de fazer. Arrasta uma tarefa entre colunas para mudar o estado." },
  { alvo: '.sidebar a[href="projetos.html"]', titulo: "Projetos", texto: "Cada trabalho académico é um projeto, com prazo de entrega e progresso." },
  { alvo: '.sidebar a[href="calendario.html"]', titulo: "Calendário", texto: "Todas as datas de entrega e reuniões num só sítio." },
  { alvo: '.sidebar a[href="progresso.html"]', titulo: "O meu progresso", texto: "Vê quanto já fizeste, o que está atrasado e usa o modo foco para estudar." },
  { alvo: '.sidebar a[href="mensagens.html"]', titulo: "Mensagens", texto: "Conversa com o grupo inteiro ou com um colega." },
  { alvo: '.sidebar a[href="equipas.html"]', titulo: "Equipas", texto: "Convida colegas, aceita convites e troca de equipa." },
  { alvo: "[data-atalhos]", titulo: "Atalhos", texto: "As ações mais usadas estão sempre aqui, no Início." },
];

let indice = 0;
let anel;
let balao;

// Espera que um elemento exista (a barra lateral é desenhada depois de a página abrir)
function esperarPor(seletor, tempoMaximo = 4000) {
  return new Promise((resolver) => {
    const inicio = Date.now();
    const procurar = () => {
      const el = document.querySelector(seletor);
      if (el || Date.now() - inicio > tempoMaximo) return resolver(el);
      requestAnimationFrame(procurar);
    };
    procurar();
  });
}

function posicionar() {
  const passo = PASSOS[indice];
  const alvo = document.querySelector(passo.alvo);
  if (!alvo) return seguinte(); // se o item não existir, passa ao próximo

  alvo.scrollIntoView({ block: "nearest" });
  const caixa = alvo.getBoundingClientRect();
  const margem = 6;

  // O anel tem uma sombra enorme que escurece o resto do ecrã
  Object.assign(anel.style, {
    top: `${caixa.top - margem}px`,
    left: `${caixa.left - margem}px`,
    width: `${caixa.width + margem * 2}px`,
    height: `${caixa.height + margem * 2}px`,
  });

  balao.querySelector("[data-visita-titulo]").textContent = passo.titulo;
  balao.querySelector("[data-visita-texto]").textContent = passo.texto;
  balao.querySelector("[data-visita-contador]").textContent = `${indice + 1} de ${PASSOS.length}`;
  balao.querySelector("[data-visita-seguinte]").textContent = indice === PASSOS.length - 1 ? "Terminar" : "Seguinte";

  // Balão à direita do alvo; se não couber, por baixo
  const largura = 320;
  const cabeADireita = caixa.right + 20 + largura < window.innerWidth;
  balao.style.left = `${cabeADireita ? caixa.right + 20 : Math.max(16, caixa.left)}px`;
  balao.style.top = `${cabeADireita ? Math.max(16, caixa.top - 8) : caixa.bottom + 16}px`;
  balao.querySelector("[data-visita-seguinte]").focus();
}

function seguinte() {
  indice++;
  if (indice >= PASSOS.length) return terminar();
  posicionar();
}

function terminar() {
  anel.remove();
  balao.remove();
  window.removeEventListener("resize", posicionar);
  document.removeEventListener("keydown", teclas);
  // Tira o ?visita=1 do endereço, para não repetir ao recarregar
  history.replaceState(null, "", location.pathname);
}

function teclas(e) {
  if (e.key === "Escape") terminar();
  if (e.key === "ArrowRight") seguinte();
}

export async function iniciarVisita() {
  await esperarPor(PASSOS[0].alvo);

  anel = document.createElement("div");
  anel.className = "visita-anel";

  balao = document.createElement("div");
  balao.className = "visita-balao";
  balao.setAttribute("role", "dialog");
  balao.setAttribute("aria-label", "Visita guiada");
  balao.innerHTML = `
    <p class="visita-balao__contador" data-visita-contador></p>
    <h2 class="visita-balao__titulo" data-visita-titulo></h2>
    <p class="visita-balao__texto" data-visita-texto></p>
    <div class="visita-balao__botoes">
      <button class="botao-texto" type="button" data-visita-saltar>Saltar visita</button>
      <button class="botao botao--compacto" type="button" data-visita-seguinte>Seguinte</button>
    </div>`;

  document.body.append(anel, balao);
  balao.querySelector("[data-visita-seguinte]").addEventListener("click", seguinte);
  balao.querySelector("[data-visita-saltar]").addEventListener("click", terminar);
  window.addEventListener("resize", posicionar);
  document.addEventListener("keydown", teclas);
  posicionar();
}