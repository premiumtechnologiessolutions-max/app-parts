// Usage: WHATSAPP_TOKEN=… WHATSAPP_ACCOUNT_ID=… npm run whatsapp:template
// Creates the message that carries a phone code in the owner's WhatsApp Business account, in Arabic and English.
// Safe to repeat. Codes can be sent once Meta shows it as approved.
import { readWhatsApp } from '../apps/api/src/config.mjs';
import { saveCodeTemplate } from '../apps/api/src/whatsapp.mjs';
try {
  const saved = await saveCodeTemplate(readWhatsApp(process.env, 'WHATSAPP_ACCOUNT_ID', 'accountId'));
  for (const { language, status } of saved) console.log(`${language}: ${status}`);
} catch (e) {
  console.error(e.reason ? `${e.message}. Meta's error number: ${e.reason}` : e.message);
  process.exitCode = 1;
}
