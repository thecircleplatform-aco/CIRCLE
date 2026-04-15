const nodemailer = require('nodemailer');

function hasSmtp() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

function createTransport() {
  if (!hasSmtp()) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
    auth:
      process.env.SMTP_USER || process.env.SMTP_PASS
        ? {
            user: process.env.SMTP_USER || '',
            pass: process.env.SMTP_PASS || '',
          }
        : undefined,
  });
}

/**
 * @param {{ to: string; subject: string; text: string; html?: string }} opts
 */
async function sendMail(opts) {
  const transport = createTransport();
  const from = process.env.SMTP_FROM || 'Circle <noreply@localhost>';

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
