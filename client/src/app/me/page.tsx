import type { Metadata } from "next";
import { Suspense } from "react";
import { MeView } from "@/components/me-view";

export const metadata: Metadata = { title: "My bids" };

export default function MePage() {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}>
      <MeView />
    </Suspense>
  );
}
