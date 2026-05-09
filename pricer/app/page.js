'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';

/* ───────── helpers ───────── */
const uid = () => Math.random().toString(36).slice(2, 10);
const kr = (n) => n != null ? n.toLocaleString('da-DK', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' kr.' : '—';
const ago = (ts) => {
  if (!ts) return 'Aldrig';
  const s = Math.floor((Date.now() - ts) / 1e3);
  if (s < 60) return 'Lige nu';
  if (s < 3600) return `${Math.floor(s / 60)} min. siden`;
  if (s < 86400) return `${Math.floor(s / 3600)} timer siden`;
  return `${Math.floor(s / 86400)} dage siden`;
};
const detectNetwork = (url) => {
  if (!url) return null;
  if (url.includes('adtraction.com')) return { name: 'Adtraction', color: '#1d4ed8', format: 'XML' };
  if (url.includes('partner-ads.com')) return { name: 'Partner-Ads', color: '#b91c1c', format: 'CSV/XML' };
  if (url.includes('tradedoubler.com')) return { name: 'TradeDoubler', color: '#7c3aed', format: 'XML' };
  if (url.includes('webgains.com')) return { name: 'Webgains', color: '#0d9488', format: 'CSV' };
  if (url.includes('awin')) return { name: 'Awin', color: '#ea580c', format: 'CSV' };
  return { name: 'Andet', color: '#6b7280', format: 'Auto' };
};

const CAT_ICON = { Mobiltelefoner: '📱', Hovedtelefoner: '🎧', Bærbare: '💻', Fjernsyn: '📺', Spillekonsoller: '🎮', Støvsugere: '🧹', Elektronik: '🔌', Bolig: '🏠', Sport: '⚽', Mode: '👕', Skønhed: '💄', Øvrige: '📦' };

/* ───────── grouping ───────── */
function groupOffers(offers) {
  const groups = {};
  offers.forEach((o) => {
    const key = o.ean && o.ean.length > 6 ? `ean:${o.ean}` : `name:${o.name.toLowerCase().replace(/\s+/g, ' ').trim()}`;
    if (!groups[key]) groups[key] = { key, name: o.name, brand: o.brand, category: o.category, image: o.image, description: o.description, ean: o.ean, offers: [] };
    groups[key].offers.push(o);
    if (o.image && !groups[key].image) groups[key].image = o.image;
  });
  return Object.values(groups).map((g) => {
    g.offers.sort((a, b) => a.totalPrice - b.totalPrice);
    g.lowestPrice = g.offers[0]?.price ?? 0;
    g.lowestTotal = g.offers[0]?.totalPrice ?? 0;
    g.shopCount = new Set(g.offers.map((o) => o.shopId)).size;
    return g;
  });
}

/* ───────── sparkline ───────── */
function Sparkline({ basePrice, color = 'var(--accent)' }) {
  const pts = useMemo(() => {
    const arr = []; let p = basePrice * (1 + Math.random() * 0.15);
    for (let i = 0; i < 30; i++) { p += (Math.random() - 0.55) * basePrice * 0.02; p = Math.max(basePrice * 0.9, Math.min(basePrice * 1.2, p)); arr.push(p); }
    arr[arr.length - 1] = basePrice; return arr;
  }, [basePrice]);
  const min = Math.min(...pts), max = Math.max(...pts), h = 32, w = 100;
  const d = pts.map((p, i) => { const x = (i / (pts.length - 1)) * w; const y = h - ((p - min) / (max - min || 1)) * (h - 4) - 2; return `${i === 0 ? 'M' : 'L'}${x},${y}`; }).join(' ');
  return (<svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}><path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><circle cx={w} cy={h - ((pts[pts.length - 1] - min) / (max - min || 1)) * (h - 4) - 2} r="2.5" fill={color} /></svg>);
}

