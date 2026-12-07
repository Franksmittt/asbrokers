/**
 * Small disposable / throwaway mailbox blocklist for enquiry spam.
 * Keep conservative — false positives on legitimate providers hurt conversion.
 */
const DISPOSABLE_DOMAINS = new Set(
  [
    "mailinator.com",
    "guerrillamail.com",
    "guerrillamail.net",
    "sharklasers.com",
    "grr.la",
    "tempmail.com",
    "temp-mail.org",
    "10minutemail.com",
    "yopmail.com",
    "trashmail.com",
    "discard.email",
    "getnada.com",
    "maildrop.cc",
    "throwaway.email",
    "fakeinbox.com",
  ].map((d) => d.toLowerCase())
);

export function isDisposableEmailDomain(email: string): boolean {
  const at = email.lastIndexOf("@");
  if (at < 0) return false;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  if (!domain) return false;
  if (DISPOSABLE_DOMAINS.has(domain)) return true;
  // Catch common subdomain patterns (e.g. mail.mailinator.com)
  for (const blocked of DISPOSABLE_DOMAINS) {
    if (domain.endsWith(`.${blocked}`)) return true;
  }
  return false;
}
