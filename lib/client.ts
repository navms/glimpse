const LOGIN_PATH = "/login";

export function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const next = `${window.location.pathname}${window.location.search}`;
  window.location.replace(`${LOGIN_PATH}?next=${encodeURIComponent(next)}`);
}

/**
 * Same-origin fetch that sends an unauthenticated user back to the login page.
 * The TLS gateway answers 401 for API requests without a valid session.
 */
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init);
  if (response.status === 401) {
    redirectToLogin();
    throw new Error("未登录");
  }
  return response;
}
