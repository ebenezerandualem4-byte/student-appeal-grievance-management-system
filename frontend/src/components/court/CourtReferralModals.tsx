'use client';

import { Alert, Button, Modal } from '@/components/ui';

export interface ConfirmCourtReferralModalProps {
  isOpen: boolean;
  caseNumber: string;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmCourtReferralModal({
  isOpen,
  caseNumber,
  isSubmitting,
  onClose,
  onConfirm,
}: ConfirmCourtReferralModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isSubmitting && onClose()}
      title={`Refer ${caseNumber} to External Court?`}
      description="This action moves the case out of internal university decision-making and notifies the student."
      footer={
        <>
          <Button variant="outline" disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button
            isLoading={isSubmitting}
            loadingText="Referring..."
            onClick={onConfirm}
          >
            Confirm Court Referral
          </Button>
        </>
      }
    >
      <Alert variant="warning" title="External workflow boundary">
        The system records this referral and waits for an external Court
        outcome to be entered manually. You will not be able to close this case
        until a Court outcome is recorded.
      </Alert>
    </Modal>
  );
}

export interface ConfirmCloseCourtCaseModalProps {
  isOpen: boolean;
  caseNumber: string;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmCloseCourtCaseModal({
  isOpen,
  caseNumber,
  isSubmitting,
  onClose,
  onConfirm,
}: ConfirmCloseCourtCaseModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isSubmitting && onClose()}
      title={`Close ${caseNumber}?`}
      description="Closing marks the case as Resolved & Closed and preserves the Court referral and outcome in read-only history."
      footer={
        <>
          <Button variant="outline" disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button
            isLoading={isSubmitting}
            loadingText="Closing..."
            onClick={onConfirm}
          >
            Confirm Close Case
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        This case has an external Court outcome recorded and will now be
        finalized as closed.
      </p>
    </Modal>
  );
}
