import type { ReactNode } from "react";
import { PllNavigationProvider } from "@/components/tutorials/tutorial-pll-navigation";
import { pllGuideSlug } from "@/lib/tutorials/pll-recognition";

export default async function ArticleLayout({ children, params }: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  if ((await params).id !== pllGuideSlug) return children;
  return <PllNavigationProvider>{children}</PllNavigationProvider>;
}
