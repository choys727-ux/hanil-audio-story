import { NextRequest, NextResponse } from 'next/server';
import { convertKoreanToJapanesePronunciation } from '@/lib/koPronunciation';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const lines: string[] = Array.isArray(body.lines)
      ? body.lines.map((l: unknown) => (typeof l === 'string' ? l : ''))
      : typeof body.text === 'string'
      ? [body.text]
      : [];

    const pronunciations = lines.map((line) =>
      line.trim() ? convertKoreanToJapanesePronunciation(line) : ''
    );

    return NextResponse.json({ pronunciations });
  } catch (error) {
    console.error('Korean pronunciation error:', error);
    return NextResponse.json(
      { error: '한국어 일본어 발음 변환 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}