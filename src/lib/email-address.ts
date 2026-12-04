/** example.com/.net/.org and the .test, .example, .invalid, .localhost top-level domains (RFC 2606). */
export function isReservedAddress(address: string) {
  const domain = address.split("@").pop()?.toLowerCase() ?? "";
  return (
    /(^|\.)example\.(com|net|org)$/.test(domain) ||
    /\.(test|example|invalid|localhost)$/.test(domain)
  );
}
