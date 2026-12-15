import { notificationModel } from '../models/notification.model';

export const notificationService = {
  async createCaseSubmittedNotification(params: {
    studentId: string;
    caseId: string;
    caseNumber: string;
  }): Promise<void> {
    try {
      await notificationModel.create({
        userId: params.studentId,
        caseId: params.caseId,
        title: 'Case Submitted',
        message: `Your appeal/grievance (${params.caseNumber}) has been submitted and assigned to the Initial Appeal Committee.`,
      });
    } catch (error) {
      console.error(
        'Failed to create case submission notification:',
        error instanceof Error ? error.message : 'Unknown error',
      );
    }
  },
};
