import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <Suspense
      fallback={<div className="skeleton mx-auto h-96 max-w-md rounded-2xl" />}
    >
      <AuthForm mode="register" />
    </Suspense>
  );
}
