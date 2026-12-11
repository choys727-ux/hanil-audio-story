import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

async function authorizeEpisode(id: string) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }
  const episode = await prisma.episode.findUnique({
    where: { id },
    select: { creatorId: true },
  });
  if (!episode) {
    return NextResponse.json({ error: '이야기를 찾을 수 없습니다.' }, { status: 404 });
  }
  if (user.role !== 'SUPER_ADMIN' && user.creator?.id !== episode.creatorId) {
    return NextResponse.json({ error: '수정 또는 삭제 권한이 없습니다.' }, { status: 403 });
  }
  return null;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const denied = await authorizeEpisode(id);
    if (denied) return denied;
    const body = await req.json();

    const titleKo = typeof body.titleKo === 'string' ? body.titleKo.trim() : '';
    const titleJa = typeof body.titleJa === 'string' ? body.titleJa.trim() : '';
    const origLang = body.origLang === 'JA' ? 'JA' : 'KO';
    const audioUrl = typeof body.audioUrl === 'string' ? body.audioUrl.trim() : '';
    const durationSec = typeof body.durationSec === 'number' ? body.durationSec : 60;
    const imageUrls = Array.isArray(body.imageUrls) ? body.imageUrls : [];
    const scripts = Array.isArray(body.scripts) ? body.scripts : [];

    if (!titleKo) {
      return NextResponse.json({ error: '제목을 입력해 주세요.' }, { status: 400 });
    }

    const updated = await prisma.episode.update({
      where: { id },
      data: {
        origLang,
        titleKo,
        titleJa: titleJa || titleKo,
        ...(audioUrl ? { audioUrl } : {}),
        durationSec,
        imageUrls,
        scripts: {
          deleteMany: {},
          create: scripts.map(
            (
              s: { origText?: string; transText?: string; startSec?: number | null },
              idx: number
            ) => ({
              lineOrder: idx + 1,
              origText: s.origText || '',
              transText: s.transText || '',
              startSec: typeof s.startSec === 'number' ? s.startSec : idx * 5,
            })
          ),
        },
      },
      include: {
        creator: true,
        scripts: { orderBy: { lineOrder: 'asc' } },
      },
    });

    return NextResponse.json({ episode: updated });
  } catch (error) {
    console.error('Episode update error:', error);
    return NextResponse.json(
      { error: '이야기 수정 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const denied = await authorizeEpisode(id);
    if (denied) return denied;
    await prisma.episode.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Episode delete error:', error);
    return NextResponse.json(
      { error: '이야기 삭제 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
