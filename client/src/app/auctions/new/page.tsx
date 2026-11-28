import { Suspense } from "react";
import { NewAuctionForm } from "@/components/new-auction-form";

export default function NewAuctionPage() {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}>
      <NewAuctionForm />
    </Suspense>
  );
}
