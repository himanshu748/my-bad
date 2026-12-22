const WORDS: Record<string, string> = {
  PASSWORD_TOO_SHORT: "Use at least 8 characters for the password.",
  PASSWORD_TOO_LONG: "That password is too long.",
  PASSWORD_HAS_SURROUNDING_WHITESPACE: "The password starts or ends with a space. Remove it.",
  PASSWORD_TOO_COMMON: "That password is on every guess list. Pick another.",
  USERNAME_TOO_SHORT: "That username is too short.",
  USERNAME_TOO_LONG: "That username is too long.",
  USERNAME_HAS_SURROUNDING_WHITESPACE: "The username starts or ends with a space. Remove it.",
  USERNAME_HAS_INVALID_CHARACTERS: "Usernames can use letters, numbers, dashes and underscores.",
  USERNAME_TAKEN: "Someone has that username already. If it's you, sign in instead.",
  INVALID_CREDENTIALS: "That username and password don't match.",
  USER_NOT_FOUND: "That username and password don't match.",
  RATE_LIMITED: "Too many tries. Wait a minute and try again.",
  NOT_LOGGED_IN: "You've been signed out. Sign in and try again.",
};
export const authWords = (code: string): string => WORDS[code] ?? "That didn't work. Try again.";
export const aboutUsername = (code: string): boolean => code.startsWith("USERNAME");
