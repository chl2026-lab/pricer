import { NextResponse } from 'next/server';
import { readData, writeData } from '@/lib/db';

// GET all shops
export async function GET() {
  const shops = readData('shops', []);
  return NextResponse.json(shops);
}

// POST new shop
export async function POST(request) {
  const body = await request.json();
  const shops = readData('shops', []);
  const newShop = {
    id: Math.random().toString(36).slice(2, 10),
    name: body.name || 'Ny butik',
    color: body.color || '#666',
    url: body.url || '',
    feedUrl: body.feedUrl || '',
    feedNetwork: body.feedNetwork || null,
    lastFetched: null,
    autoRefresh: true,
    createdAt: Date.now(),
  };
  shops.push(newShop);
  writeData('shops', shops);
  return NextResponse.json(newShop, { status: 201 });
}

// PUT update shop
export async function PUT(request) {
  const body = await request.json();
  const shops = readData('shops', []);
  const idx = shops.findIndex(s => s.id === body.id);
  if (idx === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  shops[idx] = { ...shops[idx], ...body };
  writeData('shops', shops);
  return NextResponse.json(shops[idx]);
}

// DELETE shop
export async function DELETE(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  let shops = readData('shops', []);
  shops = shops.filter(s => s.id !== id);
  writeData('shops', shops);

  // Also remove offers for this shop
  let offers = readData('offers', []);
  offers = offers.filter(o => o.shopId !== id);
  writeData('offers', offers);

  return NextResponse.json({ success: true });
}
