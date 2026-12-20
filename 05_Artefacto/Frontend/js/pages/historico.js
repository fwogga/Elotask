// Histórico (historico.html): lista das últimas alterações feitas nos projetos do grupo,
// da mais recente para a mais antiga, separadas por dia ("Hoje", "Ontem", "5 dez").
import { getHistorico } from "../api/client.js";
import { esc, diaRelativo, hora, chaveDia, carregando } from "../comum.js";

const lista = document.querySelector("[data-lista]");

function htmlAlteracao(a) {
  return `
    <li>
      <div class="lista-simples__corpo">
        <p class="lista-simples__titulo">${esc(a.descricao)}</p>
        <p class="lista-simples__meta">${esc(a.pessoa)}${a.projeto ? ` · ${esc(a.projeto)}` : ""} · ${hora(a.quando)}</p>
      </div>
    </li>`;
}

// Põe uma linha com o dia antes da primeira alteração de cada dia
function render(alteracoes) {
  if (!alteracoes.length) {
    lista.innerHTML = '<li class="vazio">Ainda não há alterações registadas.</li>';
    return;
  }
  const ordenadas = [...alteracoes].sort((a, b) => b.quando.localeCompare(a.quando));
  let diaAnterior = "";
  lista.innerHTML = ordenadas.map((a) => {
    const dia = chaveDia(a.quando);
    const separador = dia !== diaAnterior ? `<li class="historico__dia">${diaRelativo(a.quando)}</li>` : "";
    diaAnterior = dia;
    return separador + htmlAlteracao(a);
  }).join("");
}

lista.innerHTML = `<li>${carregando("A carregar o histórico…")}</li>`;
getHistorico().then(render).catch((erro) => {
  console.error(erro);
  lista.innerHTML = '<li class="erro-carregar" role="alert">Não foi possível carregar o histórico. Tenta novamente.</li>';
});