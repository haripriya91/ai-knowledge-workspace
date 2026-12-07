require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
async function main() {
  const host = new URL(process.env.DATABASE_URL || '').hostname;
  if (process.env.NODE_ENV !== 'development' || process.env.LOCAL_DEV_TOOLS !== 'true' || !['localhost', '127.0.0.1', 'postgres'].includes(host)) {
    throw new Error('Local user creation requires NODE_ENV=development, LOCAL_DEV_TOOLS=true and a local PostgreSQL host.');
  }
  const email = process.argv[2]?.trim().toLowerCase();
  const password = process.env.LOCAL_DEV_PASSWORD;
  if (!email?.includes('@') || !password || password.length < 12) throw new Error('Supply email as argument and LOCAL_DEV_PASSWORD (at least 12 characters).');
  const db = new PrismaClient();
  try {
    if (await db.user.findUnique({ where: { email } })) throw new Error('Account already exists; no account was changed. Use its existing login or a different email.');
    await db.user.create({ data: { email, password: await bcrypt.hash(password, 10), name: 'Local Developer', isActive: true } });
    console.log('Created one local development account. No existing records changed.');
  } finally { await db.$disconnect(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
