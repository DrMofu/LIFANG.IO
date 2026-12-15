import { articleMetadata, articleParams, TutorialArticlePage, type ArticlePageProps } from "@/components/tutorials/tutorial-article-page";

export const generateStaticParams = () => articleParams("en");
export const generateMetadata = (props: ArticlePageProps) => articleMetadata(props, "en");

export default function ArticlePage({ params }: ArticlePageProps) {
  return <TutorialArticlePage params={params} locale="en" />;
}
