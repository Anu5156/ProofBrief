import type { Metadata } from "next";
import { TeamScreen } from "@/components/TeamScreen";

export const metadata: Metadata = { title: "Team | ProofBrief", robots: { index: false, follow: false } };

export default function Page() {
  return <TeamScreen />;
}
