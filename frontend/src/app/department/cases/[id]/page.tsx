import { DepartmentCaseReview } from '@/components/department/DepartmentCaseReview';

export default function DepartmentCasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <DepartmentCaseReview params={params} />;
}
