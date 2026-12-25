// File dự kiến: api/src/plugins/auth.ts (code mẫu)
import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

declare module '@fastify/jwt' {
    interface FastifyJWT {
        payload: {
            sub: string;
            email: string;
        };
        user: {
            sub: string;
            email: string;
        };
    }
}

declare module 'fastify' {
    interface FastifyInstance {
        authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    }
}

async function authPluginFn(app: FastifyInstance) {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
        throw new Error('Missing JWT_SECRET environment variable');
    }

    await app.register(jwt, {
        secret: jwtSecret,
        sign: { expiresIn: '7d' },
    });

    app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
        try {
            await request.jwtVerify();
        } catch {
            return reply.code(401).send({ error: 'Unauthorized' });
        }
    });
}

export const authPlugin = fp(authPluginFn, {
    name: 'auth',
});