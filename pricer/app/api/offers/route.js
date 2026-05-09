import { NextResponse } from 'next/server';
import { readData } from '@/lib/db';

export async function GET() {
  const offers = readData('offers', []);
  return NextResponse.json(offers);
}
