import pool from "../../comunicacao/config/database.js";

// Tipos de evento permitidos: os antigos (evento, prazo, reuniao, outro) continuam válidos
// e juntam-se os do contexto académico.
export const TIPOS_EVENTO = [
  "evento", "prazo", "reuniao", "outro",
  "aula", "entrega", "exame", "apresentacao", "estudo"
];

// Aceita "AAAA-MM-DD HH:MM", "AAAA-MM-DDTHH:MM" e com segundos. Devolve "AAAA-MM-DD HH:MM:SS" ou null.
function normalizarDataHora(valor) {
  if (typeof valor !== "string") return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?$/.exec(valor.trim());
  if (!m) return null;
  const texto = `${m[1]} ${m[2]}:${m[3] || "00"}`;
  const d = new Date(`${m[1]}T${m[2]}:${m[3] || "00"}Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[1] ? null : texto;
}

const validarDia = (valor) =>
    typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
    !Number.isNaN(new Date(`${valor}T00:00:00Z`).getTime());

// Condição SQL: o utilizador pode ver o evento "e"? (criou-o, é admin, ou pertence ao projeto do evento)
// Usa 4 parâmetros: [id_utilizador, perfil, id_utilizador, id_utilizador]
const PODE_VER_EVENTO = `
  (e.id_criador = ?
   OR ? = 'admin'
   OR (e.id_projeto IS NOT NULL AND EXISTS (
         SELECT 1 FROM projetos p
           LEFT JOIN projeto_membros pm
             ON pm.id_projeto = p.id_projeto AND pm.id_utilizador = ? AND pm.estado = 'ativo'
          WHERE p.id_projeto = e.id_projeto
            AND (p.id_criador = ? OR pm.id_utilizador IS NOT NULL))))`;

const paramsVer = (u) => [u.id, u.perfil, u.id, u.id];

// O utilizador pertence ao projeto? (criador, membro ativo ou admin)
async function temAcessoProjeto(utilizador, id_projeto) {
  if (utilizador.perfil === "admin") return true;
  const [linhas] = await pool.query(
      `SELECT 1 FROM projetos p
       LEFT JOIN projeto_membros pm
         ON pm.id_projeto = p.id_projeto AND pm.id_utilizador = ? AND pm.estado = 'ativo'
      WHERE p.id_projeto = ? AND (p.id_criador = ? OR pm.id_utilizador IS NOT NULL)`,
      [utilizador.id, id_projeto, utilizador.id]
  );
  return linhas.length > 0;
}

// Valida o corpo de criar/atualizar. Devolve { erro } ou { dados }.
async function validarEvento(body, utilizador) {
  const { titulo, descricao, data_inicio, data_fim, tipo_evento, id_projeto } = body;

  if (typeof titulo !== "string" || !titulo.trim()) return { erro: "O título é obrigatório." };
  if (titulo.trim().length > 150) return { erro: "O título não pode ultrapassar 150 caracteres." };
  if (descricao != null && typeof descricao !== "string") return { erro: "A descrição tem de ser texto." };

  const inicio = normalizarDataHora(data_inicio);
  const fim = normalizarDataHora(data_fim);
  if (!inicio || !fim) return { erro: "Datas inválidas. Usa o formato AAAA-MM-DD HH:MM." };
  if (fim < inicio) return { erro: "A data de fim não pode ser anterior à data de início." };

  if (!TIPOS_EVENTO.includes(tipo_evento)) {
    return { erro: `Tipo de evento inválido. Usa: ${TIPOS_EVENTO.join(", ")}.` };
  }

  let projeto = null;
  if (id_projeto !== undefined && id_projeto !== null && id_projeto !== "") {
    projeto = Number(id_projeto);
    if (!Number.isInteger(projeto) || projeto <= 0) return { erro: "ID do projeto inválido." };
    if (!(await temAcessoProjeto(utilizador, projeto))) {
      return { erro: "Não pertences a esse projeto.", status: 403 };
    }
  }

  return {
    dados: {
      titulo: titulo.trim(),
      descricao: descricao?.trim() || null,
      data_inicio: inicio,
      data_fim: fim,
      tipo_evento,
      id_projeto: projeto
    }
  };
}

// POST /calendario/eventos
export async function criarEvento(req, res) {
  try {
    const { erro, status, dados } = await validarEvento(req.body, req.utilizador);
    if (erro) return res.status(status || 400).json({ sucesso: false, mensagem: erro });

    const [resultado] = await pool.query(
        `INSERT INTO eventos_calendario
       (id_criador, id_projeto, titulo, descricao, data_inicio, data_fim, tipo_evento)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [req.utilizador.id, dados.id_projeto, dados.titulo, dados.descricao,
          dados.data_inicio, dados.data_fim, dados.tipo_evento]
    );

    return res.status(201).json({
      sucesso: true,
      mensagem: "Evento criado com sucesso.",
      id_evento: resultado.insertId
    });

  } catch (error) {
    console.error("Erro ao criar evento:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro ao criar evento." });
  }
}


