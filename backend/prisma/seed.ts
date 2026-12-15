/// <reference types="node" />
import 'dotenv/config';
import { AccountStatus, PrismaClient, RoleName } from '@prisma/client';
import { hashPassword } from '../src/utils/password';

const prisma = new PrismaClient();

const ROLES: ReadonlyArray<{ name: RoleName; description: string }> = [
  {
    name: RoleName.STUDENT,
    description:
      'Student who submits appeals or grievances, uploads supporting evidence, and tracks case progress.',
  },
  {
    name: RoleName.INITIAL_APPEAL_COMMITTEE,
    description:
      'Initial Appeal Committee responsible for preliminary investigation, report preparation, and forwarding cases to the Department.',
  },
  {
    name: RoleName.DEPARTMENT,
    description:
      'Department-level authority responsible for the first formal review, decision-making, case closure, or escalation to the College.',
  },
  {
    name: RoleName.COLLEGE,
    description:
      'College-level authority responsible for reviewing cases escalated from a Department and resolving or escalating to the Academic Vice President.',
  },
  {
    name: RoleName.ACADEMIC_VICE_PRESIDENT,
    description:
      'Academic Vice President responsible for reviewing cases escalated from the College and resolving or escalating to the President.',
  },
  {
    name: RoleName.PRESIDENT,
    description:
      'University President responsible for final internal review, resolution, or referral of unresolved cases to an external Court.',
  },
  {
    name: RoleName.SYSTEM_ADMIN,
    description:
      'System administrator responsible for managing user accounts, roles, departments, and generating system reports.',
  },
];

const DEPARTMENTS: ReadonlyArray<{ name: string; description: string }> = [
  {
    name: 'Software Engineering',
    description: 'Department of Software Engineering, College of Computing.',
  },
  {
    name: 'Computer Science',
    description: 'Department of Computer Science, College of Computing.',
  },
  {
    name: 'Information Technology',
    description: 'Department of Information Technology, College of Computing.',
  },
  {
    name: 'Information Systems',
    description: 'Department of Information Systems, College of Computing.',
  },
  {
    name: 'Data Science',
    description: 'Department of Data Science, College of Computing.',
  },
];

const GRIEVANCE_CATEGORIES: ReadonlyArray<{ name: string; description: string }> = [
  {
    name: 'Academic-related',
    description: 'Unfair grading, examination issues, and teaching problems.',
  },
  {
    name: 'Harassment',
    description:
      'Sexual harassment, verbal harassment, bullying, intimidation, and unwanted conduct.',
  },
  {
    name: 'Discrimination',
    description:
      'Unfair treatment based on race, sex, religion, disability, or other protected characteristics.',
  },
  {
    name: 'Staff/personnel misconduct',
    description: 'Unprofessional behavior or misuse of authority by university personnel.',
  },
  {
    name: 'Student rights and privileges',
    description: 'Violation of student rights or unequal access to opportunities.',
  },
  {
    name: 'Administrative services',
    description: 'Problems with registration, documentation, or other university services.',
  },
  {
    name: 'Facilities and learning environment',
    description: 'Problems involving classrooms, laboratories, libraries, or campus facilities.',
  },
  {
    name: 'Safety and security',
    description: 'Threats to student safety or unsafe campus conditions.',
  },
  {
    name: 'Financial-related',
    description: 'Concerns about university fees, payments, or financial services.',
  },
  {
    name: 'Other',
    description: 'Any grievance that does not fit the listed categories.',
  },
];

async function main(): Promise<void> {
  // 1. Seed Roles
  const roleMap = new Map<RoleName, string>();
  for (const role of ROLES) {
    const record = await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: { name: role.name, description: role.description },
    });
    roleMap.set(record.name, record.id);
  }

  // 2. Seed Departments
  const departmentMap = new Map<string, string>();
  for (const dept of DEPARTMENTS) {
    const record = await prisma.department.upsert({
      where: { name: dept.name },
      update: { description: dept.description },
      create: { name: dept.name, description: dept.description },
    });
    departmentMap.set(record.name, record.id);
  }

  // 3. Seed Grievance Categories
  for (const category of GRIEVANCE_CATEGORIES) {
    await prisma.grievanceCategory.upsert({
      where: { name: category.name },
      update: { description: category.description },
      create: { name: category.name, description: category.description },
    });
  }

  // 4. Seed Default Accounts for All 7 Roles (Dev/Staging Testing)
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'SeedPass@123';
  const passwordHash = await hashPassword(defaultPassword);

  const seedUsers: ReadonlyArray<{
    email: string;
    fullName: string;
    role: RoleName;
    studentIdNumber?: string;
    departmentName?: string;
  }> = [
    {
      email: 'admin@dbu.edu.et',
      fullName: 'System Administrator',
      role: RoleName.SYSTEM_ADMIN,
    },
    {
      email: 'iac@dbu.edu.et',
      fullName: 'Initial Appeal Committee',
      role: RoleName.INITIAL_APPEAL_COMMITTEE,
    },
    {
      email: 'dept.se@dbu.edu.et',
      fullName: 'Software Engineering Dept Head',
      role: RoleName.DEPARTMENT,
      departmentName: 'Software Engineering',
    },
    {
      email: 'dept.cs@dbu.edu.et',
      fullName: 'Computer Science Dept Head',
      role: RoleName.DEPARTMENT,
      departmentName: 'Computer Science',
    },
    {
      email: 'college@dbu.edu.et',
      fullName: 'College of Computing Dean',
      role: RoleName.COLLEGE,
    },
    {
      email: 'avp@dbu.edu.et',
      fullName: 'Academic Vice President',
      role: RoleName.ACADEMIC_VICE_PRESIDENT,
    },
    {
      email: 'president@dbu.edu.et',
      fullName: 'University President',
      role: RoleName.PRESIDENT,
    },
    {
      email: 'altaseb.chernet@dbu.edu.et',
      fullName: 'Altaseb Chernet',
      role: RoleName.STUDENT,
      studentIdNumber: '1601522',
      departmentName: 'Software Engineering',
    },
  ];

  for (const u of seedUsers) {
    const roleId = roleMap.get(u.role);
    if (!roleId) {
      throw new Error(`Missing seeded role: ${u.role}`);
    }

    const departmentId = u.departmentName ? (departmentMap.get(u.departmentName) ?? null) : null;

    await prisma.user.upsert({
      where: { email: u.email },
      update: {
        fullName: u.fullName,
        roleId,
        departmentId,
        accountStatus: AccountStatus.ACTIVE,
      },
      create: {
        email: u.email,
        fullName: u.fullName,
        studentIdNumber: u.studentIdNumber ?? null,
        passwordHash,
        roleId,
        departmentId,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
  }

  console.log(
    `Seeded ${ROLES.length} roles, ${DEPARTMENTS.length} departments, ${GRIEVANCE_CATEGORIES.length} categories, and ${seedUsers.length} default users.`,
  );
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
