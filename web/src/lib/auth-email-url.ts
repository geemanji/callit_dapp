export function authEmailUrl(page: "sign-in" | "admin") {
  const base = import.meta.env["VITE_APP_URL"]?.trim() || window.location.origin;
  const url = new URL(base);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
    throw new Error("Invalid VITE_APP_URL.");
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "") + "/" + page;
  return url.href;
}
