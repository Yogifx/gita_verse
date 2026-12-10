import type { Metadata } from "next";
import { AutoPipelineStudio } from "@/features/studio/components/AutoPipelineStudio";

export const metadata: Metadata = {
  title: "Auto Pipeline",
};

export default function AutoPipelinePage() {
  return <AutoPipelineStudio />;
}
