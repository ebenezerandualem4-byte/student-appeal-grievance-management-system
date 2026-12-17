import { AuthorityCaseReview } from '@/components/authority/AuthorityCaseReview';

export default function AuthorityCasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <AuthorityCaseReview params={params} />;
}
