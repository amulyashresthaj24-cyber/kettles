import { notFound } from "next/navigation";
import { WardrobePreview } from "@/components/character/Wardrobe";

export default function PreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <WardrobePreview/>;
}
