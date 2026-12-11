import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { attachSessionCookie, verifyPassword } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        { error: '이메일과 비밀번호를 입력해 주세요.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json(
        { error: '가입되지 않은 이메일이거나 비밀번호가 일치하지 않습니다.' },
        { status: 401 }
      );
    }

    if (!user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: '가입되지 않은 이메일이거나 비밀번호가 일치하지 않습니다.' },
        { status: 401 }
      );
    }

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
    console.error('Login error:', error);
    return NextResponse.json({ error: '로그인 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
