// Auto-detect format and parse feed content
export function autoDetectAndParse(text) {
  const trimmed = text.trim();

  // Try XML first
  if (trimmed.startsWith('<?xml') || trimmed.startsWith('<')) {
    try {
      const r = parseXMLServer(trimmed);
      if (r.length) return { data: r, format: 'XML' };
    } catch {}
  }

  // Try JSON
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const r = JSON.parse(trimmed);
      const arr = Array.isArray(r) ? r : r.products || r.items || r.offers || r.feed || r.data || [r];
      if (arr.length) return { data: Array.isArray(arr) ? arr : [], format: 'JSON' };
    } catch {}
  }

  // Try CSV/TSV
  try {
    const r = parseCSV(trimmed);
    if (r.length) return { data: r, format: 'CSV' };
  } catch {}

  return { data: [], format: '?' };
}

function parseCSV(text) {
  const lines = text.split('\n');
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ',';
  const hdr = lines[0].split(sep).map(h => h.trim().replace(/^['"]|['"]$/g, '').toLowerCase());
  return lines.slice(1).filter(l => l.trim()).map(ln => {
    const v = ln.split(sep).map(c => c.trim().replace(/^['"]|['"]$/g, ''));
    const o = {};
    hdr.forEach((h, i) => (o[h] = v[i] || ''));
    return o;
  });
}

// Simple XML parser for server-side (no DOMParser available)
function parseXMLServer(text) {
  const items = [];
  // Match product/item/entry/offer blocks
  const blockRegex = /<(product|item|entry|offer|produkt)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;
  while ((match = blockRegex.exec(text)) !== null) {
    const block = match[2];
    const obj = {};
    // Extract child elements
    const fieldRegex = /<([a-zA-Z0-9_:]+)\b[^>]*>([\s\S]*?)<\/\1>/g;
    let fieldMatch;
    while ((fieldMatch = fieldRegex.exec(block)) !== null) {
      const key = fieldMatch[1].toLowerCase().replace(/^g:/, '');
      const val = fieldMatch[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
      obj[key] = val;
    }
    if (Object.keys(obj).length > 0) items.push(obj);
  }
  return items;
}

// Normalize a raw feed item into our standard format
export function normalizeFeedItem(raw, shopId) {
  const g = (...keys) => {
    for (const k of keys) {
      if (!k) continue;
      const v = raw[k] || raw[k?.toLowerCase()];
      if (v) return String(v).trim();
    }
    return '';
  };

  const priceStr = g('price', 'pris', 'sale_price', 'salgspris', 'current_price', 'productprice', 'sellprice');
  const price = parseFloat(priceStr.replace(/[^0-9.,]/g, '').replace(',', '.')) || 0;
  const origStr = g('original_price', 'was_price', 'list_price', 'normalpris', 'originalprice', 'previousprice', 'retailprice');
  const orig = parseFloat(origStr.replace(/[^0-9.,]/g, '').replace(',', '.')) || price;
  const ship = parseFloat(g('shipping', 'shipping_cost', 'fragt', 'delivery_cost', 'shippingcost').replace(/[^0-9.,]/g, '').replace(',', '.')) || 0;
  const stockVal = g('availability', 'in_stock', 'stock', 'lagerstatus', 'instock').toLowerCase();

  return {
    id: Math.random().toString(36).slice(2, 10),
    shopId,
    name: g('name', 'title', 'product_name', 'produktnavn', 'productname') || 'Ukendt produkt',
    ean: g('ean', 'gtin', 'barcode', 'ean13', 'eancode'),
    sku: g('sku', 'mpn', 'product_id', 'varenummer', 'id', 'productid'),
    brand: g('brand', 'manufacturer', 'mærke', 'producent', 'brandname'),
    category: g('category', 'kategori', 'product_type', 'categoryname', 'categorypath') || 'Øvrige',
    price,
    originalPrice: orig,
    image: g('image', 'image_url', 'imageurl', 'image_link', 'billede', 'imagelink', 'productimage'),
    url: g('url', 'link', 'product_url', 'deeplink', 'affiliate_url', 'tracking_url', 'trackingurl', 'programurl', 'affiliateurl') || '#',
    description: g('description', 'beskrivelse', 'short_description', 'productdescription'),
    inStock: stockVal ? !['out of stock', 'nej', 'false', '0', 'udsolgt', 'unavailable'].includes(stockVal) : true,
    shipping: ship,
    totalPrice: price + ship,
    importedAt: Date.now(),
  };
}
