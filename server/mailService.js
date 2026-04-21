const nodemailer = require('nodemailer');
const { getServerEnv } = require('./envConfig');

function hasSmtp() {
  const s = getServerEnv().smtp;
  return Boolean(s.host && s.from);
}

function createTransport() {
  if (!hasSmtp()) return null;
  const s = getServerEnv().smtp;
  return nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.secure,
    auth:
      s.user || s.pass
        ? {
            user: s.user || '',
            pass: s.pass || '',
          }
        : undefined,
  });
}

/**
 * @param {{ to: string; subject: string; text: string; html?: string }} opts
 */
async function sendMail(opts) {
  const transport = createTransport();
  const from = getServerEnv().smtp.from || 'Circle <noreply@localhost>';

  if (!transport) {
    console.log('[mail] SMTP not configured — log only:');
    console.log('[mail] To:', opts.to);
    console.log('[mail] Subject:', opts.subject);
    console.log(opts.text);
    return { ok: true, mode: 'log' };
  }

  await transport.sendMail({
    from,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html || opts.text.replace(/\n/g, '<br/>'),
  });
  return { ok: true, mode: 'smtp' };
}

module.exports = { sendMail, hasSmtp };
