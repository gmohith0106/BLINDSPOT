const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== "undefined" && window.location.hostname === "localhost"
    ? "http://localhost:8001"
    : "");

export async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, options);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `API Error: ${res.status}`);
  }
  return res.json();
}

export function getApiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
