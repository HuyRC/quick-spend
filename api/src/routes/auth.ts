import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';

const registerSchema = z.object({
    email: z.email().trim().toLowerCase(),
    password: z.string().min(8, 'Mật khẩu phải có ít nhất 8 ký tự'),
});

const loginSchema = z.object({
    email: z.email().trim().toLowerCase(),
    password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

const googleSchema = z.object({
    idToken: z.string().min(1, 'Thiếu idToken'),
});

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClient = new OAuth2Client(googleClientId);

export async function authRoutes(app: FastifyInstance) {
    app.post('/auth/register', async (request, reply) => {
        const parsed = registerSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({
                error: 'Invalid input',
                details: parsed.error.flatten().fieldErrors,
            });
        }

        const { email, password } = parsed.data;

        const existingUser = await app.prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return reply.code(409).send({ error: 'Email đã được sử dụng' });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const user = await app.prisma.user.create({
            data: { email, passwordHash },
            select: { id: true, email: true, createdAt: true },
        });

        const token = await reply.jwtSign({ sub: user.id, email: user.email });

        return reply.code(201).send({ token, user });
    });

    app.post('/auth/login', async (request, reply) => {
        const parsed = loginSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({
                error: 'Invalid input',
                details: parsed.error.flatten().fieldErrors,
            });
        }

        const { email, password } = parsed.data;

        const user = await app.prisma.user.findUnique({ where: { email } });
        if (!user || !user.passwordHash) {
            return reply.code(401).send({ error: 'Email hoặc mật khẩu không đúng' });
        }

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) {
            return reply.code(401).send({ error: 'Email hoặc mật khẩu không đúng' });
        }

        const token = await reply.jwtSign({ sub: user.id, email: user.email });

        return reply.send({
            token,
            user: { id: user.id, email: user.email, createdAt: user.createdAt },
        });
    });

    app.post('/auth/google', async (request, reply) => {
        if (!googleClientId) {
            return reply.code(500).send({ error: 'GOOGLE_CLIENT_ID chưa được cấu hình' });
        }

        const parsed = googleSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({
                error: 'Invalid input',
                details: parsed.error.flatten().fieldErrors,
            });
        }

        let payload;
        try {
            const ticket = await googleClient.verifyIdToken({
                idToken: parsed.data.idToken,
                audience: googleClientId,
            });
            payload = ticket.getPayload();
        } catch {
            return reply.code(401).send({ error: 'Google ID token không hợp lệ' });
        }

        if (!payload?.sub || !payload.email || !payload.email_verified) {
            return reply.code(401).send({ error: 'Tài khoản Google chưa xác minh email' });
        }

        const googleId = payload.sub;
        const email = payload.email.trim().toLowerCase();

        let user = await app.prisma.user.findUnique({ where: { googleId } });

        if (!user) {
            const userByEmail = await app.prisma.user.findUnique({ where: { email } });
            if (userByEmail) {
                user = await app.prisma.user.update({
                    where: { id: userByEmail.id },
                    data: { googleId },
                });
            } else {
                user = await app.prisma.user.create({
                    data: { email, googleId },
                });
            }
        }

        const token = await reply.jwtSign({ sub: user.id, email: user.email });

        return reply.send({
            token,
            user: { id: user.id, email: user.email, createdAt: user.createdAt },
        });
    });

    app.get('/auth/me', { preHandler: [app.authenticate] }, async (request) => {
        const user = await app.prisma.user.findUnique({
            where: { id: request.user.sub },
            select: { id: true, email: true, googleId: true, createdAt: true },
        });
        return { user };
    });
}