export function inviteCode(search: string) {
  const value = new URLSearchParams(search).get("invite")?.toUpperCase();
  return value && /^[A-Z0-9]{6}$/.test(value) ? value : undefined;
}

export function inviteLink(base: string, code: string) {
  const url = new URL(base);
  url.searchParams.set("invite", code);
  return url.href;
}
