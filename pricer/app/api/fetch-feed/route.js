import { NextResponse } from 'next/server';
import { autoDetectAndParse, normalizeFeedItem } from '@/lib/feed-parser';
import { readData, writeData } from '@/lib/db';

export async function POST(request) {
  try {
    const { url, shopId } = await request.json();

    if (!url || !shopId) {
      return NextResponse.json({ error: 'url and shopId required' }, { status: 400 });
    }

    // Fetch the feed server-side (no CORS issues)
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'PrisJaeger/1.0 Feed Fetcher',
        'Accept': 'text/xml, application/xml, application/json, text/csv, text/plain, */*',
      },
      signal: AbortSignal.timeout(30000), // 30s timeout
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Feed returned HTTP ${response.status}` },
        { status: 502 }
      );
    }

    const text = await response.text();
    const { data, format } = autoDetectAndParse(text);

    if (!data.length) {
      return NextResponse.json(
        { error: 'No products found in feed', format },
        { status: 422 }
      );
    }

    // Normalize all items
    const normalized = data.map(item => normalizeFeedItem(item, shopId));

    // Save to persistent storage
    const allOffers = readData('offers', []);
    const filtered = allOffers.filter(o => o.shopId !== shopId);
    const updated = [...filtered, ...normalized];
    writeData('offers', updated);

    // Update shop lastFetched
    const shops = readData('shops', []);
    const updatedShops = shops.map(s =>
      s.id === shopId ? { ...s, lastFetched: Date.now() } : s
    );
    writeData('shops', updatedShops);

    return NextResponse.json({
      success: true,
      count: normalized.length,
      format,
      shopId,
    });
  } catch (error) {
    console.error('Feed fetch error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch feed' },
      { status: 500 }
    );
  }
}
