import nodemailer from "nodemailer";

function escaparHTML(texto) {
  return String(texto).replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caracter]);
}

export async function enviarEmailRecuperacao({ para, nome, link }) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error("Configuração SMTP incompleta.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: String(process.env.SMTP_SECURE ?? (port === 465))
      .toLowerCase() === "true",
    auth: {
      user,
      pass
    }
  });

  const nomeSeguro = escaparHTML(nome);
  const linkSeguro = escaparHTML(link);

  await transporter.sendMail({
    from: process.env.SMTP_FROM || user,
    to: para,
    subject: "Recuperação da palavra-passe - EloTask",
    text: `Olá ${nome},

Recebemos um pedido para redefinir a tua palavra-passe.

Acede à seguinte ligação:
${link}

Esta ligação é válida durante uma hora e só pode ser utilizada uma vez.

Se não fizeste este pedido, ignora este email.`,
    html: `
      <h2>Recuperação da palavra-passe</h2>
      <p>Olá ${nomeSeguro},</p>
      <p>Recebemos um pedido para redefinir a tua palavra-passe.</p>
      <p>
        <a href="${linkSeguro}">
          Redefinir palavra-passe
        </a>
      </p>
      <p>Esta ligação é válida durante uma hora e só pode ser utilizada uma vez.</p>
      <p>Se não fizeste este pedido, ignora este email.</p>
      <p>Equipa EloTask</p>
    `
  });
}
