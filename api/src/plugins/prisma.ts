import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

declare module 'fastify' {
    interface FastifyInstance {
        prisma: PrismaClient;
    }
}

async function prismaPluginFn(app: FastifyInstance) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error('Missing DATABASE_URL environment variable');
    }

    const adapter = new PrismaPg({ connectionString });
    const prisma = new PrismaClient({ adapter });

    app.decorate('prisma', prisma);

    app.addHook('onClose', async (server) => {
        await server.prisma.$disconnect();
    });
}

export const prismaPlugin = fp(prismaPluginFn, {
    name: 'prisma',
});