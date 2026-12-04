// Shop policies on camoufly.me, always identical to the ones published in Shopify.
// GET /shop/policies/<handle>  -> page with the live policy text from the store
// GET /api/policy?list=1       -> which policies the store has published (JSON)
// Optional env var: SHOPIFY_STORE_DOMAIN (default: shop.camoufly.me)

const STORE = (process.env.SHOPIFY_STORE_DOMAIN || 'shop.camoufly.me').replace(/^https?:\/\//, '').replace(/\/+$/, '');

const HANDLES = [
  'refund-policy',
  'shipping-policy',
  'terms-of-service',
  'privacy-policy',
  'contact-information',
  'legal-notice',
  'terms-of-sale',
  'subscription-policy',
];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// inner HTML of the first <div> whose opening tag contains `marker`
function innerOf(html, marker) {
  const start = html.indexOf(marker);
  if (start < 0) return null;
  const open = html.lastIndexOf('<div', start);
  const from = html.indexOf('>', start) + 1;
  const re = /<\/?div\b[^>]*>/gi;
  re.lastIndex = from;
  let depth = 1;
  let m;
  while ((m = re.exec(html))) {
    depth += m[0][1] === '/' ? -1 : 1;
    if (depth === 0) return html.slice(from, m.index);
  }
  return open >= 0 ? html.slice(from) : null;
}

function clean(html) {
  return html
    .replace(/<(script|style|iframe|object|embed|form)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|link|meta)\b[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1="#"')
    .replace(new RegExp(`https?://${STORE.replace(/\./g, '\\.')}/policies/`, 'g'), '/shop/policies/');
}

async function fetchPolicy(handle) {
  const r = await fetch(`https://${STORE}/policies/${handle}`, { headers: { accept: 'text/html', 'user-agent': 'camoufly.me shop' }, redirect: 'follow' });
  if (!r.ok) return null;
  const html = await r.text();
  const titleBlock = innerOf(html, 'shopify-policy__title');
  const title = titleBlock ? titleBlock.replace(/<[^>]+>/g, '').trim() : handle.replace(/-/g, ' ');
  const body = innerOf(html, 'shopify-policy__body');
  if (!body) return null;
  return { handle, title, body: clean(body) };
}

function page(p) {
  const label = 'shop';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>camoufly — ${esc(p.title.toLowerCase())}</title>
  <meta name="tdm-reservation" content="1">
  <meta name="tdm-policy" content="https://camoufly.me/tdm-policy">
  <meta name="robots" content="noai, noimageai">
  <link rel="icon" href="/thumbnail_logo.png">
  <link rel="stylesheet" href="/assets/site.css">
</head>
<body>
  <div class="page">
  <header class="bar">
    <a href="/shop" class="soft">camoufly</a>
    <span>${label}</span>
    <span></span>
  </header>
  <main class="doc">
    <h1>${esc(p.title)}</h1>
    <p class="lede">same text as the policy published on <a href="https://${STORE}/policies/${p.handle}">${STORE}</a></p>
    <div class="policy">${p.body}</div>
  </main>
  <footer class="foot">
    <span>© kawaii bounce fr · p. iva IT01442860456</span>
    <a href="/privacy">privacy</a>
    <a href="/cookies">cookies</a>
    <a href="/tdm-policy">tdm</a>
  </footer>
  </div>
</body>
</html>`;
}

export default async function handler(req, res) {
  const q = req.query || {};

  if (q.list) {
    const found = await Promise.all(HANDLES.map((h) => fetchPolicy(h).catch(() => null)));
    const policies = found.filter(Boolean).map(({ handle, title }) => ({ handle, title }));
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({ store: STORE, policies });
  }

  const handle = String(q.handle || '').toLowerCase();
  if (!HANDLES.includes(handle)) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(404).send('not found');
  }

  let p = null;
  try {
    p = await fetchPolicy(handle);
  } catch {
    p = null;
  }
  if (!p) {
    // store unreachable or policy not published: send people to the store's own page
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Location', `https://${STORE}/policies/${handle}`);
    return res.status(302).end();
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(page(p));
}
