import { Suspense } from "react";
import { AuctionFeed } from "@/components/auction-feed";

export default function Home() {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}>
      <AuctionFeed />
    </Suspense>
  );
}
