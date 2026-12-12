import { RoleName } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  role: RoleName;
  departmentId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
