import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { AccountStatus, DocumentType, RoleName } from '@prisma/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { caseService as CaseServiceType } from '../../src/services/case.service';
import type { documentService as DocumentServiceType } from '../../src/services/document.service';
import type { storageService as StorageServiceType } from '../../src/services/storage.service';

function assertSafeTestDatabaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl || !rawUrl.trim()) {
    throw new Error(
      'TEST_DATABASE_URL is required to run live storage integration tests (must target localhost/127.0.0.1 and database sagms_test).',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('TEST_DATABASE_URL is not a valid URL.');
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error('TEST_DATABASE_URL must use postgresql:// or postgres:// protocol.');
  }

  if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    throw new Error(
      `Refusing to run test metadata against non-local host "${parsed.hostname}". Only localhost or 127.0.0.1 is allowed.`,
    );
  }

  const dbName = parsed.pathname.replace(/^\//, '');
  if (dbName !== 'sagms_test') {
    throw new Error(
      `Refusing to run test metadata against database "${dbName}". Only "sagms_test" is allowed.`,
    );
  }

  return rawUrl;
}

describe.sequential('Live Supabase Storage Integration (Issue 08 - Phase 4.6.3)', () => {
  const runId = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const deptId = `test-dept-storage-${runId}`;
  const deptName = `Test Storage Dept ${runId}`;
  const studentId = `test-student-storage-${runId}`;
  const studentIdNumber = `TEST-STG-${runId}`;
  const studentEmail = `test.storage.${runId}@example.invalid`;
  const pdfBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');

  let prisma: PrismaClient;
  let supabaseAdmin: SupabaseClient;
  let storageBucket: string;
  let caseService: typeof CaseServiceType;
  let documentService: typeof DocumentServiceType;
  let storageService: typeof StorageServiceType;

  let testCaseId: string | undefined;
  let uploadedDocId: string | undefined;
  let uploadedStoragePath: string | undefined;

  beforeAll(async () => {
    const safeTestUrl = assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);

    // Force local sagms_test for PostgreSQL metadata BEFORE importing env.ts / prisma.ts
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = safeTestUrl;
    process.env.DIRECT_URL = safeTestUrl;
    process.env.PORT = process.env.PORT || '5000';
    process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';
    process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-16chars';
    process.env.JWT_REFRESH_SECRET =
      process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-16chars';

    const envMod = await import('../../src/config/env');
    if (
      envMod.env.SUPABASE_URL.includes('<project-ref>') ||
      envMod.env.SUPABASE_URL === 'https://example.supabase.co'
    ) {
      throw new Error('A real SUPABASE_URL is required for live Supabase Storage tests.');
    }
    if (envMod.env.SUPABASE_SERVICE_ROLE_KEY.includes('<your-service-role-key>')) {
      throw new Error(
        'A real SUPABASE_SERVICE_ROLE_KEY is required for live Supabase Storage tests.',
      );
    }

    const prismaMod = await import('../../src/config/prisma');
    prisma = prismaMod.prisma;

    const supabaseMod = await import('../../src/config/supabase');
    supabaseAdmin = supabaseMod.supabaseAdmin;
    storageBucket = supabaseMod.STORAGE_BUCKET;

    const caseServiceMod = await import('../../src/services/case.service');
    caseService = caseServiceMod.caseService;

    const documentServiceMod = await import('../../src/services/document.service');
    documentService = documentServiceMod.documentService;

    const storageServiceMod = await import('../../src/services/storage.service');
    storageService = storageServiceMod.storageService;

    const studentRole = await prisma.role.findUnique({
      where: { name: RoleName.STUDENT },
      select: { id: true },
    });
    if (!studentRole) {
      throw new Error('Precondition failed: STUDENT role is not seeded in sagms_test.');
    }

    const activeCategory = await prisma.grievanceCategory.findFirst({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true },
    });
    if (!activeCategory) {
      throw new Error('Precondition failed: No active GrievanceCategory is seeded in sagms_test.');
    }

    await prisma.department.create({
      data: {
        id: deptId,
        name: deptName,
        description: 'Temporary department for live Supabase Storage test',
        isActive: true,
      },
    });

    await prisma.user.create({
      data: {
        id: studentId,
        studentIdNumber,
        fullName: 'Test Storage Student',
        email: studentEmail,
        passwordHash: 'test-only-not-for-login',
        accountStatus: AccountStatus.ACTIVE,
        roleId: studentRole.id,
        departmentId: deptId,
      },
    });

    const createdCase = await caseService.submitCase(
      studentId,
      {
        departmentId: deptId,
        categoryId: activeCategory.id,
        description: `Live Supabase Storage integration test case (${runId}) verifying private bucket upload and signed download.`,
      },
      `stg-idem-${runId}`,
    );
    testCaseId = createdCase.case.id;
  });

  afterAll(async () => {
    const cleanupErrors: Error[] = [];
    const storagePathsToRemove = new Set<string>();

    if (uploadedStoragePath) {
      storagePathsToRemove.add(uploadedStoragePath);
    }

    if (testCaseId && prisma) {
      try {
        const docs = await prisma.document.findMany({
          where: { caseId: testCaseId },
          select: { storagePath: true },
        });
        for (const doc of docs) {
          storagePathsToRemove.add(doc.storagePath);
        }
      } catch (err) {
        cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
      }
    }

    if (storageService) {
      for (const storagePath of storagePathsToRemove) {
        try {
          await storageService.removeFile(storagePath);
        } catch (err) {
          cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
        }
      }
    }

    if (prisma) {
      if (testCaseId) {
        try {
          await prisma.document.deleteMany({ where: { caseId: testCaseId } });
        } catch (err) {
          cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
        }
      }

      try {
        await prisma.caseHistory.deleteMany({ where: { userId: studentId } });
      } catch (err) {
        cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
      }

      try {
        await prisma.notification.deleteMany({ where: { userId: studentId } });
      } catch (err) {
        cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
      }

      if (testCaseId) {
        try {
          await prisma.case.deleteMany({ where: { id: testCaseId } });
        } catch (err) {
          cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
        }
      }

      try {
        await prisma.user.deleteMany({ where: { id: studentId } });
      } catch (err) {
        cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
      }

      try {
        await prisma.department.deleteMany({ where: { id: deptId } });
      } catch (err) {
        cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
      }

      try {
        await prisma.$disconnect();
      } catch (err) {
        cleanupErrors.push(err instanceof Error ? err : new Error(String(err)));
      }
    }

    if (cleanupErrors.length > 0) {
      throw new Error(
        `Live storage test cleanup failed: ${cleanupErrors.map((e) => e.message).join('; ')}`,
      );
    }
  });

  it('Test A — uploads valid PDF to Supabase Storage and records Document metadata in sagms_test', async () => {
    if (!testCaseId) {
      throw new Error('Precondition failed: testCaseId was not initialized.');
    }

    const uploaded = await documentService.uploadStudentEvidence({
      caseId: testCaseId,
      studentId,
      file: {
        originalname: 'live-storage-test.pdf',
        mimetype: 'application/pdf',
        size: pdfBuffer.length,
        buffer: pdfBuffer,
      },
    });

    uploadedDocId = uploaded.id;
    expect(uploaded.caseId).toBe(testCaseId);
    expect(uploaded.documentType).toBe(DocumentType.EVIDENCE);
    expect(uploaded.fileName).toBe('live-storage-test.pdf');
    expect(uploaded.mimeType).toBe('application/pdf');
    expect(uploaded.fileSizeBytes).toBe(pdfBuffer.length);

    const dbDoc = await prisma.document.findUnique({
      where: { id: uploaded.id },
    });
    expect(dbDoc).not.toBeNull();
    expect(dbDoc?.caseId).toBe(testCaseId);
    expect(dbDoc?.uploadedById).toBe(studentId);
    expect(dbDoc?.documentType).toBe(DocumentType.EVIDENCE);
    expect(dbDoc?.storagePath).toMatch(new RegExp(`^cases/${testCaseId}/`));

    uploadedStoragePath = dbDoc!.storagePath;

    const folder = path.posix.dirname(uploadedStoragePath);
    const fileLeaf = path.posix.basename(uploadedStoragePath);
    const { data: listedObjects, error: listError } = await supabaseAdmin.storage
      .from(storageBucket)
      .list(folder);

    expect(listError).toBeNull();
    expect(listedObjects?.some((obj) => obj.name === fileLeaf)).toBe(true);
  });

  it('Test B — generates a 60s signed URL and downloads bytes matching original PDF buffer', async () => {
    if (!uploadedDocId) {
      throw new Error('Precondition failed: uploadedDocId was not initialized.');
    }

    const { signedUrl, expiresInSeconds } = await documentService.getSignedDownloadUrl({
      docId: uploadedDocId,
      user: {
        id: studentId,
        role: RoleName.STUDENT,
        departmentId: deptId,
      },
    });

    expect(expiresInSeconds).toBe(60);
    expect(typeof signedUrl).toBe('string');
    expect(signedUrl.length).toBeGreaterThan(0);

    const response = await fetch(signedUrl);
    expect(response.ok).toBe(true);

    const downloadedBytes = Buffer.from(await response.arrayBuffer());
    expect(downloadedBytes.equals(pdfBuffer)).toBe(true);
  });

  it('Test C — denies unauthenticated public URL access to the private bucket object', async () => {
    if (!uploadedStoragePath) {
      throw new Error('Precondition failed: uploadedStoragePath was not initialized.');
    }

    const { data } = supabaseAdmin.storage.from(storageBucket).getPublicUrl(uploadedStoragePath);
    expect(typeof data.publicUrl).toBe('string');
    expect(data.publicUrl.length).toBeGreaterThan(0);

    const publicResponse = await fetch(data.publicUrl);
    expect([400, 401, 403, 404]).toContain(publicResponse.status);
  });
});
