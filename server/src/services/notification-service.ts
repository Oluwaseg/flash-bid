import { prisma } from "../lib/prisma.js";
import { notification as serializeNotification } from "../lib/serializers.js";
import type { NotificationDTO } from "../types.js";

export async function listNotifications(
  userId: string,
  unreadOnly: boolean,
  limit: number,
): Promise<{ items: NotificationDTO[]; unreadCount: number }> {
  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { readAt: null } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);

  return { items: rows.map(serializeNotification), unreadCount };
}

export async function markNotificationsRead(
  userId: string,
  ids?: string[],
): Promise<void> {
  await prisma.notification.updateMany({
    where: {
      userId,
      readAt: null,
      ...(ids && ids.length > 0 ? { id: { in: ids } } : {}),
    },
    data: { readAt: new Date() },
  });
}
