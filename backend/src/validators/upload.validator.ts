import { z } from 'zod';

const emptyUploadFieldsSchema = z.object({}).strict();

export const evidenceUploadFieldsSchema = z.preprocess(
  (body) => body ?? {},
  z
    .object({
      documentType: z.union([z.literal(''), z.literal('EVIDENCE')]).optional(),
    })
    .strict(),
);

export const emptyMultipartFieldsSchema = z.preprocess(
  (body) => body ?? {},
  emptyUploadFieldsSchema,
);