// GET /calendario?data_inicio=AAAA-MM-DD&data_fim=AAAA-MM-DD[&id_projeto=N]
// Junta: eventos que o utilizador pode ver, tarefas atribuídas e reuniões.
// (Os turnos foram retirados da aplicação, por isso já não entram no calendário.)
export async function consultarCalendario(req, res) {
  try {
    const u = req.utilizador;
    const { data_inicio, data_fim, id_projeto } = req.query;

    if (!validarDia(data_inicio) || !validarDia(data_fim)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Indica a data_inicio e a data_fim no formato AAAA-MM-DD."
      });
    }

    if (data_fim < data_inicio) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data final não pode ser anterior à data inicial."
      });
    }

    // Filtro opcional por projeto (só se o utilizador pertencer a ele)
    let projeto = null;
    if (id_projeto !== undefined) {
      projeto = Number(id_projeto);
      if (!Number.isInteger(projeto) || projeto <= 0) {
        return res.status(400).json({ sucesso: false, mensagem: "ID do projeto inválido." });
      }
      if (!(await temAcessoProjeto(u, projeto))) {
        return res.status(403).json({ sucesso: false, mensagem: "Não tens acesso a este projeto." });
      }
    }

    // Eventos: antes apareciam os de TODOS os utilizadores; agora só os que o utilizador pode ver
    const [eventos] = await pool.query(
        `SELECT
         e.id_evento AS id,
         e.titulo,
         e.descricao,
         e.data_inicio,
         e.data_fim,
         e.tipo_evento AS tipo,
         e.id_projeto,
         'evento' AS origem
       FROM eventos_calendario e
       WHERE e.estado_registo = 'ativo'
         AND e.data_inicio < DATE_ADD(?, INTERVAL 1 DAY)
         AND e.data_fim >= ?
         AND ${PODE_VER_EVENTO}
         AND (? IS NULL OR e.id_projeto = ?)
       ORDER BY e.data_inicio`,
        [data_fim, data_inicio, ...paramsVer(u), projeto, projeto]
    );

    // Tarefas atribuídas ao utilizador
    const [tarefas] = await pool.query(
        `SELECT DISTINCT
         t.id_tarefa AS id,
         t.titulo,
         t.descricao,
         COALESCE(t.data_inicio, t.prazo) AS data_inicio,
         t.prazo AS data_fim,
         t.estado AS tipo,
         t.id_projeto,
         'tarefa' AS origem
       FROM tarefas t
       INNER JOIN tarefa_responsaveis tr
         ON tr.id_tarefa = t.id_tarefa
       WHERE tr.id_utilizador = ?
         AND t.estado_registo = 'ativo'
         AND ((t.data_inicio BETWEEN ? AND ?) OR (t.prazo BETWEEN ? AND ?))
         AND (? IS NULL OR t.id_projeto = ?)
       ORDER BY data_inicio`,
        [u.id, data_inicio, data_fim, data_inicio, data_fim, projeto, projeto]
    );

    // Reuniões em que participa (não recusadas nem canceladas)
    const [reunioes] = await pool.query(
        `SELECT
         r.id_reuniao AS id,
         r.titulo,
         r.descricao,
         r.data_inicio,
         r.data_fim,
         r.tipo_reuniao AS tipo,
         r.id_projeto,
         r.link_reuniao,
         r.localizacao,
         r.estado,
         'reuniao' AS origem
       FROM reunioes r
       INNER JOIN reuniao_participantes rp
         ON rp.id_reuniao = r.id_reuniao AND rp.id_utilizador = ?
       WHERE rp.estado_convite <> 'recusado'
         AND r.estado <> 'cancelada'
         AND r.data_inicio < DATE_ADD(?, INTERVAL 1 DAY)
         AND r.data_fim >= ?
         AND (? IS NULL OR r.id_projeto = ?)
       ORDER BY r.data_inicio`,
        [u.id, data_fim, data_inicio, projeto, projeto]
    );

    // Juntar e ordenar cronologicamente
    const calendario = [...eventos, ...tarefas, ...reunioes].sort(
        (a, b) => String(a.data_inicio).localeCompare(String(b.data_inicio))
    );

    return res.status(200).json({ sucesso: true, total: calendario.length, calendario });

  } catch (error) {
    console.error("Erro ao consultar calendário:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro ao consultar o calendário." });
  }
}


