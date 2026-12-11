import { NextRequest, NextResponse } from 'next/server';
import { convertJapaneseToKoreanPronunciation } from '@/lib/jaPronunciation';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const lines: string[] = Array.isArray(body.lines)
      ? body.lines.map((l: unknown) => (typeof l === 'string' ? l : ''))
      : typeof body.text === 'string'
      ? [body.text]
      : [];

    const pronunciations: string[] = [];
    for (const line of lines) {
      if (!line.trim()) {
        pronunciations.push('');
      } else {
        pronunciations.push(await convertJapaneseToKoreanPronunciation(line));
      }
    }
    return NextResponse.json({ pronunciations });
  } catch (error) {
    console.error('pronounce-ja error:', error);
    return NextResponse.json({ pronunciations: [] }, { status: 500 });
  }
}