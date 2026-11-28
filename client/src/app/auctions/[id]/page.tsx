import { Suspense } from "react";
import { AuctionDetailView } from "@/components/auction-detail";

export default function AuctionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}>
      {params.then(({ id }) => (
        <AuctionDetailView id={id} />
      ))}
    </Suspense>
  );
}
