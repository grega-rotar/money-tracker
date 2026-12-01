export interface AuthErrorLike {
  code?: string;
  status?: number;
  message?: string;
}

const MESSAGES: Record<string, string> = {
  PASSWORD_TOO_SHORT: "Password must be at least 10 characters",
  INVALID_EMAIL_OR_PASSWORD: "Wrong email or password",
  USER_ALREADY_EXISTS: "Email already registered",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Email already registered",
  INVALID_EMAIL: "Enter a valid email address",
  EMAIL_NOT_VERIFIED: "Confirm your email first. We sent you a link.",
};

/** Maps a Better Auth error (code and HTTP status) to the copy shown in the app. */
export function authErrorMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) return "Something went wrong. Try again.";
  if (error.status === 429) return "Too many attempts. Try again in 15 minutes.";
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code]!;
  return error.message || "Something went wrong. Try again.";
}
