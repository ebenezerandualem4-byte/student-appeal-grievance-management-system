import { IacCaseReview } from '@/components/iac/IacCaseReview';

export default async function IacCasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <IacCaseReview caseId={id} />;
}
