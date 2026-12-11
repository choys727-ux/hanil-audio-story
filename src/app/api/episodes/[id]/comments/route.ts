import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

async function getCurrentUserFromMe(req: NextRequest) {
  try {
    const origin = req.nextUrl.origin;
    const cookieHeader = req.headers.get('cookie') || '';
    const res = await fetch(`${origin}/api/auth/me`, {
      headers: { cookie: cookieHeader },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.user || null;
  } catch {
    return null;
  }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const comments = await prisma.comment.findMany({
      where: { episodeId: id },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            nickname: true,
            role: true,
          },
        },
      },
    });
    return NextResponse.json({ comments });
  } catch (error) {
    console.error('Comments GET error:', error);
    return NextResponse.json({ comments: [] }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUserFromMe(req);
    if (!user?.id) {
      return NextResponse.json(
        { error: '댓글을 작성하려면 먼저 로그인해 주세요.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const body = await req.json();
    const content = typeof body?.content === 'string' ? body.content.trim() : '';

    if (!content) {
      return NextResponse.json({ error: '댓글 내용을 입력해 주세요.' }, { status: 400 });
    }
    if (content.length > 500) {
      return NextResponse.json(
        { error: '댓글은 최대 500자까지 작성할 수 있습니다.' },
        { status: 400 }
      );
    }

    const created = await prisma.comment.create({
      data: {
        episodeId: id,
        userId: user.id,
        content,
      },
      include: {
        user: {
          select: {
            id: true,
            nickname: true,
            role: true,
          },
        },
      },
    });

    return NextResponse.json({ comment: created });
  } catch (error) {
    console.error('Comments POST error:', error);
    return NextResponse.json(
      { error: '댓글 등록 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUserFromMe(req);
    if (!user?.id) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const { id: episodeId } = await context.params;
    const commentId = req.nextUrl.searchParams.get('commentId') || '';
    if (!commentId) {
      return NextResponse.json({ error: '삭제할 댓글 ID가 필요합니다.' }, { status: 400 });
    }

    const comment = await prisma.comment.findUnique({
      where: { id: commentId },
      include: {
        episode: {
          include: { creator: true },
        },
      },
    });

    if (!comment || comment.episodeId !== episodeId) {
      return NextResponse.json({ error: '댓글을 찾을 수 없습니다.' }, { status: 404 });
    }

    const isAuthor = comment.userId === user.id;
    const isEpisodeOwner =
      user.creator?.id && comment.episode.creatorId === user.creator.id;
    const isAdmin = user.role === 'SUPER_ADMIN';

    if (!isAuthor && !isEpisodeOwner && !isAdmin) {
      return NextResponse.json({ error: '삭제 권한이 없습니다.' }, { status: 403 });
    }

    await prisma.comment.delete({ where: { id: commentId } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Comments DELETE error:', error);
    return NextResponse.json(
      { error: '댓글 삭제 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}