// GET /calendario/eventos/:id (só eventos ativos que o utilizador pode ver)
export async function obterEvento(req, res) {
  try {
    const [eventos] = await pool.query(
        `SELECT e.*
       FROM eventos_calendario e
       WHERE e.id_evento = ?
         AND e.estado_registo = 'ativo'
         AND ${PODE_VER_EVENTO}`,
        [req.params.id, ...paramsVer(req.utilizador)]
    );

    if (eventos.length === 0) {
      return res.status(404).json({ sucesso: false, mensagem: "Evento não encontrado." });
    }

    return res.status(200).json({ sucesso: true, evento: eventos[0] });

  } catch (error) {
    console.error("Erro ao consultar evento:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro ao consultar evento." });
  }
}


// Condição SQL: o utilizador pode alterar o evento? (criador, admin ou gestor do projeto do evento)
// Usa 3 parâmetros: [id_utilizador, perfil, id_utilizador]
const PODE_ALTERAR_EVENTO = `
  (id_criador = ?
   OR ? = 'admin'
   OR id_projeto IN (SELECT id_projeto FROM projetos WHERE id_criador = ?))`;


// PUT /calendario/eventos/:id
export async function atualizarEvento(req, res) {
  try {
    const u = req.utilizador;
    const { erro, status, dados } = await validarEvento(req.body, u);
    if (erro) return res.status(status || 400).json({ sucesso: false, mensagem: erro });

    const [resultado] = await pool.query(
        `UPDATE eventos_calendario
       SET titulo = ?, descricao = ?, data_inicio = ?, data_fim = ?, tipo_evento = ?, id_projeto = ?
       WHERE id_evento = ?
         AND estado_registo = 'ativo'
         AND ${PODE_ALTERAR_EVENTO}`,
        [dados.titulo, dados.descricao, dados.data_inicio, dados.data_fim, dados.tipo_evento,
          dados.id_projeto, req.params.id, u.id, u.perfil, u.id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Evento não encontrado ou sem permissão para o alterar."
      });
    }

    return res.status(200).json({ sucesso: true, mensagem: "Evento atualizado com sucesso." });

  } catch (error) {
    console.error("Erro ao atualizar evento:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro ao atualizar evento." });
  }
}


// DELETE /calendario/eventos/:id  (cancelar = eliminação lógica; pode ser reativado)
export async function eliminarEvento(req, res) {
  try {
    const u = req.utilizador;
    const [resultado] = await pool.query(
        `UPDATE eventos_calendario
       SET estado_registo = 'inativo'
       WHERE id_evento = ?
         AND estado_registo = 'ativo'
         AND ${PODE_ALTERAR_EVENTO}`,
        [req.params.id, u.id, u.perfil, u.id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Evento não encontrado ou sem permissão para o eliminar."
      });
    }

    return res.status(200).json({ sucesso: true, mensagem: "Evento cancelado com sucesso." });

  } catch (error) {
    console.error("Erro ao eliminar evento:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro ao eliminar evento." });
  }
}


// GET /calendario/eventos/inativos (o admin vê todos; os restantes só os que podem alterar)
export async function listarEventosInativos(req, res) {
  try {
    const u = req.utilizador;
    const [eventos] = await pool.query(
        `SELECT *
       FROM eventos_calendario
       WHERE estado_registo = 'inativo'
         AND ${PODE_ALTERAR_EVENTO}
       ORDER BY data_inicio DESC`,
        [u.id, u.perfil, u.id]
    );

    return res.status(200).json({ sucesso: true, total: eventos.length, eventos });

  } catch (error) {
    console.error("Erro ao listar eventos inativos:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro ao listar eventos inativos." });
  }
}


// PATCH /calendario/eventos/:id/reativar
export async function reativarEvento(req, res) {
  try {
    const u = req.utilizador;
    const [resultado] = await pool.query(
        `UPDATE eventos_calendario
       SET estado_registo = 'ativo'
       WHERE id_evento = ?
         AND estado_registo = 'inativo'
         AND ${PODE_ALTERAR_EVENTO}`,
        [req.params.id, u.id, u.perfil, u.id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Evento não encontrado ou já se encontra ativo."
      });
    }

    return res.status(200).json({ sucesso: true, mensagem: "Evento reativado com sucesso." });

  } catch (error) {
    console.error("Erro ao reativar evento:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro ao reativar evento." });
  }
}