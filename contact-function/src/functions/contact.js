// Azure Function: POST /api/contact. Receives the totalcms.com contact form and emails it
// through Microsoft 365, signing in with the Function App's managed identity (no secrets).
import { app } from '@azure/functions';
import { handleContact, graphSendMail } from '../handler.js';
import { graphToken } from '../token.js';

const config = {
  // Where inquiries are delivered.
  mailbox: process.env.MAILBOX || 'jrlaubenstein@totalcms.com',
  // The account they're sent as: its sign-in name or object ID (set in app settings).
  sender: process.env.SENDER || process.env.MAILBOX || 'jrlaubenstein@totalcms.com',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || 'https://totalcms.com,https://www.totalcms.com')
    .split(',')
    .map((s) => s.trim()),
};

app.http('contact', {
  route: 'contact',
  methods: ['POST', 'OPTIONS'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    try {
      const res = await handleContact(
        { method: request.method, origin: request.headers.get('origin'), readForm: () => request.formData() },
        config,
        async (mail) => {
          const token = await graphToken();
          await graphSendMail(config.sender, config.mailbox, token, mail);
        },
      );
      return res;
    } catch (e) {
      context.error('send failed', e.message);
      const origin = request.headers.get('origin');
      const headers = { 'Content-Type': 'application/json', Vary: 'Origin' };
      if (config.allowedOrigins.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
      return { status: 502, headers, body: JSON.stringify({ ok: false, error: 'send_failed' }) };
    }
  },
});
