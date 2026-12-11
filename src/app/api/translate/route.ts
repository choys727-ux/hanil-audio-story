import { NextRequest, NextResponse } from 'next/server';

async function translateFree(text: string, sl: 'ko' | 'ja', tl: 'ko' | 'ja'): Promise<string> {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) throw new Error('Translation service unavailable');
  const data = await res.json();
  if (Array.isArray(data?.[0])) {
    return data[0].map((item: unknown[]) => (Array.isArray(item) ? item[0] : '')).join('');
  }
  return '';
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const sourceLang = body.sourceLang === 'JA' ? 'ja' : 'ko';
    const targetLang = sourceLang === 'ko' ? 'ja' : 'ko';

    if (!text) {
      return NextResponse.json({ translatedText: '' });
    }

    const translatedText = await translateFree(text, sourceLang, targetLang);
    return NextResponse.json({ translatedText });
  } catch (error) {
    console.error('Translate error:', error);
    return NextResponse.json(
      { error: '자동 번역 중 일시적인 오류가 발생했습니다. 직접 입력해 주세요.' },
      { status: 500 }
    );
  }
}