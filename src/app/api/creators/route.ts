import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  try {
    const creators = await prisma.creator.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return NextResponse.json({ creators });
  } catch (error) {
    console.error('Failed to fetch creators:', error);
    return NextResponse.json({ error: '크리에이터 목록 조회 실패' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const body = await req.json();
    const avatarEmoji = (body.avatarEmoji || '🎙️').trim();
    const nameKo = (body.nameKo || '').trim();
    const nameJa = (body.nameJa || nameKo).trim();
    const regionKo = (body.regionKo || '').trim();
    const regionJa = (body.regionJa || regionKo).trim();
    const seriesKo = (body.seriesKo || '').trim();
    const seriesJa = (body.seriesJa || seriesKo).trim();
    const bioKo = (body.bioKo || '').trim();
    const bioJa = (body.bioJa || bioKo).trim();

    if (!nameKo || !regionKo || !seriesKo) {
      return NextResponse.json(
        { error: '활동명, 활동 도시(지역), 시리즈명을 입력해 주세요.' },
        { status: 400 }
      );
    }

    const creator = await prisma.creator.upsert({
      where: { userId: user.id },
      update: {
        avatarEmoji,
        nameKo,
        nameJa,
        regionKo,
        regionJa,
        seriesKo,
        seriesJa,
        bioKo,
        bioJa,
      },
      create: {
        userId: user.id,
        avatarEmoji,
        nameKo,
        nameJa,
        regionKo,
        regionJa,
        seriesKo,
        seriesJa,
        bioKo,
        bioJa,
      },
    });

    if (user.role === 'LISTENER') {
      await prisma.user.update({
        where: { id: user.id },
        data: { role: 'CREATOR' },
      });
    }

    return NextResponse.json({ creator }, { status: 201 });
  } catch (error) {
    console.error('Failed to create/update creator:', error);
    return NextResponse.json({ error: '작가 채널 저장에 실패했습니다.' }, { status: 500 });
  }
}