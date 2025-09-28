const nodemailer = require('nodemailer');

function buildTransport() {
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
          }
        : undefined
    });
  }

  return nodemailer.createTransport({
    streamTransport: true,
    newline: 'unix',
    buffer: true
  });
}

const transport = buildTransport();

async function sendMail({ to, subject, html, text }) {
  const info = await transport.sendMail({
    from: process.env.MAIL_FROM || 'no-reply@reseller-platform.local',
    to,
    subject,
    text,
    html
  });

  if (transport.options.streamTransport) {
    console.log('Mock mail sent:', info.message.toString());
  }

  return info;
}

module.exports = {
  sendMail
};
