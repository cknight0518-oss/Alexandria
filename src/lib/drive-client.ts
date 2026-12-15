export const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
export const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";

export class DriveApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "DriveApiError";
    this.status = status;
  }
}

export function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);

  const response = await fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!response.ok) {
    const bodyText = await response.text().catch(() => "");
    throw new DriveApiError(
      `Google Drive API error (${response.status}): ${bodyText.slice(0, 300)}`,
      response.status
    );
  }

  return response;
}

export async function driveFindFirst<T extends { id?: string }>(
  accessToken: string,
  query: string,
  fields = "files(id,name,createdTime)"
): Promise<T | null> {
  const params = new URLSearchParams({
    q: query,
    spaces: "drive",
    orderBy: "createdTime asc",
    pageSize: "1",
    fields,
  });

  const listResponse = await driveFetch(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );
  const listData = (await listResponse.json()) as { files?: T[] };
  return listData.files?.[0] ?? null;
}
