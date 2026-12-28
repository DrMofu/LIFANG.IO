import { index, pllCaseSlug, pllGuideSlug } from "@/lib/tutorials/pll-recognition";

export { default, generateMetadata } from "../page";

export const dynamicParams = false;

export function generateStaticParams() {
  return index.map(({ id }) => ({ id: pllGuideSlug, caseSlug: pllCaseSlug(id) }));
}
