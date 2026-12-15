import { env } from './config/env';
import { prisma } from './config/prisma';
import { verifyPrivateStorageBucket } from './config/supabase';
import app from './app';

async function start(): Promise<void> {
  await verifyPrivateStorageBucket();

  const server = app.listen(env.PORT, () => {
    console.log(`SAGMS backend listening on http://localhost:${env.PORT}`);
    console.log(`Swagger UI available at http://localhost:${env.PORT}/api/docs`);
  });

  async function shutdown(signal: string): Promise<void> {
    console.log(`${signal} received, shutting down gracefully...`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void start().catch((error) => {
  console.error(
    error instanceof Error ? error.message : 'Supabase Storage verification failed.',
  );
  void prisma.$disconnect();
  process.exit(1);
});
