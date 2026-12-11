import { PrismaService } from '../modules/prisma/prisma.service';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PublicCatalogueService } from '../modules/public-catalogue/public-catalogue.module';
async function main() {
  const args = process.argv.slice(2),
    summary = args.includes('--summary');
  const target = args.find((arg) => !arg.startsWith('--'));
  if (!target)
    throw new Error(
      'Usage: npm run public:prepare -- <workspace-id-or-slug|all|failed> [--summary]. --summary may spend Claude API credits.',
    );
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const service = app.get(PublicCatalogueService);
    const identifiers =
      target === 'all'
        ? (await service.identifiers()).map((row) => row.id)
        : target === 'failed'
          ? (await service.failedIdentifiers()).map((row) => row.id)
          : [target];
    if (!identifiers.length) console.log(target === 'failed' ? 'No failed public workspaces to retry.' : 'No public workspaces found.');
    for (const slug of identifiers) {
      try {
        console.log(await service.prepare(slug, summary));
      } catch (error) {
        process.exitCode = 1;
        console.error(
          slug,
          error instanceof Error ? error.message : 'Preparation failed',
        );
      }
    }
  } finally {
    await app.get(PrismaService).$disconnect();
    await app.close();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
