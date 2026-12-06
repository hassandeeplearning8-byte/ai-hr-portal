import { getIntegrationSetting, setIntegrationSetting } from "@/lib/db";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const DRIVE_UPLOAD_URL =
  "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink,webContentLink";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";

export function getGoogleDriveConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID ?? "";
  return { clientId, clientSecret, folderId };
}

export function buildGoogleAuthUrl(redirectUri: string, state: string): string {
  const { clientId } = getGoogleDriveConfig();
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive",
    access_type: "offline",
    prompt: "consent",
    state,
  });

  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForRefreshToken(code: string, redirectUri: string): Promise<string> {
  const { clientId, clientSecret } = getGoogleDriveConfig();
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth client credentials are missing.");
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });

  const data = (await res.json()) as {
    refresh_token?: string;
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok) {
    throw new Error(data.error_description ?? data.error ?? "Failed to exchange Google OAuth code.");
  }

  if (!data.refresh_token) {
    throw new Error(
      "Google did not return a refresh_token. Try revoking prior app access in your Google Account permissions and reconnecting.",
    );
  }

  await setIntegrationSetting("google_drive_refresh_token", data.refresh_token);
  return data.refresh_token;
}

async function getDriveAccessToken(): Promise<string> {
  const { clientId, clientSecret } = getGoogleDriveConfig();
  const refreshToken =
    process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim() || (await getIntegrationSetting("google_drive_refresh_token"));

  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth client credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured.");
  }

  if (!refreshToken) {
    throw new Error(
      "Google Drive is not connected yet. Open /admin and click 'Connect Google Drive' to authorize uploads.",
    );
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });

  const data = (await res.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ?? data.error ?? "Failed to refresh Google Drive access token. Reconnect in /admin.",
    );
  }

  return data.access_token;
}

export interface DriveUploadResult {
  fileId: string;
  cvUrl: string;
  fileName: string;
}

async function getOrCreateAppCvFolder(accessToken: string): Promise<string | undefined> {
  const cachedFolderId = await getIntegrationSetting("google_drive_fallback_folder_id");
  if (cachedFolderId) return cachedFolderId;

  const createRes = await fetch(`${DRIVE_FILES_URL}?fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: "AI-HR Portal CVs",
      mimeType: "application/vnd.google-apps.folder",
    }),
    cache: "no-store",
  });

  const created = (await createRes.json()) as { id?: string };
  if (createRes.ok && created.id) {
    await setIntegrationSetting("google_drive_fallback_folder_id", created.id);
    return created.id;
  }

  return undefined;
}

async function performMultipartUpload(params: {
  accessToken: string;
  fileBuffer: Buffer;
  uploadName: string;
  candidateEmail: string;
  parentFolderId?: string;
}) {
  const metadata = {
    name: params.uploadName,
    mimeType: "application/pdf",
    parents: params.parentFolderId ? [params.parentFolderId] : undefined,
    description: `Candidate CV submitted via AI-HR Portal (${params.candidateEmail})`,
  };

  const boundary = `hr_portal_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metadataPart = Buffer.from(
    `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}`,
    "utf8",
  );
  const fileHeaderPart = Buffer.from(`${delimiter}Content-Type: application/pdf\r\n\r\n`, "utf8");
  const endPart = Buffer.from(closeDelimiter, "utf8");

  const multipartBody = Buffer.concat([metadataPart, fileHeaderPart, params.fileBuffer, endPart]);

  const res = await fetch(DRIVE_UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
      "Content-Length": String(multipartBody.length),
    },
    body: multipartBody,
    cache: "no-store",
  });

  const data = (await res.json()) as {
    id?: string;
    name?: string;
    webViewLink?: string;
    error?: { code?: number; message?: string };
  };

  return { res, data };
}

export async function uploadCvToGoogleDrive(params: {
  fileBuffer: Buffer;
  fileName: string;
  candidateName: string;
  candidateEmail: string;
}): Promise<DriveUploadResult> {
  const accessToken = await getDriveAccessToken();
  const { folderId } = getGoogleDriveConfig();

  const safeBaseName = params.candidateName
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const timestamp = new Date().toISOString().slice(0, 10);
  const uploadName = `${safeBaseName || "Candidate"}_${timestamp}_${params.fileName}`;

  let { res: uploadRes, data: uploadData } = await performMultipartUpload({
    accessToken,
    fileBuffer: params.fileBuffer,
    uploadName,
    candidateEmail: params.candidateEmail,
    parentFolderId: folderId || undefined,
  });

  // If the OAuth token only has drive.file scope, it cannot access pre-existing folders created outside the app (404).
  // Fall back to an app-created "AI-HR Portal CVs" folder so uploads still succeed cleanly.
  if (!uploadRes.ok && uploadRes.status === 404 && folderId) {
    const fallbackFolderId = await getOrCreateAppCvFolder(accessToken);
    ({ res: uploadRes, data: uploadData } = await performMultipartUpload({
      accessToken,
      fileBuffer: params.fileBuffer,
      uploadName,
      candidateEmail: params.candidateEmail,
      parentFolderId: fallbackFolderId,
    }));
  }

  if (!uploadRes.ok || !uploadData.id) {
    throw new Error(uploadData.error?.message ?? "Failed to upload CV PDF to Google Drive.");
  }

  // Ensure HR reviewers can open the CV link smoothly
  await fetch(`${DRIVE_FILES_URL}/${uploadData.id}/permissions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      role: "reader",
      type: "anyone",
    }),
    cache: "no-store",
  }).catch(() => {
    // Some Workspace domains restrict "anyone" sharing; the Drive webViewLink still works for authorized HR users.
  });

  return {
    fileId: uploadData.id,
    cvUrl: uploadData.webViewLink ?? `https://drive.google.com/file/d/${uploadData.id}/view`,
    fileName: uploadData.name ?? uploadName,
  };
}
