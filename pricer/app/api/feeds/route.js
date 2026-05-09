import { NextResponse } from 'next/server';
import { readData, writeData } from '@/lib/db';
import { autoDetectAndParse, normalizeFeedItem } from '@/lib/feed-parser';

// POST — fetch all feeds with autoRefresh enabled
// Call this from a cron job: POST /api/feeds/refresh
export async function POST() {
  const shops = readData('shops', []);
  const feedShops = shops.filter(s => s.feedUrl && s.autoRefresh);

  if (!feedShops.length) {
    return NextResponse.json({ message: 'No feeds to refresh', updated: 0 });
  }

  const results = [];
  let allOffers = readData('offers', []);

  for (const shop of feedShops) {
    try {
      const resp = await fetch(shop.feedUrl, {
        headers: {
          'User-Agent': 'PrisJaeger/1.0 Feed Fetcher',
          'Accept': 'text/xml, application/xml, application/json, text/csv, */*',
        },
        signal: AbortSignal.timeout(30000),
      });

      if (!resp.ok) {
        results.push({ shopId: shop.id, name: shop.name, error: `HTTP ${resp.status}` });
        continue;
      }

      const text = await resp.text();
      const { data, format } = autoDetectAndParse(text);

      if (!data.length) {
        results.push({ shopId: shop.id, name: shop.name, error: 'No products found' });
        continue;
      }

      const normalized = data.map(item => normalizeFeedItem(item, shop.id));

      // Remove old offers for this shop, add new
      allOffers = [...allOffers.filter(o => o.shopId !== shop.id), ...normalized];

      // Update lastFetched
      shop.lastFetched = Date.now();

      results.push({
        shopId: shop.id,
        name: shop.name,
        count: normalized.length,
        format,
      });
    } catch (err) {
      results.push({ shopId: shop.id, name: shop.name, error: err.message });
    }
  }

  writeData('offers', allOffers);
  writeData('shops', shops);

  return NextResponse.json({
    updated: results.filter(r => !r.error).length,
    failed: results.filter(r => r.error).length,
    results,
  });
}
