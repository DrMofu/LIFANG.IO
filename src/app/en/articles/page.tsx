import { TutorialList } from "@/components/tutorials/tutorial-list";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/articles", "en");

export default function ArticlesPage() {
  return <TutorialList locale="en" />;
}
