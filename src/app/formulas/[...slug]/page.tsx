import { notFound } from "next/navigation";
import { FormulasApp } from "@/components/formulas/formulas-app";
import { formulaRoutes } from "@/lib/formulas/formula-routes";

export function generateStaticParams() {
  return Array.from(formulaRoutes.keys(), (path) => ({ slug: path.split("/").slice(2) }));
}

export default async function FormulaPage({ params }: PageProps<"/formulas/[...slug]">) {
  const { slug } = await params;
  if (!formulaRoutes.has(`/formulas/${slug.join("/")}`)) notFound();
  return <FormulasApp />;
}
