import { notFound } from "next/navigation";
import { CfopTrainerApp } from "@/components/trainer/cfop-trainer-app";
import { TRAINER_SPECIALTIES, trainerRoutes } from "@/lib/training/trainer-routes";

export function generateStaticParams() {
  return TRAINER_SPECIALTIES.map(({ key }) => ({ phase: key }));
}

export default async function TrainerPage({ params }: PageProps<"/trainer/[phase]">) {
  const { phase } = await params;
  if (!trainerRoutes.has(`/trainer/${phase}`)) notFound();
  return <CfopTrainerApp />;
}
