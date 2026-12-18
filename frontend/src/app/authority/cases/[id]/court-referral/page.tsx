import { CourtReferralPageView } from '@/components/court/CourtReferralPageView';

export default function AuthorityCaseCourtReferralPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <CourtReferralPageView params={params} />;
}
