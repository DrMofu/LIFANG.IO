import { TutorialList } from "@/components/tutorials/tutorial-list";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/articles", "zh");

export default function ArticlesPage() {
  return <TutorialList locale="zh" />;
}
