import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { getCurrentUser } from '@/lib/auth';
import { createThumbnail } from '@/lib/createThumbnail.mjs';
import { detectUploadType, readUploadForm, MAX_AUDIO_BYTES, MAX_IMAGE_BYTES, UploadTooLargeError } from '@/lib/uploadValidation';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }
    if (!user.creator && user.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: '작가 채널을 먼저 개설해 주세요.' }, { status: 403 });
    }
    const formData = await readUploadForm(req);
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: '업로드할 파일이 없습니다.' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const type = detectUploadType(buffer);
    if (!type) {
      return NextResponse.json({ error: '지원하는 오디오 또는 이미지 파일을 올려 주세요.' }, { status: 415 });
    }
    const maxBytes = type.kind === 'image' ? MAX_IMAGE_BYTES : MAX_AUDIO_BYTES;
    if (file.size > maxBytes) {
      throw new UploadTooLargeError();
    }

    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadDir, { recursive: true });

    const safeName = `${randomUUID()}${type.ext}`;
    const filePath = path.join(uploadDir, safeName);

    let thumbnailUrl: string | null = null;
    if (type.kind === 'image') {
      try {
        thumbnailUrl = await createThumbnail(buffer, safeName, uploadDir);
      } catch {
        return NextResponse.json({ error: '이미지를 읽을 수 없습니다. 다른 사진으로 다시 시도해 주세요.' }, { status: 415 });
      }
    }
    await writeFile(filePath, buffer);

    return NextResponse.json({
      url: `/uploads/${safeName}`,
      thumbnailUrl,
      fileName: file.name,
      size: file.size,
    });
  } catch (error) {
    if (error instanceof UploadTooLargeError) {
      return NextResponse.json({ error: '오디오는 20MB, 이미지는 10MB 이하로 올려 주세요.' }, { status: 413 });
    }
    console.error('Upload error:', error);
    return NextResponse.json({ error: '오디오 파일 업로드 실패' }, { status: 500 });
  }
}
