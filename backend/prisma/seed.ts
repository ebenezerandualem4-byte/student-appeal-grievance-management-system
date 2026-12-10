import 'dotenv/config';
import { PrismaClient, RoleName } from '@prisma/client';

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
  await prisma.$transaction(async (tx) => {
    for (const role of ROLES) {
      await tx.role.upsert({
        where: { name: role.name },
        update: { description: role.description },
        create: {
          name: role.name,
          description: role.description,
        },
      });
    }

    for (const category of GRIEVANCE_CATEGORIES) {
      await tx.grievanceCategory.upsert({
        where: { name: category.name },
        update: { description: category.description },
        create: {
          name: category.name,
          description: category.description,
        },
      });
    }
  });

  console.log(
    `Seeded ${ROLES.length} roles and ${GRIEVANCE_CATEGORIES.length} grievance categories.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Error seeding reference data:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
