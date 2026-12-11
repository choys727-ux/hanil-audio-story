import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const COOKIE_NAME = 'hanil_session';
const SECRET = process.env.DATABASE_URL || 'hanil-audio-story-secret-key';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const hashBuffer = crypto.scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  if (hashBuffer.length !== keyBuffer.length) return false;
  return crypto.timingSafeEqual(hashBuffer, keyBuffer);
}

export function signToken(userId: string): string {
  const sig = crypto.createHmac('sha256', SECRET).update(userId).digest('hex');
  return `${userId}.${sig}`;
}

export function verifyToken(token: string): string | null {
  const [userId, sig] = token.split('.');
  if (!userId || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(userId).digest('hex');
  if (sig !== expected) return null;
  return userId;
}

export function attachSessionCookie(res: NextResponse, userId: string): NextResponse {
  res.cookies.set(COOKIE_NAME, signToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}

export async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;

    const userId = verifyToken(token);
    if (!userId) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        nickname: true,
        preferredLang: true,
        role: true,
        creatorProfile: true,
      },
    });

    if (!user) return null;

    return {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      preferredLang: user.preferredLang,
      role: user.role,
      creator: user.creatorProfile,
    };
  } catch (error) {
    console.error('getCurrentUser error:', error);
    return null;
  }
}