const axios = require('axios');

async function sendTelegramMessage(message) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    console.warn('Telegram bildirimi atlanıyor: TELEGRAM_BOT_TOKEN veya TELEGRAM_CHAT_ID tanımlı değil.');
    return null;
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const payload = { chat_id: chatId, text: message, parse_mode: 'Markdown' };

  const response = await axios.post(url, payload);
  return response.data;
}

module.exports = {
  sendTelegramMessage
};
