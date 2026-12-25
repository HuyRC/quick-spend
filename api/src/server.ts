import 'dotenv/config';
import Fastify from 'fastify';
import { prismaPlugin } from './plugins/prisma.js';
import { authRoutes } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
import { authPlugin } from './plugins/auth.js';
const app = Fastify({ logger: true });

await app.register(prismaPlugin);
await app.register(authPlugin);
app.register(healthRoutes);
app.register(authRoutes);

const port = Number(process.env.PORT ?? 3000);
const host = '0.0.0.0';

try {
    await app.listen({ port, host });
} catch (err) {
    app.log.error(err);
    process.exit(1);
}