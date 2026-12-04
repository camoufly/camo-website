// Tour dates for camoufly.me/tour.
// Automatic: upcoming events from Bandsintown, when BANDSINTOWN_APP_ID is set on Vercel.
// Manual: data/tour.json. A manual entry adds a date, or replaces the automatic one
// on the same day in the same city. Add "hidden": true to a manual entry to hide that date.
// Optional env var: BANDSINTOWN_ARTIST (default: camoufly)

import { readFile } from 'node:fs/promises';
import path from 'node:path';

const APP_ID = process.env.BANDSINTOWN_APP_ID || '';
const ARTIST = process.env.BANDSINTOWN_ARTIST || 'camoufly';

const COUNTRY = {
  'Italy': 'IT', 'France': 'FR', 'United Kingdom': 'UK', 'Germany': 'DE', 'Spain': 'ES',
  'Netherlands': 'NL', 'Belgium': 'BE', 'Switzerland': 'CH', 'Austria': 'AT', 'Denmark': 'DK',
  'Norway': 'NO', 'Sweden': 'SE', 'Finland': 'FI', 'Portugal': 'PT', 'Ireland': 'IE',
  'Poland': 'PL', 'Czech Republic': 'CZ', 'Greece': 'GR', 'Japan': 'JP', 'Australia': 'AU',
  'Mexico': 'MX', 'Brazil': 'BR',
};

const day = (s) => String(s || '').slice(0, 10);
const cityKey = (c) => String(c || '').split(',')[0].trim().toLowerCase();
const keyOf = (d) => `${day(d.date)}|${cityKey(d.city)}`;

async function manualDates() {
  try {
    const file = path.join(process.cwd(), 'data', 'tour.json');
    const data = JSON.parse(await readFile(file, 'utf8'));
    return Array.isArray(data) ? data : (data.dates || []);
  } catch {
    return [];
  }
}

async function bandsintownDates() {
  if (!APP_ID) return [];
  const url = `https://rest.bandsintown.com/artists/${encodeURIComponent(ARTIST)}/events?app_id=${encodeURIComponent(APP_ID)}&date=upcoming`;
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`bandsintown answered ${r.status}`);
  const events = await r.json();
  if (!Array.isArray(events)) return [];
  return events.map((e) => {
    const v = e.venue || {};
    const where = ['United States', 'Canada'].includes(v.country) ? v.region : (COUNTRY[v.country] || v.country);
    const ticket = (e.offers || []).find((o) => /ticket/i.test(o.type || '') && o.url);
    return {
      date: day(e.datetime || e.starts_at),
      city: [v.city, where].filter(Boolean).join(', '),
      venue: v.name || e.title || '',
      url: (ticket && ticket.url) || e.url || '',
      source: 'bandsintown',
    };
  }).filter((d) => d.date);
}

export default async function handler(req, res) {
  const manual = await manualDates();
  let auto = [];
  let autoError = null;
  try {
    auto = await bandsintownDates();
  } catch (err) {
    autoError = 'automatic dates unavailable';
  }

  const merged = new Map();
  for (const d of auto) merged.set(keyOf(d), d);
  for (const d of manual) {
    if (!d || !d.date) continue;
    if (d.hidden) merged.delete(keyOf(d));
    else merged.set(keyOf(d), { date: day(d.date), city: d.city || '', venue: d.venue || '', url: d.url || '', source: 'manual' });
  }

  const dates = [...merged.values()].sort((a, b) => a.date.localeCompare(b.date));
  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=86400');
  return res.status(200).json({ automatic: Boolean(APP_ID) && !autoError, dates });
}
