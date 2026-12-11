import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';

export async function GET() {
  const sessionUser = await getCurrentUser();
  if (!sessionUser) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  }

  const fullUser = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      email: true,
      nickname: true,
      preferredLang: true,
      role: true,
      createdAt: true,
      creatorProfile: true,
    },
  });

  if (!fullUser) {
    return NextResponse.json({ error: '사용자를 찾을 수 없습니다.' }, { status: 404 });
  }

  return NextResponse.json({
    user: {
      id: fullUser.id,
      email: fullUser.email,
      nickname: fullUser.nickname,
      preferredLang: fullUser.preferredLang,
      role: fullUser.role,
      createdAt: fullUser.createdAt,
      creator: fullUser.creatorProfile,
    },
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const sessionUser = await getCurrentUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const body = await req.json();
    const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
    const preferredLang = body.preferredLang === 'JA' ? 'JA' : 'KO';
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!nickname) {
      return NextResponse.json({ error: '닉네임을 입력해 주세요.' }, { status: 400 });
    }

    const dbUser = await prisma.user.findUnique({ where: { id: sessionUser.id } });
    if (!dbUser) {
      return NextResponse.json({ error: '사용자를 찾을 수 없습니다.' }, { status: 404 });
    }

    let nextPasswordHash = dbUser.passwordHash;
    if (newPassword) {
      if (newPassword.length < 4) {
        return NextResponse.json(
          { error: '새 비밀번호는 4자 이상 입력해 주세요.' },
          { status: 400 }
        );
      }
      if (dbUser.passwordHash && !verifyPassword(currentPassword, dbUser.passwordHash)) {
        return NextResponse.json(
          { error: '현재 비밀번호가 일치하지 않습니다.' },
          { status: 400 }
        );
      }
      nextPasswordHash = hashPassword(newPassword);
    }

    const updated = await prisma.user.update({
      where: { id: sessionUser.id },
      data: {
        nickname,
        preferredLang,
        passwordHash: nextPasswordHash,
      },
      select: {
        id: true,
        email: true,
        nickname: true,
        preferredLang: true,
        role: true,
        createdAt: true,
        creatorProfile: true,
      },
    });

    return NextResponse.json({
      user: {
        id: updated.id,
        email: updated.email,
        nickname: updated.nickname,
        preferredLang: updated.preferredLang,
        role: updated.role,
        createdAt: updated.createdAt,
        creator: updated.creatorProfile,
      },
    });
  } catch (error) {
    console.error('Profile update error:', error);
    return NextResponse.json({ error: '정보 수정 중 오류가 발생했습니다.' }, { status: 500 });
  }
}