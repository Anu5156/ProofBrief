import type { Metadata } from "next";
import { ClientReview } from "@/components/ClientReview";

export const metadata: Metadata = { title: "Review your project", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ClientReview id={(await params).id} />;
}
