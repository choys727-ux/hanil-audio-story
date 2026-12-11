import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const lang = searchParams.get('lang');

    const episodes = await prisma.episode.findMany({
      where: {
        isPublic: true,
        ...(lang === 'KO' || lang === 'JA' ? { origLang: lang } : {}),
        ...(q
          ? {
              OR: [
                { titleKo: { contains: q, mode: 'insensitive' } },
                { titleJa: { contains: q, mode: 'insensitive' } },
                { creator: { nameKo: { contains: q, mode: 'insensitive' } } },
                { creator: { nameJa: { contains: q, mode: 'insensitive' } } },
                { creator: { regionKo: { contains: q, mode: 'insensitive' } } },
                { creator: { regionJa: { contains: q, mode: 'insensitive' } } },
                { creator: { seriesKo: { contains: q, mode: 'insensitive' } } },
                { creator: { seriesJa: { contains: q, mode: 'insensitive' } } },
                {
                  scripts: {
                    some: {
                      OR: [
                        { origText: { contains: q, mode: 'insensitive' } },
                        { transText: { contains: q, mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        creator: true,
        _count: { select: { comments: true } },
        scripts: { orderBy: { lineOrder: 'asc' } },
      },
    });

    return NextResponse.json({ episodes });
  } catch (error) {
    console.error('Failed to fetch episodes:', error);
    return NextResponse.json({ error: '목록 조회 실패' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const body = await req.json();
    const {
      creatorId,
      origLang,
      titleKo,
      titleJa,
      audioUrl,
      imageUrls,
      durationSec,
      scripts,
    } = body;

    // 일반 크리에이터는 본인 채널로만 등록 가능, 총괄관리자는 지정 채널 허용
    const targetCreatorId =
      user.role === 'SUPER_ADMIN' && creatorId ? creatorId : user.creator?.id;

    if (!targetCreatorId) {
      return NextResponse.json(
        { error: '먼저 크리에이터(작가) 채널을 개설해 주세요.' },
        { status: 400 }
      );
    }

    if (!titleKo || !audioUrl) {
      return NextResponse.json(
        { error: '제목과 오디오 파일은 필수입니다.' },
        { status: 400 }
      );
    }

    const safeImages = Array.isArray(imageUrls)
      ? imageUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0).slice(0, 5)
      : [];

    const lastEp = await prisma.episode.findFirst({
      where: { creatorId: targetCreatorId },
      orderBy: { epNum: 'desc' },
    });
    const nextEpNum = (lastEp?.epNum || 0) + 1;

    const validScripts = Array.isArray(scripts)
      ? scripts.filter((s) => s.origText?.trim() || s.transText?.trim())
      : [];

    const created = await prisma.episode.create({
      data: {
        creatorId: targetCreatorId,
        epNum: nextEpNum,
        origLang: origLang === 'JA' ? 'JA' : 'KO',
        titleKo: titleKo.trim(),
        titleJa: (titleJa || titleKo).trim(),
        audioUrl: audioUrl.trim(),
        imageUrls: safeImages,
        durationSec: Number(durationSec) || 120,
        isPublic: true,
        scripts: {
          create: validScripts.map((line, idx) => ({
            lineOrder: idx + 1,
            origText: (line.origText || '').trim(),
            transText: (line.transText || '').trim(),
            startSec: typeof line.startSec === 'number' ? line.startSec : idx * 10,
          })),
        },
      },
      include: { creator: true,
        _count: { select: { comments: true } }, scripts: true },
    });

    return NextResponse.json({ episode: created }, { status: 201 });
  } catch (error) {
    console.error('Failed to create episode:', error);
    return NextResponse.json({ error: '에피소드 저장 실패' }, { status: 500 });
  }
}