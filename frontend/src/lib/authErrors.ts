import { ApiError } from "@/lib/apiClient";

export interface DescribedError {
  /** Shown in an alert above the form. */
  message: string;
  /** Shown under the matching input (only fields this form actually has). */
  fieldErrors: Record<string, string>;
}

/**
 * Turns an API failure into wording a student can act on. Raw server text and error
 * codes are only used as a fallback, and never for login failures (the message must not
 * reveal whether an email exists).
 */
export function describeAuthError(
  error: unknown,
  context: "login" | "register",
  knownFields: readonly string[] = [],
): DescribedError {
  if (!(error instanceof ApiError)) {
    return { message: "Something unexpected happened. Please try again.", fieldErrors: {} };
  }

  const fieldErrors: Record<string, string> = {};
  for (const detail of error.details) {
    if (detail.field && knownFields.includes(detail.field) && !fieldErrors[detail.field]) {
      fieldErrors[detail.field] = detail.message;
    }
  }

  if (error.status === 0) return { message: error.message, fieldErrors };

  if (context === "login") {
    if (error.code === "INVALID_CREDENTIALS" || error.status === 401) {
      return { message: "Your email or password is incorrect. Check them and try again.", fieldErrors };
    }
    if (error.code === "ACCOUNT_SUSPENDED" || error.code === "ACCOUNT_INACTIVE" || error.status === 403) {
      return {
        message: "This account is not active. Contact the system administrator for help.",
        fieldErrors,
      };
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { message: "Some answers need your attention. Check the fields marked below.", fieldErrors };
  }
  if (error.status === 409) {
    return { message: "An account with these details already exists. Try logging in instead.", fieldErrors };
  }
  if (error.status === 429) {
    return { message: "Too many attempts. Wait a few minutes, then try again.", fieldErrors };
  }
  if (error.status >= 500) {
    return { message: "The server had a problem. Please try again in a moment.", fieldErrors };
  }
  return { message: error.message, fieldErrors };
}