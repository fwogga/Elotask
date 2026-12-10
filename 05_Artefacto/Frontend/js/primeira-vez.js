// Lembra-se, neste navegador, se cada estudante já passou pelo ecrã de boas-vindas
// (comecar.html). Usado pelo login (para decidir para onde ir) e pelo próprio comecar.js.
// Fica no localStorage, por isso noutro computador as boas-vindas aparecem outra vez:
// é de propósito, não guarda nada no servidor.

const chave = (id) => `elotask-boas-vindas-${id ?? "anonimo"}`;

export function jaFezBoasVindas(id) {
  try {
    return localStorage.getItem(chave(id)) === "feito";
  } catch {
    return true; // sem localStorage não se insiste nas boas-vindas
  }
}

export function marcarBoasVindasFeitas(id) {
  try {
    localStorage.setItem(chave(id), "feito");
  } catch {
    // sem localStorage não se lembra; não faz mal
  }
}