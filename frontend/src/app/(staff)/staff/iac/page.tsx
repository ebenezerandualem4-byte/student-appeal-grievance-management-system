import type { Metadata } from "next";
import { IacQueue } from "@/components/iac/IacQueue";

export const metadata: Metadata = { title: "IAC queue | DBU Appeals" };

export default function IacQueuePage() {
  return <IacQueue />;
}
