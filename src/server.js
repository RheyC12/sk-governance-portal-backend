import { config } from './config.js';
import { prisma } from './db.js';
import { createApp } from './app.js';

const server = createApp(prisma).listen(config.PORT, config.HOST, () => console.log(`Portfolio API listening on http://${config.HOST}:${config.PORT}`));

async function shutdown() {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
