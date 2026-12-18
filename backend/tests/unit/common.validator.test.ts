import { describe, expect, it } from 'vitest';
import { resourceIdParamsSchema, resourceIdSchema } from '../../src/validators/common.validator';

describe('resource ID validation', () => {
  it.each(['case-1', 'dept_se', 'clx1234567890abcdefghij'])(
    'accepts existing ID formats such as %s',
    (id) => {
      expect(resourceIdSchema.parse(id)).toBe(id);
      expect(resourceIdParamsSchema.parse({ id })).toEqual({ id });
    },
  );

  it.each(['', '../case-1', 'case/1', 'case 1', '?case=1', 'a'.repeat(129)])(
    'rejects malformed identifiers: %s',
    (id) => {
      expect(() => resourceIdSchema.parse(id)).toThrow();
    },
  );
});
