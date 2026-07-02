import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function logActivity(
  entityId: string,
  entityType: string,
  action: string,
  actorId: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  await prisma.activityLog.create({
    data: {
      entityId,
      entityType,
      action,
      actorId,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });
}
