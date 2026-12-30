// The contact form's logic, kept separate from Azure so it can be tested on its own.
// Takes the posted form and the request's Origin; returns { status, headers, body }.

const LIMITS = { first_name: 100, last_name: 100, email: 254, cell_phone: 40, message: 5000 };

export async function handleContact({ method, origin, readForm }, config, sendMail) {
  const cors = corsHeaders(origin, config.allowedOrigins);
  if (method === 'OPTIONS') return { status: 204, headers: cors };
  if (method !== 'POST') return reply(405, { ok: false, error: 'method_not_allowed' }, cors);
  if (!cors['Access-Control-Allow-Origin']) return reply(403, { ok: false, error: 'forbidden' }, cors);

  let form;
  try {
    form = await readForm();
  } catch {
    return reply(400, { ok: false, error: 'bad_request' }, cors);
  }

  // Hidden field people never see. Bots that fill it get a quiet "ok" and nothing is sent.
  if (field(form, 'company_website')) return reply(200, { ok: true }, cors);

  const d = {};
  for (const [name, max] of Object.entries(LIMITS)) d[name] = field(form, name).slice(0, max);
  d.sms_consent = field(form, 'sms_consent') === 'yes' ? 'yes' : 'no';

  const problems = [];
  if (!d.first_name) problems.push('first_name');
  if (!d.last_name) problems.push('last_name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) problems.push('email');
  if (!d.message) problems.push('message');
  if (problems.length) return reply(422, { ok: false, error: 'invalid', fields: problems }, cors);

  const name = `${d.first_name} ${d.last_name}`;
  const lines = [
    ['Name', name],
    ['Email', d.email],
    ['Cell phone', d.cell_phone || '(not given)'],
    ['Consents to text messages', d.sms_consent],
  ];
  const html =
    '<table cellpadding="4">' +
    lines.map(([k, v]) => `<tr><td><strong>${esc(k)}</strong></td><td>${esc(v)}</td></tr>`).join('') +
    `</table><p>${esc(d.message).replace(/\n/g, '<br>')}</p>`;

  await sendMail({
    subject: `Website inquiry from ${name}`.slice(0, 200),
    html,
    replyTo: { name, address: d.email },
  });
  return reply(200, { ok: true }, cors);
}

// Sends as `sender` to `mailbox` through Microsoft Graph, with Reply-To set to the visitor.
// `sender` must be the account's sign-in name (UPN) or object ID: Graph doesn't look
// accounts up by an email alias.
export async function graphSendMail(sender, mailbox, token, { subject, html, replyTo }) {
  const r = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: 'HTML', content: html },
        toRecipients: [{ emailAddress: { address: mailbox } }],
        replyTo: [{ emailAddress: replyTo }],
      },
      saveToSentItems: false,
    }),
  });
  if (r.status !== 202) throw new Error(`graph sendMail ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

function field(form, name) {
  const v = form.get(name);
  if (typeof v !== 'string') return '';
  // Keep line breaks in the message; flatten them everywhere else (they end up in headers).
  return (name === 'message' ? v.replace(/\r\n?/g, '\n') : v.replace(/[\r\n]+/g, ' ')).trim();
}

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function corsHeaders(origin, allowed) {
  const h = { Vary: 'Origin' };
  if (origin && allowed.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Accept';
  }
  return h;
}

function reply(status, body, headers) {
  return { status, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
