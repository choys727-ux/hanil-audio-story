import { PrismaClient } from '@prisma/client';
import { randomBytes, scryptSync } from 'node:crypto';

const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';
if (!email || password.length < 12) {
  throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) in the server environment.');
}

const prisma = new PrismaClient();
try {
  const salt = randomBytes(16).toString('hex');
  const passwordHash = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
  await prisma.user.upsert({
    where: { email },
    create: { email, nickname: '총괄관리자', role: 'SUPER_ADMIN', passwordHash },
    update: { role: 'SUPER_ADMIN', passwordHash },
  });
  console.log('Administrator password configured.');
} finally {
  await prisma.$disconnect();
}
