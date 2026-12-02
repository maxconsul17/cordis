import { buildApp } from './app.js';

const port = Number(process.env.PORT || 4000);
const host = '0.0.0.0';

async function main() {
  const app = await buildApp();
  await app.fastify.listen({ port, host });
  console.log(`[cordis-api] listening on http://${host}:${port}`);

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[cordis-api] fatal startup error:', err);
  process.exit(1);
});
