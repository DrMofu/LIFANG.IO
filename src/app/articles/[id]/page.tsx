import { articleMetadata, articleParams, TutorialArticlePage, type ArticlePageProps } from "@/components/tutorials/tutorial-article-page";

export const generateStaticParams = () => articleParams("zh");
export const generateMetadata = (props: ArticlePageProps) => articleMetadata(props, "zh");

export default function ArticlePage({ params }: ArticlePageProps) {
  return <TutorialArticlePage params={params} locale="zh" />;
}
