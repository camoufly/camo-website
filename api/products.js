// Live product list for camoufly.me/shop, read from the Shopify store.
// Uses the store's public products feed, so no API token is needed.
// Optional env var on Vercel: SHOPIFY_STORE_DOMAIN (default: shop.camoufly.me)

const STORE = (process.env.SHOPIFY_STORE_DOMAIN || 'shop.camoufly.me').replace(/^https?:\/\//, '').replace(/\/+$/, '');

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

    const products = (data.products || [])
      .filter((p) => p.published_at !== null)
      .map((p) => {
        const variants = (p.variants || []).map((v) => ({
          id: v.id,
          title: v.title,
          price: Number(v.price),
          available: v.available !== false,
        }));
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
    return res.status(200).json({ store: STORE, currency: 'EUR', products });
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'shop unavailable' });
  }
}
