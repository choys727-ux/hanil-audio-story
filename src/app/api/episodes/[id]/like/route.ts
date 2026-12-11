import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const list = await prisma.episode.findMany({
      select: { id: true, likeCount: true },
    });
    const likes: Record<string, number> = {};
    for (const item of list) {
      likes[item.id] = item.likeCount;
    }
    return NextResponse.json({ likes });
  } catch (error) {
    console.error('Likes GET error:', error);
    return NextResponse.json({ likes: {} });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const isUnlike = body?.action === 'UNLIKE';

    const current = await prisma.episode.findUnique({
      where: { id },
      select: { likeCount: true },
    });
    if (!current) {
      return NextResponse.json({ error: '에피소드를 찾을 수 없습니다.' }, { status: 404 });
    }

    const nextCount = isUnlike
      ? Math.max(0, current.likeCount - 1)
      : current.likeCount + 1;

    const updated = await prisma.episode.update({
      where: { id },
      data: { likeCount: nextCount },
      select: { id: true, likeCount: true },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Like POST error:', error);
    return NextResponse.json({ error: '좋아요 처리 중 오류가 발생했습니다.' }, { status: 500 });
  }
}