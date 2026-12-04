// Live product list for camoufly.me/shop, read from the Shopify store.
// Uses the store's public products feed, so no API token is needed.
// Optional env vars on Vercel:
//   SHOPIFY_STORE_DOMAIN (default: shop.camoufly.me)
//   SHOPIFY_STOREFRONT_TOKEN: Storefront API token, used only to read how many pieces are left

const STORE = (process.env.SHOPIFY_STORE_DOMAIN || 'shop.camoufly.me').replace(/^https?:\/\//, '').replace(/\/+$/, '');

const TOKEN = process.env.SHOPIFY_STOREFRONT_TOKEN || '';
const API_VERSION = '2026-10';

// pieces left per variant id, from the Storefront API (null when unknown)
async function stockLevels() {
  if (!TOKEN) return {};
  const query = `query Stock($cursor: String) @inContext(country: IT) {
    products(first: 100, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes { variants(first: 100) { nodes { id quantityAvailable availableForSale } } }
    }
  }`;
  const out = {};
  let cursor = null;
  for (let page = 0; page < 5; page++) {
    const r = await fetch(`https://${STORE}/api/${API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-shopify-storefront-access-token': TOKEN },
      body: JSON.stringify({ query, variables: { cursor } }),
    });
    if (!r.ok) throw new Error(`storefront answered ${r.status}`);
    const body = await r.json();
    if (body.errors && body.errors.length) {
      throw new Error('storefront: ' + body.errors.map((e) => e.message).join('; ').slice(0, 200));
    }
    const products = body.data && body.data.products;
    if (!products) throw new Error('storefront: no products in the answer');
    for (const p of products.nodes) {
      for (const v of p.variants.nodes) {
        const id = String(v.id).split('/').pop();
        out[id] = { qty: typeof v.quantityAvailable === 'number' ? v.quantityAvailable : null, forSale: v.availableForSale };
      }
    }
    if (!products.pageInfo.hasNextPage) break;
    cursor = products.pageInfo.endCursor;
  }
  const known = Object.values(out).filter((v) => v.qty !== null).length;
  if (!known) throw new Error('storefront: no stock numbers (is "Track quantity" on, and is the token allowed to read inventory?)');
  return out;
}

function sized(src, width) {
  if (!src) return null;
  try {
    const u = new URL(src);
    u.searchParams.set('width', String(width));
    return u.toString();
  } catch {
    return src;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Shopify picks the market (and currency) from where the request comes from.
    // Ask explicitly for the Italian market so prices are always the euro ones.
    const r = await fetch(`https://${STORE}/products.json?limit=250&currency=EUR&country=IT`, {
      headers: {
        accept: 'application/json',
        'accept-language': 'it-IT,it;q=0.9,en;q=0.8',
        cookie: 'localization=IT; cart_currency=EUR',
        'user-agent': 'camoufly.me shop',
      },
    });
    if (!r.ok) throw new Error(`store answered ${r.status}`);
    const data = await r.json();
    let stock = {};
    let stockNote = TOKEN ? '' : 'SHOPIFY_STOREFRONT_TOKEN not set';
    try {
      stock = await stockLevels();
    } catch (err) {
      stock = {};
      stockNote = String(err && err.message || err);
    }

    const products = (data.products || [])
      .filter((p) => p.published_at !== null)
      .map((p) => {
        const variants = (p.variants || []).map((v) => {
          const s = stock[String(v.id)];
          // a cap only when Shopify counts the pieces and some are left;
          // 0 or less while still for sale means "continue selling" (no cap)
          const max = s && typeof s.qty === 'number' && s.qty > 0 ? s.qty : null;
          return {
            id: v.id,
            title: v.title,
            price: Number(v.price),
            available: v.available !== false,
            max,
          };
        });
        const prices = variants.map((v) => v.price).filter((n) => !Number.isNaN(n));
        return {
          id: p.id,
          handle: p.handle,
          title: p.title,
          url: `https://${STORE}/products/${p.handle}`,
          image: sized(p.images && p.images[0] && p.images[0].src, 800),
          price: prices.length ? Math.min(...prices) : 0,
          available: variants.some((v) => v.available),
          variants,
        };
      })
      // in stock first, keep the store's order otherwise
      .sort((a, b) => Number(b.available) - Number(a.available));

    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
    return res.status(200).json({ store: STORE, currency: 'EUR', stock: Object.keys(stock).length > 0, ...(stockNote ? { stockNote } : {}), products });
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'shop unavailable' });
  }
}
