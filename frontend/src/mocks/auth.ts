import { DEPARTMENTS } from "@/constants/caseOptions";
import { ApiError } from "@/lib/apiClient";
import type {
  DepartmentOption,
  LoginInput,
  RegisterInput,
  Role,
  SessionUser,
} from "@/types/auth.types";

// MOCK AUTH ONLY (NEXT_PUBLIC_API_MOCK=true). Plain-text passwords live here on purpose:
// this file is demo data and is deleted when the real backend is connected.

interface MockAccount extends SessionUser {
  password: string;
  suspended?: boolean;
}

export const DEMO_PASSWORD = "Password123";

const DEMO_ROLE_ACCOUNTS: { email: string; fullName: string; role: Role }[] = [
  { email: "student@dbu.edu.et", fullName: "Abebe Kebede", role: "STUDENT" },
  { email: "committee@dbu.edu.et", fullName: "Marta Alemu (Committee)", role: "INITIAL_APPEAL_COMMITTEE" },
  { email: "department@dbu.edu.et", fullName: "Dawit Tesfaye (Department)", role: "DEPARTMENT" },
  { email: "college@dbu.edu.et", fullName: "Selam Girma (College)", role: "COLLEGE" },
  { email: "avp@dbu.edu.et", fullName: "Henok Bekele (Academic VP)", role: "ACADEMIC_VICE_PRESIDENT" },
  { email: "president@dbu.edu.et", fullName: "Dr. Tigist Worku (President)", role: "PRESIDENT" },
  { email: "admin@dbu.edu.et", fullName: "System Administrator", role: "SYSTEM_ADMIN" },
];

const SEED: MockAccount[] = [
  ...DEMO_ROLE_ACCOUNTS.map((a, i) => ({
    id: `u-${i + 1}`,
    ...a,
    password: DEMO_PASSWORD,
    departmentId: a.role === "STUDENT" || a.role === "DEPARTMENT" ? "software-engineering" : null,
    studentIdNumber: a.role === "STUDENT" ? "DBU1601234" : null,
  })),
  {
    id: "u-99",
    fullName: "Suspended Student",
    email: "suspended@dbu.edu.et",
    password: DEMO_PASSWORD,
    role: "STUDENT",
    departmentId: "computer-science",
    studentIdNumber: "DBU1609999",
    suspended: true,
  },
];

/** Shown on the login page in mock mode so every role can be tried quickly. */
export const DEMO_ACCOUNTS = [
  ...DEMO_ROLE_ACCOUNTS.map(({ email, role }) => ({ email, role })),
  { email: "suspended@dbu.edu.et", role: "STUDENT" as Role, note: "suspended account" },
];

const USERS_KEY = "mock-registered-users";
const SESSION_KEY = "mock-session-user-id";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
function session(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function registeredUsers(): MockAccount[] {
  try {
    return JSON.parse(storage()?.getItem(USERS_KEY) ?? "[]") as MockAccount[];
  } catch {
    return [];
  }
}
const allUsers = () => [...SEED, ...registeredUsers()];

function publicUser(account: MockAccount): SessionUser {
  return {
    id: account.id,
    fullName: account.fullName,
    email: account.email,
    role: account.role,
    departmentId: account.departmentId ?? null,
    studentIdNumber: account.studentIdNumber ?? null,
  };
}

export async function mockLogin({ email, password }: LoginInput): Promise<SessionUser> {
  await wait(600);
  const account = allUsers().find((u) => u.email === email.trim().toLowerCase());
  // Same message for "no such email" and "wrong password" so accounts cannot be probed.
  if (!account || account.password !== password) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }
  if (account.suspended) {
    throw new ApiError(403, "ACCOUNT_SUSPENDED", "This account is suspended.");
  }
  session()?.setItem(SESSION_KEY, account.id);
  return publicUser(account);
}

export async function mockRegister(input: RegisterInput): Promise<void> {
  await wait(700);
  const users = allUsers();
  const email = input.email.trim().toLowerCase();
  if (users.some((u) => u.email === email)) {
    throw new ApiError(409, "EMAIL_ALREADY_EXISTS", "An account with this email already exists.", [
      { field: "email", message: "An account with this email already exists." },
    ]);
  }
  if (users.some((u) => u.studentIdNumber?.toLowerCase() === input.studentIdNumber.trim().toLowerCase())) {
    throw new ApiError(409, "STUDENT_ID_ALREADY_EXISTS", "This student ID is already registered.", [
      { field: "studentIdNumber", message: "This student ID is already registered." },
    ]);
  }
  const account: MockAccount = {
    id: `u-${Date.now()}`,
    fullName: input.fullName.trim(),
    email,
    password: input.password,
    role: "STUDENT", // the server decides the role; the form cannot ask for another one
    departmentId: input.departmentId,
    studentIdNumber: input.studentIdNumber.trim(),
  };
  storage()?.setItem(USERS_KEY, JSON.stringify([...registeredUsers(), account]));
}

export async function mockLogout(): Promise<void> {
  await wait(300);
  session()?.removeItem(SESSION_KEY);
}

export async function mockMe(): Promise<SessionUser> {
  await wait(250);
  const id = session()?.getItem(SESSION_KEY);
  const account = id ? allUsers().find((u) => u.id === id) : undefined;
  if (!account) throw new ApiError(401, "UNAUTHENTICATED", "You are not logged in.");
  return publicUser(account);
}

export async function mockDepartments(): Promise<DepartmentOption[]> {
  await wait(300);
  return DEPARTMENTS.map((d) => ({ id: d.id, name: d.name }));
}