import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { attachSessionCookie, hashPassword } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = (body.email || '').trim().toLowerCase();
    const nickname = (body.nickname || '').trim();
    const password = body.password || '';
    const preferredLang = body.preferredLang === 'JA' ? 'JA' : 'KO';

    if (!email || !nickname || password.length < 4) {
      return NextResponse.json(
        { error: '이메일, 닉네임, 비밀번호(4자 이상)를 모두 입력해 주세요.' },
        { status: 400 }
      );
    }

    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      return NextResponse.json(
        { error: '이미 가입된 이메일 주소입니다.' },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        email,
        nickname,
        passwordHash: hashPassword(password),
        preferredLang,
        role: 'LISTENER',
      },
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        nickname: user.nickname,
        preferredLang: user.preferredLang,
        role: user.role,
      },
    });
    return attachSessionCookie(res, user.id);
  } catch (error) {
    console.error('Register error:', error);
    const detail = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: `회원가입 오류: ${detail}` }, { status: 500 });
  }
}