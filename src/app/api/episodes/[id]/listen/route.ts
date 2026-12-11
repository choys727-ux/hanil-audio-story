import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : 'guest-session';
    const eventType = typeof body.eventType === 'string' ? body.eventType : 'PLAY_START';
    const watchedSec = typeof body.watchedSec === 'number' ? body.watchedSec : 0;

    const updatedEpisode = await prisma.episode.update({
      where: { id },
      data: {
        ...(eventType === 'PLAY_START' ? { playCount: { increment: 1 } } : {}),
      },
    });

    await prisma.listenLog.create({
      data: {
        episodeId: id,
        sessionId,
        eventType,
        watchedSec,
      },
    });

    return NextResponse.json({ playCount: updatedEpisode.playCount });
  } catch (error) {
    console.error('Failed to log listen event:', error);
    return NextResponse.json(
      { error: '청취 기록 저장에 실패했습니다.' },
      { status: 500 }
    );
  }
}