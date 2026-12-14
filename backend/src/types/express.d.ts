import { RoleName } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  role: RoleName;
  departmentId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
