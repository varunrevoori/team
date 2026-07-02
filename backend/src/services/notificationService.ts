import { PrismaClient } from '@prisma/client';
import { sendEmail } from './emailService';

const prisma = new PrismaClient();

interface NotifyPayload {
  userId: string;
  type: string;
  title: string;
  message: string;
  entityId?: string;
  entityType?: string;
}

export async function notify(payload: NotifyPayload): Promise<void> {
  const dedupeKey = `${payload.type}:${payload.entityId ?? 'global'}:${payload.userId}`;

  const existing = await prisma.notification.findUnique({ where: { dedupeKey } });

  if (!existing) {
    await prisma.notification.create({
      data: {
        userId: payload.userId,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        entityId: payload.entityId,
        entityType: payload.entityType,
        dedupeKey,
      },
    });

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (user && !user.emailOptOut) {
      await sendEmail(
        user.email,
        payload.title,
        `<p>${payload.message}</p><p style="color:#888;font-size:12px">TeamFlow notification</p>`
      );
    }
  }
}

export async function notifyMany(userIds: string[], base: Omit<NotifyPayload, 'userId'>): Promise<void> {
  await Promise.all(userIds.map((uid) => notify({ ...base, userId: uid })));
}
