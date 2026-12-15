
import multer from 'multer';
import { ApiError } from '../utils/apiError';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];

const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];

export const documentUpload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },

  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return callback(
        new ApiError(
          400,
          'UNSUPPORTED_FILE_TYPE',
          'Only PDF, JPEG, and PNG files are allowed.',
        ),
      );
    }

    const extension = file.originalname
      .toLowerCase()
      .slice(file.originalname.lastIndexOf('.'));

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      return callback(
        new ApiError(
          400,
          'UNSUPPORTED_FILE_TYPE',
          'Only PDF, JPEG, and PNG files are allowed.',
        ),
      );
    }

    callback(null, true);
  },
});
