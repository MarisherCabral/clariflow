// Development test accounts. Run from apps/api: node prisma/seed.mjs
import { appendFileSync, readFileSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

if (process.env.NODE_ENV === 'production') throw new Error('Never seed test accounts in production.');
if (!/^JWT_SECRET=/m.test(readFileSync('.env', 'utf8'))) {
  appendFileSync('.env', `\nJWT_SECRET="${randomBytes(32).toString('hex')}"\n`);
}
const prisma = new PrismaClient();
const org = await prisma.organization.upsert({
  where: { id: 'demo' }, update: {}, create: { id: 'demo', name: 'Demo Company' },
});
for (const role of ['ADMIN', 'MANAGER', 'REVIEWER', 'STAFF']) {
  const email = `${role.toLowerCase()}@clariflow.test`;
  const salt = randomBytes(16).toString('hex');
  const passwordHash = `${salt}:${scryptSync('ClariFlow123!', salt, 64).toString('hex')}`;
  await prisma.user.upsert({
    where: { email }, update: {}, create: { email, passwordHash, role, organizationId: org.id },
  });
  console.log(`Ready: ${email}`);
}
await prisma.$disconnect();