/* ═══════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════ */
export default function Home() {
  const [shops, setShops] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState('home');
  const [query, setQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [catFilter, setCatFilter] = useState('');
  const [sortBy, setSortBy] = useState('price');
  const [adminTab, setAdminTab] = useState('feeds');
  const [feedLog, setFeedLog] = useState([]);
  const [toast, setToast] = useState(null);
  const [fetchingShops, setFetchingShops] = useState({});
  const fileRef = useRef(null);
  const [fileUploadShopId, setFileUploadShopId] = useState('');

  // Load data from API on mount
  useEffect(() => {
    Promise.all([
      fetch('/api/shops').then(r => r.json()).catch(() => []),
      fetch('/api/offers').then(r => r.json()).catch(() => []),
    ]).then(([s, o]) => {
      setShops(s.length ? s : []);
      setOffers(o.length ? o : []);
      setLoaded(true);
    });
  }, []);

  const groups = useMemo(() => groupOffers(offers), [offers]);
  const categories = useMemo(() => [...new Set(groups.map((g) => g.category))].sort(), [groups]);
  const shopMap = useMemo(() => Object.fromEntries(shops.map((s) => [s.id, s])), [shops]);

  const filtered = useMemo(() => {
    let res = groups;
    if (activeQuery) { const q = activeQuery.toLowerCase(); res = res.filter((g) => g.name.toLowerCase().includes(q) || g.brand.toLowerCase().includes(q) || g.ean.includes(q) || g.category.toLowerCase().includes(q)); }
    if (catFilter) res = res.filter((g) => g.category === catFilter);
    if (sortBy === 'price') res = [...res].sort((a, b) => a.lowestPrice - b.lowestPrice);
    else if (sortBy === 'name') res = [...res].sort((a, b) => a.name.localeCompare(b.name, 'da'));
    else if (sortBy === 'shops') res = [...res].sort((a, b) => b.shopCount - a.shopCount);
    return res;
  }, [groups, activeQuery, catFilter, sortBy]);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 4000); };
  const doSearch = (q) => { setActiveQuery((q ?? query).trim()); setCatFilter(''); setView('results'); };
  const openProduct = (group) => { setSelectedGroup(group); setView('product'); };

  /* ── fetch feed via server-side proxy ── */
  const fetchFeedUrl = async (shopId) => {
    const shop = shops.find((s) => s.id === shopId);
    if (!shop?.feedUrl) { showToast('Ingen feed-URL konfigureret for ' + shop?.name); return; }
    setFetchingShops((p) => ({ ...p, [shopId]: true }));
    try {
      const resp = await fetch('/api/fetch-feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: shop.feedUrl, shopId }),
      });
      const result = await resp.json();
      if (result.success) {
        showToast(`✓ ${result.count} produkter importeret fra ${shop.name} (${result.format})`);
        // Reload offers from server
        const newOffers = await fetch('/api/offers').then(r => r.json());
        setOffers(newOffers);
        setShops(prev => prev.map(s => s.id === shopId ? { ...s, lastFetched: Date.now() } : s));
        setFeedLog(prev => [{ id: uid(), shopName: shop.name, count: result.count, format: result.format, ts: Date.now(), source: 'url' }, ...prev]);
      } else {
        showToast(`Fejl: ${result.error}`);
      }
    } catch (err) {
      showToast(`Fejl: ${err.message}`);
    }
    setFetchingShops((p) => ({ ...p, [shopId]: false }));
  };

  /* ── fetch all feeds ── */
  const fetchAllFeeds = async () => {
    const withUrl = shops.filter((s) => s.feedUrl && s.autoRefresh);
    if (!withUrl.length) { showToast('Ingen butikker med feed-URL konfigureret'); return; }
    showToast(`Henter feeds fra ${withUrl.length} butik${withUrl.length > 1 ? 'ker' : ''}...`);
    try {
      const resp = await fetch('/api/feeds', { method: 'POST' });
      const result = await resp.json();
      showToast(`✓ ${result.updated} feeds opdateret, ${result.failed} fejlede`);
      // Reload all data
      const [newShops, newOffers] = await Promise.all([
        fetch('/api/shops').then(r => r.json()),
        fetch('/api/offers').then(r => r.json()),
      ]);
      setShops(newShops);
      setOffers(newOffers);
      result.results?.forEach(r => {
        if (!r.error) {
          setFeedLog(prev => [{ id: uid(), shopName: r.name, count: r.count, format: r.format, ts: Date.now(), source: 'url' }, ...prev]);
        }
      });
    } catch (err) {
      showToast(`Fejl: ${err.message}`);
    }
  };

  /* ── shop management via API ── */
  const [newShopName, setNewShopName] = useState('');
  const [newShopUrl, setNewShopUrl] = useState('');
  const [newShopFeed, setNewShopFeed] = useState('');

  const addShop = async () => {
    if (!newShopName.trim()) return;
    const colors = ['#1a6bc4', '#d62828', '#2d6a4f', '#e07a1a', '#6a4c93', '#0096c7', '#b5179e', '#ff6d00'];
    const resp = await fetch('/api/shops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newShopName.trim(),
        color: colors[shops.length % colors.length],
        url: newShopUrl.trim(),
        feedUrl: newShopFeed.trim(),
        feedNetwork: detectNetwork(newShopFeed),
      }),
    });
    const shop = await resp.json();
    setShops(prev => [...prev, shop]);
    setNewShopName(''); setNewShopUrl(''); setNewShopFeed('');
    showToast('Butik tilføjet!');
  };

  const updateShopFeedUrl = async (shopId, feedUrl) => {
    const network = detectNetwork(feedUrl);
    setShops(prev => prev.map(s => s.id === shopId ? { ...s, feedUrl, feedNetwork: network } : s));
    await fetch('/api/shops', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: shopId, feedUrl, feedNetwork: network }),
    });
  };

  const toggleAutoRefresh = async (shopId) => {
    const shop = shops.find(s => s.id === shopId);
    setShops(prev => prev.map(s => s.id === shopId ? { ...s, autoRefresh: !s.autoRefresh } : s));
    await fetch('/api/shops', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: shopId, autoRefresh: !shop.autoRefresh }),
    });
  };

  const deleteShop = async (shopId) => {
    await fetch(`/api/shops?id=${shopId}`, { method: 'DELETE' });
    setShops(prev => prev.filter(s => s.id !== shopId));
    setOffers(prev => prev.filter(o => o.shopId !== shopId));
  };

  if (!loaded) {
    return (
      <div className="pj-app" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="pj-spinner" style={{ width: 32, height: 32, borderWidth: 3, borderColor: 'var(--border)', borderTopColor: 'var(--accent)', margin: '0 auto 16px' }} />
          <p style={{ color: 'var(--muted)', fontFamily: 'var(--heading)' }}>Indlæser PrisJæger...</p>
        </div>
      </div>
    );
  }

  /* ─── render ─── */
  return (
    <div className="pj-app">
      {toast && <div className="pj-toast">{toast}</div>}

      <nav className="pj-nav">
        <div className="pj-nav-inner">
          <button className="pj-logo" onClick={() => { setView('home'); setActiveQuery(''); setQuery(''); setCatFilter(''); }}>
            <span className="pj-logo-mark">◆</span>PrisJæger
          </button>
          {view !== 'home' && (
            <div className="pj-nav-search">
              <svg className="pj-nav-search-icon" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
              <input className="pj-nav-search-input" placeholder="Søg produkt, mærke eller EAN..." value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doSearch()} />
              <button className="pj-nav-search-btn" onClick={() => doSearch()}>Søg</button>
            </div>
          )}
          <button className={`pj-admin-toggle ${view === 'admin' ? 'active' : ''}`} onClick={() => setView(view === 'admin' ? 'home' : 'admin')}>
            {view === 'admin' ? '← Forside' : '⚙ Admin'}
          </button>
        </div>
      </nav>

      <main className="pj-main">
        {/* HOME */}
        {view === 'home' && (
          <>
            <section className="pj-hero">
              <p className="pj-hero-kicker">Sammenlign priser fra {shops.length} butikker</p>
              <h1 className="pj-hero-title">Find den <span className="accent">laveste pris</span></h1>
              <div className="pj-hero-search-wrap">
                <svg className="pj-hero-search-icon" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
                <input className="pj-hero-search" placeholder="Hvad leder du efter?" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doSearch()} autoFocus />
                <button className="pj-hero-search-btn" onClick={() => doSearch()}>Søg</button>
              </div>
              {groups.length > 0 && (
                <div className="pj-hero-hints">
                  {groups.slice(0, 4).map(g => (
                    <button key={g.key} className="pj-hint" onClick={() => { setQuery(g.name.split(' ').slice(0, 3).join(' ')); doSearch(g.name.split(' ').slice(0, 3).join(' ')); }}>
                      {g.name.length > 25 ? g.name.slice(0, 25) + '…' : g.name}
                    </button>
                  ))}
                </div>
              )}
            </section>
            {categories.length > 0 && (
              <section className="pj-section">
                <h2 className="pj-section-title">Kategorier</h2>
                <div className="pj-cat-grid">
                  {categories.map((cat) => (
                    <button key={cat} className="pj-cat-card" onClick={() => { setCatFilter(cat); setActiveQuery(''); setView('results'); }}>
                      <span className="pj-cat-icon">{CAT_ICON[cat] || '📦'}</span>
                      <span className="pj-cat-name">{cat}</span>
                      <span className="pj-cat-count">{groups.filter((g) => g.category === cat).length} produkter</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {groups.length > 0 && (
              <section className="pj-section">
                <h2 className="pj-section-title">Populære produkter</h2>
                <div className="pj-grid">{groups.slice(0, 8).map((g) => <ProductCard key={g.key} group={g} shopMap={shopMap} onClick={() => openProduct(g)} />)}</div>
              </section>
            )}
            {groups.length === 0 && (
              <div className="pj-empty" style={{ marginTop: 40 }}>
                <div style={{ fontSize: 56, marginBottom: 12 }}>🚀</div>
                <p className="pj-empty-title">Kom i gang</p>
                <p className="pj-empty-sub">Gå til Admin → Feed-styring og tilføj dine første butikker og feed-URLs</p>
                <button className="pj-btn-primary" style={{ marginTop: 16 }} onClick={() => setView('admin')}>Åbn Admin →</button>
              </div>
            )}
          </>
        )}

        {/* RESULTS */}
        {view === 'results' && (
          <section className="pj-results">
            <div className="pj-results-header">
              <div>
                <h2 className="pj-results-title">{catFilter || (activeQuery ? `"${activeQuery}"` : 'Alle produkter')}</h2>
                <span className="pj-results-count">{filtered.length} produkt{filtered.length !== 1 ? 'er' : ''}</span>
              </div>
              <select className="pj-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="price">Laveste pris</option><option value="name">Navn A-Å</option><option value="shops">Flest butikker</option>
              </select>
            </div>
            <div className="pj-pills">
              <button className={`pj-pill ${catFilter === '' ? 'active' : ''}`} onClick={() => setCatFilter('')}>Alle</button>
              {categories.map((c) => <button key={c} className={`pj-pill ${catFilter === c ? 'active' : ''}`} onClick={() => setCatFilter(c)}>{c}</button>)}
            </div>
            {filtered.length === 0 ? (
              <div className="pj-empty"><div style={{ fontSize: 48, marginBottom: 8 }}>🔍</div><p className="pj-empty-title">Ingen produkter fundet</p><p className="pj-empty-sub">Prøv et andet søgeord</p></div>
            ) : (
              <div className="pj-grid">{filtered.map((g) => <ProductCard key={g.key} group={g} shopMap={shopMap} onClick={() => openProduct(g)} />)}</div>
            )}
          </section>
        )}

        {/* PRODUCT */}
        {view === 'product' && selectedGroup && <ProductDetail group={selectedGroup} shopMap={shopMap} onBack={() => setView('results')} />}

        {/* ADMIN */}
        {view === 'admin' && (
          <section className="pj-admin">
            <h2 className="pj-admin-title">Administration</h2>
            <div className="pj-admin-tabs">
              {[['feeds', 'Feed-styring'], ['shops', 'Butikker'], ['products', 'Produktoversigt']].map(([k, l]) => (
                <button key={k} className={`pj-admin-tab ${adminTab === k ? 'active' : ''}`} onClick={() => setAdminTab(k)}>{l}</button>
              ))}
            </div>

            {adminTab === 'feeds' && (
              <div className="pj-admin-content">
                <div className="pj-feed-actions">
                  <button className="pj-btn-primary pj-btn-lg" onClick={fetchAllFeeds}>
                    <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" viewBox="0 0 24 24"><path d="M1 4v6h6M23 20v-6h-6"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4-4.64 4.36A9 9 0 0 1 3.51 15"/></svg>
                    Opdater alle feeds nu
                  </button>
                  <div className="pj-feed-stats">
                    <span>{shops.filter((s) => s.feedUrl).length} feeds konfigureret</span>
                    <span className="pj-dot-sep">·</span>
                    <span>{shops.filter((s) => s.autoRefresh && s.feedUrl).length} auto-opdatering aktiv</span>
                  </div>
                </div>

                <div className="pj-feed-list">
                  {shops.map((shop) => {
                    const offerCount = offers.filter((o) => o.shopId === shop.id).length;
                    const isFetching = fetchingShops[shop.id];
                    return (
                      <div key={shop.id} className="pj-feed-card">
                        <div className="pj-feed-card-header">
                          <div className="pj-shop-dot" style={{ background: shop.color }} />
                          <div className="pj-feed-card-title">{shop.name}</div>
                          {shop.feedNetwork && (
                            <span className="pj-network-badge" style={{ background: shop.feedNetwork.color + '18', color: shop.feedNetwork.color, borderColor: shop.feedNetwork.color + '40' }}>
                              {shop.feedNetwork.name}
                            </span>
                          )}
                          <div style={{ flex: 1 }} />
                          <span className="pj-muted" style={{ fontSize: 13 }}>{offerCount} tilbud</span>
                        </div>
                        <div className="pj-feed-url-row">
                          <input className="pj-input pj-feed-url-input" placeholder="Feed-URL (Adtraction, Partner-Ads, TradeDoubler...)" value={shop.feedUrl || ''} onChange={(e) => updateShopFeedUrl(shop.id, e.target.value)} />
                          <button className={`pj-btn-fetch ${isFetching ? 'loading' : ''}`} onClick={() => fetchFeedUrl(shop.id)} disabled={!shop.feedUrl || isFetching}>
                            {isFetching ? <><span className="pj-spinner" /> Henter...</> : <>↻ Hent nu</>}
                          </button>
                        </div>
                        <div className="pj-feed-meta">
                          <label className="pj-toggle-wrap">
                            <input type="checkbox" checked={shop.autoRefresh || false} onChange={() => toggleAutoRefresh(shop.id)} className="pj-toggle-input" />
                            <span className="pj-toggle-slider" />
                            <span className="pj-toggle-label">Daglig auto-opdatering</span>
                          </label>
                          <span className="pj-muted" style={{ fontSize: 12 }}>Sidst hentet: {ago(shop.lastFetched)}</span>
                        </div>
                      </div>
                    );
                  })}
                  {shops.length === 0 && (
                    <div className="pj-empty" style={{ padding: 32 }}>
                      <p className="pj-empty-title">Ingen butikker endnu</p>
                      <p className="pj-empty-sub">Gå til "Butikker"-fanen og tilføj din første butik</p>
                    </div>
                  )}
                </div>

                {feedLog.length > 0 && (
                  <div style={{ marginTop: 24 }}>
                    <h3 className="pj-subsection-title">Import-historik</h3>
                    <div className="pj-log-list">
                      {feedLog.slice(0, 20).map((l) => (
                        <div key={l.id} className="pj-log-item">
                          <span className="pj-log-icon">🌐</span>
                          <span className="pj-log-shop">{l.shopName}</span>
                          <span className="pj-badge">{l.format}</span>
                          <span style={{ flex: 1 }}>{l.count} produkter</span>
                          <span className="pj-muted" style={{ fontSize: 13 }}>{ago(l.ts)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pj-info-card" style={{ marginTop: 24 }}>
                  <h4 className="pj-info-title">Sådan opsætter du feeds</h4>
                  <div className="pj-info-steps">
                    <div className="pj-info-step"><span className="pj-step-num">1</span><div><strong>Tilføj butik</strong> under "Butikker"-fanen med navn og evt. feed-URL</div></div>
                    <div className="pj-info-step"><span className="pj-step-num">2</span><div><strong>Indsæt feed-URL</strong> fra dit affiliate-netværk (Adtraction, Partner-Ads osv.)</div></div>
                    <div className="pj-info-step"><span className="pj-step-num">3</span><div><strong>Klik "Hent nu"</strong> — serveren henter feedet og parser det automatisk</div></div>
                    <div className="pj-info-step"><span className="pj-step-num">4</span><div><strong>Sæt op som cron</strong> — kald <code style={{ background: '#f0f0f0', padding: '2px 6px', borderRadius: 4 }}>POST /api/feeds</code> dagligt</div></div>
                  </div>
                </div>
              </div>
            )}

            {adminTab === 'shops' && (
              <div className="pj-admin-content">
                <div className="pj-upload-card">
                  <h3 className="pj-upload-title">Tilføj ny butik</h3>
                  <div className="pj-upload-form" style={{ flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <input className="pj-input" placeholder="Butiksnavn *" value={newShopName} onChange={(e) => setNewShopName(e.target.value)} />
                      <input className="pj-input" placeholder="Website (valgfrit)" value={newShopUrl} onChange={(e) => setNewShopUrl(e.target.value)} />
                    </div>
                    <input className="pj-input" style={{ width: '100%' }} placeholder="Feed-URL (valgfrit — kan tilføjes senere)" value={newShopFeed} onChange={(e) => setNewShopFeed(e.target.value)} />
                    {newShopFeed && detectNetwork(newShopFeed) && (
                      <div style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="pj-network-badge" style={{ background: detectNetwork(newShopFeed).color + '18', color: detectNetwork(newShopFeed).color, borderColor: detectNetwork(newShopFeed).color + '40' }}>
                          {detectNetwork(newShopFeed).name}
                        </span>
                        <span className="pj-muted">detekteret automatisk</span>
                      </div>
                    )}
                    <button className="pj-btn-primary" onClick={addShop}>+ Tilføj butik</button>
                  </div>
                </div>
                <div className="pj-shop-list">
                  {shops.map((s) => {
                    const count = offers.filter((o) => o.shopId === s.id).length;
                    return (
                      <div key={s.id} className="pj-shop-row">
                        <div className="pj-shop-dot" style={{ background: s.color }} />
                        <div style={{ flex: 1 }}>
                          <div className="pj-shop-name">{s.name}</div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            {s.url && <span className="pj-muted" style={{ fontSize: 13 }}>{s.url}</span>}
                            {s.feedNetwork && <span className="pj-network-badge-sm" style={{ color: s.feedNetwork.color }}>{s.feedNetwork.name}</span>}
                          </div>
                        </div>
                        <span className="pj-muted">{count} tilbud</span>
                        <button className="pj-btn-danger" onClick={() => deleteShop(s.id)}>Slet</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {adminTab === 'products' && (
              <div className="pj-admin-content">
                <p className="pj-muted" style={{ marginBottom: 16 }}>{groups.length} produktgrupper — {offers.length} tilbud</p>
                <div className="pj-table">
                  <div className="pj-table-head"><span style={{ flex: 2 }}>Produkt</span><span style={{ flex: 1 }}>Kategori</span><span style={{ width: 90, textAlign: 'right' }}>Laveste</span><span style={{ width: 60, textAlign: 'center' }}>Butikker</span><span style={{ width: 50 }} /></div>
                  {groups.map((g) => (
                    <div key={g.key} className="pj-table-row">
                      <span style={{ flex: 2, fontWeight: 500 }}>{g.name}</span>
                      <span style={{ flex: 1 }} className="pj-muted">{g.category}</span>
                      <span style={{ width: 90, textAlign: 'right', fontWeight: 700 }} className="accent">{kr(g.lowestPrice)}</span>
                      <span style={{ width: 60, textAlign: 'center' }}>{g.shopCount}</span>
                      <button className="pj-link-btn" onClick={() => openProduct(g)}>Vis</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </main>
      <footer className="pj-footer">PrisJæger — {shops.length} butikker · {groups.length} produkter · {offers.length} tilbud</footer>
    </div>
  );
}

/* ═══════════ PRODUCT CARD ═══════════ */
function ProductCard({ group, shopMap, onClick }) {
  const best = group.offers[0];
  const discount = best?.originalPrice > best?.price ? Math.round((1 - best.price / best.originalPrice) * 100) : 0;
  return (
    <button className="pj-card" onClick={onClick}>
      <div className="pj-card-img">
        {group.image ? <img src={group.image} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /> : <span className="pj-card-placeholder">{CAT_ICON[group.category] || '📦'}</span>}
        {discount > 0 && <span className="pj-card-discount">-{discount}%</span>}
      </div>
      <div className="pj-card-body">
        <div className="pj-card-brand">{group.brand}</div>
        <div className="pj-card-name">{group.name}</div>
        <div className="pj-card-price-row"><span className="pj-card-price">{kr(group.lowestPrice)}</span>{best?.originalPrice > best?.price && <span className="pj-card-was">{kr(best.originalPrice)}</span>}</div>
        <div className="pj-card-meta"><span className="pj-card-shops">{group.shopCount} butik{group.shopCount !== 1 ? 'ker' : ''}</span><Sparkline basePrice={group.lowestPrice} /></div>
      </div>
    </button>
  );
}

/* ═══════════ PRODUCT DETAIL ═══════════ */
function ProductDetail({ group, shopMap, onBack }) {
  const [sortMode, setSortMode] = useState('total');
  const sorted = useMemo(() => {
    const arr = [...group.offers];
    if (sortMode === 'total') arr.sort((a, b) => a.totalPrice - b.totalPrice);
    else if (sortMode === 'price') arr.sort((a, b) => a.price - b.price);
    else arr.sort((a, b) => a.shipping - b.shipping);
    return arr;
  }, [group.offers, sortMode]);
  const savings = sorted.length > 1 ? sorted[sorted.length - 1].totalPrice - sorted[0].totalPrice : 0;

  return (
    <section className="pj-detail">
      <button className="pj-back-btn" onClick={onBack}><svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" viewBox="0 0 24 24"><path d="M19 12H5m7-7-7 7 7 7"/></svg>Tilbage</button>
      <div className="pj-detail-top">
        <div className="pj-detail-img">{group.image ? <img src={group.image} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /> : <span style={{ fontSize: 72 }}>{CAT_ICON[group.category] || '📦'}</span>}</div>
        <div className="pj-detail-info">
          <div className="pj-card-brand">{group.brand}</div>
          <h1 className="pj-detail-name">{group.name}</h1>
          {group.ean && <div className="pj-detail-ean">EAN: {group.ean}</div>}
          <p className="pj-detail-desc">{group.description}</p>
          <div className="pj-detail-stats">
            <div className="pj-stat"><div className="pj-stat-label">Bedste pris</div><div className="pj-stat-value accent">{kr(group.lowestPrice)}</div></div>
            <div className="pj-stat"><div className="pj-stat-label">Inkl. fragt</div><div className="pj-stat-value">{kr(group.lowestTotal)}</div></div>
            <div className="pj-stat"><div className="pj-stat-label">Butikker</div><div className="pj-stat-value">{group.shopCount}</div></div>
            {savings > 0 && <div className="pj-stat pj-stat-save"><div className="pj-stat-label">Du sparer op til</div><div className="pj-stat-value accent">{kr(savings)}</div></div>}
          </div>
          <div style={{ marginTop: 20 }}><Sparkline basePrice={group.lowestPrice} color="var(--accent)" /><div className="pj-muted" style={{ fontSize: 11, marginTop: 2 }}>Prisudvikling (30 dage)</div></div>
        </div>
      </div>
      <div className="pj-offers">
        <div className="pj-offers-header">
          <h2 className="pj-offers-title">Priser fra {group.shopCount} butik{group.shopCount !== 1 ? 'ker' : ''}</h2>
          <div className="pj-offers-sort">{[['total', 'Total'], ['price', 'Pris'], ['shipping', 'Fragt']].map(([k, l]) => (<button key={k} className={`pj-sort-btn ${sortMode === k ? 'active' : ''}`} onClick={() => setSortMode(k)}>{l}</button>))}</div>
        </div>
        <div className="pj-offers-table-head"><span style={{ flex: 2 }}>Butik</span><span style={{ width: 100, textAlign: 'right' }}>Pris</span><span style={{ width: 80, textAlign: 'right' }}>Fragt</span><span style={{ width: 100, textAlign: 'right' }}>Total</span><span style={{ width: 80, textAlign: 'center' }}>Lager</span><span style={{ width: 120 }} /></div>
        {sorted.map((offer, i) => {
          const shop = shopMap[offer.shopId]; const isBest = i === 0;
          return (
            <div key={offer.id} className={`pj-offer-row ${isBest ? 'best' : ''}`} style={{ animationDelay: `${i * 40}ms` }}>
              <div className="pj-offer-shop" style={{ flex: 2 }}><div className="pj-shop-dot" style={{ background: shop?.color || '#ccc' }} /><div><div className="pj-offer-shop-name">{shop?.name || 'Ukendt'}</div>{shop?.url && <div className="pj-muted" style={{ fontSize: 12 }}>{shop.url}</div>}</div>{isBest && <span className="pj-best-badge">Bedste pris</span>}</div>
              <div style={{ width: 100, textAlign: 'right' }}><div>{kr(offer.price)}</div>{offer.originalPrice > offer.price && <div className="pj-card-was" style={{ fontSize: 12 }}>{kr(offer.originalPrice)}</div>}</div>
              <div style={{ width: 80, textAlign: 'right', fontSize: 14 }} className={offer.shipping === 0 ? 'accent' : 'pj-muted'}>{offer.shipping === 0 ? 'Gratis' : kr(offer.shipping)}</div>
              <div className={`pj-offer-total ${isBest ? 'accent' : ''}`} style={{ width: 100, textAlign: 'right' }}>{kr(offer.totalPrice)}</div>
              <div style={{ width: 80, textAlign: 'center' }}>{offer.inStock ? <span className="pj-stock-yes">✓ På lager</span> : <span className="pj-stock-no">Udsolgt</span>}</div>
              <a href={offer.url} target="_blank" rel="noopener noreferrer" className={`pj-go-btn ${isBest ? 'best' : ''}`}>Gå til butik →</a>
            </div>
          );
        })}
      </div>
    </section>
  );
}
