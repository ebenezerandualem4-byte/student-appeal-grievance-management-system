import { NextFunction, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { ApiError } from '../utils/apiError';
import { MAX_FILE_SIZE_BYTES } from '../utils/fileValidation';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

export function uploadSingleEvidence(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new ApiError(413, 'FILE_TOO_LARGE', 'File size must not exceed 10 MB'));
        return;
      }

      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        next(
          new ApiError(
            400,
            'INVALID_UPLOAD_FIELD',
            'Only one file may be uploaded per request under the "file" field',
          ),
        );
        return;
      }

      next(new ApiError(400, 'UPLOAD_ERROR', 'The file upload could not be processed.'));
      return;
    }

    next(err);
  });
}
