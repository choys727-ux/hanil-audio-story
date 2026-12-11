import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: '파일이 첨부되지 않았습니다.' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const mimeType = file.type || '';
    const fileName = file.name.toLowerCase();

    // 1. PDF 파일 처리 (로컬 텍스트 레이어 즉시 추출)
    if (mimeType === 'application/pdf' || fileName.endsWith('.pdf')) {
      const { PDFParse } = await import('pdf-parse');
      const parser = new PDFParse({ data: buffer });
      let parsed: { text: string };
      try {
        parsed = await parser.getText();
      } finally {
        await parser.destroy();
      }
      const cleaned = (parsed.text || '')
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!cleaned) {
        return NextResponse.json(
          { error: 'PDF에서 텍스트를 찾지 못했습니다. 스캔본 PDF라면 페이지 사진으로 촬영해 올려주세요.' },
          { status: 400 }
        );
      }

      return NextResponse.json({ text: cleaned, source: 'PDF' });
    }

    // 2. 이미지 파일 처리 (유효한 Gemini 키가 있으면 우선 사용, 없으면 무료 Tesseract OCR 자동 실행)
    if (mimeType.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic)$/.test(fileName)) {
      const apiKey = (
        process.env.GEMINI_API_KEY ||
        process.env.GOOGLE_API_KEY ||
        ''
      ).trim();

      if (apiKey && apiKey.startsWith('AIza') && !apiKey.includes('여기에')) {
        try {
          const base64Data = buffer.toString('base64');
          const prompt =
            '첨부된 이미지 속 원고(한국어 또는 일본어, 인쇄물 또는 손글씨)의 본문 텍스트만 정확하게 추출해 주세요. 불필요한 설명이나 머리말 없이 원고 내용만 자연스러운 문단 줄바꿈을 유지하여 출력하세요.';

          const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      { text: prompt },
                      {
                        inline_data: {
                          mime_type: mimeType || 'image/jpeg',
                          data: base64Data,
                        },
                      },
                    ],
                  },
                ],
              }),
            }
          );

          if (geminiRes.ok) {
            const geminiData = await geminiRes.json();
            const extracted =
              geminiData?.candidates?.[0]?.content?.parts
                ?.map((p: { text?: string }) => p.text || '')
                .join('\n')
                .trim() || '';

            if (extracted) {
              return NextResponse.json({ text: extracted, source: 'GEMINI_OCR' });
            }
          }
        } catch {
          // Gemini 키가 유효하지 않거나 실패하면 아래 무료 로컬 OCR로 자동 폴백
        }
      }

      // 무료 로컬 OCR (한국어 + 일본어 + 영어 동시 인식)
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker(['kor', 'jpn', 'eng']);
      try {
        const ret = await worker.recognize(buffer);
        const cleaned = (ret.data.text || '')
          .replace(/\r\n/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();

        if (!cleaned) {
          return NextResponse.json(
            { error: '이미지에서 글자를 인식하지 못했습니다. 글자가 또렷하게 보이도록 다시 촬영해 주세요.' },
            { status: 400 }
          );
        }

        return NextResponse.json({ text: cleaned, source: 'LOCAL_OCR' });
      } finally {
        await worker.terminate();
      }
    }

    return NextResponse.json(
      { error: 'PDF 또는 이미지 파일(JPG, PNG, WEBP)만 지원합니다.' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Extract script error:', error);
    const detail = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: `원고 추출 오류: ${detail}` }, { status: 500 });
  }
}
