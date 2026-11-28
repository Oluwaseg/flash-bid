import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationsView } from "@/components/notifications-view";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}>
      <NotificationsView />
    </Suspense>
  );
}
