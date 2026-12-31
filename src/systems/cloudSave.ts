import type { SaveData } from '../types/game';
import { exportSaveJson, importSaveJson } from './saveManager';

export type CloudSyncStatus =
  | 'idle'
  | 'loading'
  | 'connected'
  | 'uploading'
  | 'downloading'
  | 'success'
  | 'error';

export const DEFAULT_GOOGLE_CLIENT_ID =
  '963564688649-l5ts761tpkccsi848hvdqppch5mnv7qo.apps.googleusercontent.com';

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const SAVE_FILENAME = 'pantheon-survivors-save.json';

export function resolveGoogleClientId(override?: string | null): string {
  const trimmed = override?.trim();
  return trimmed ? trimmed : DEFAULT_GOOGLE_CLIENT_ID;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (config?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
  revoke?: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(
      new Error('Google Identity Services requires a browser environment.'),
    );
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Failed to load Google Identity Services script.'));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve();
      } else {
        gisLoadPromise = null;
        reject(
          new Error(
            'Google Identity Services loaded but oauth2 client is unavailable.',
          ),
        );
      }
    };
    script.onerror = () => {
      gisLoadPromise = null;
      reject(
        new Error(
          'Unable to load Google Identity Services. Check network or ad-blocker settings.',
        ),
      );
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestDriveToken(
  clientId?: string,
  options?: { prompt?: '' | 'consent' | 'select_account' },
): Promise<string> {
  const resolvedId = resolveGoogleClientId(clientId);
  if (!resolvedId) {
    throw new Error('Google OAuth Web Client ID is missing.');
  }

  await loadGisScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth2 client failed to initialize.');
  }

  return new Promise<string>((resolve, reject) => {
    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: resolvedId,
        scope: DRIVE_SCOPE,
        callback: (response) => {
          if (response.error) {
            reject(
              new Error(
                response.error_description ||
                  `Google OAuth error: ${response.error}`,
              ),
            );
            return;
          }
          if (!response.access_token) {
            reject(new Error('No access token returned by Google OAuth.'));
            return;
          }
          resolve(response.access_token);
        },
        error_callback: (err) => {
          reject(
            new Error(
              err?.message ||
                `Google Sign-In popup closed or failed (${err?.type ?? 'unknown'}).`,
            ),
          );
        },
      });

      tokenClient.requestAccessToken({ prompt: options?.prompt ?? '' });
    } catch (err) {
      reject(
        err instanceof Error
          ? err
          : new Error('Failed to launch Google OAuth sign-in.'),
      );
    }
  });
}

export function revokeDriveToken(accessToken: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const revoke = window.google?.accounts?.oauth2?.revoke;
    if (!accessToken || !revoke) {
      resolve();
      return;
    }
    try {
      revoke(accessToken, () => resolve());
    } catch {
      resolve();
    }
  });
}

async function findCloudSaveFileId(accessToken: string): Promise<string | null> {
  const query = encodeURIComponent(
    `name='${SAVE_FILENAME}' and trashed=false`,
  );
  const url = `${DRIVE_FILES_API}?spaces=appDataFolder&fields=files(id,name,modifiedTime)&q=${query}&pageSize=5`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    if (response.status === 401) {
      throw new Error('Google Drive token expired. Please reconnect.');
    }
    throw new Error(
      `Drive lookup failed (${response.status}): ${detail || response.statusText}`,
    );
  }

  const data = (await response.json()) as {
    files?: Array<{ id?: string; modifiedTime?: string }>;
  };

  if (!data.files || data.files.length === 0) {
    return null;
  }

  // Pick the most recently modified matching file if multiple exist
  const sorted = [...data.files].sort((a, b) =>
    (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''),
  );
  return sorted[0]?.id ?? null;
}

export async function uploadSaveToDrive(
  accessToken: string,
  save: SaveData,
): Promise<{ fileId: string; syncedAt: number }> {
  if (!accessToken) {
    throw new Error('Not connected to Google Drive.');
  }

  const existingFileId = await findCloudSaveFileId(accessToken);
  const syncedAt = Date.now();
  const payload = exportSaveJson({ ...save, updatedAt: syncedAt });

  if (existingFileId) {
    const patchUrl = `${DRIVE_UPLOAD_API}/${encodeURIComponent(existingFileId)}?uploadType=media`;
    const res = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: payload,
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(
        `Drive upload failed (${res.status}): ${detail || res.statusText}`,
      );
    }

    const updated = (await res.json()) as { id?: string };
    return { fileId: updated.id ?? existingFileId, syncedAt };
  }

  // Create new file inside appDataFolder using multipart/related
  const boundary = `pantheon_boundary_${Date.now()}`;
  const metadata = JSON.stringify({
    name: SAVE_FILENAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    payload,
    `--${boundary}--`,
  ].join('\r\n');

  const createRes = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );

  if (!createRes.ok) {
    const detail = await createRes.text().catch(() => '');
    throw new Error(
      `Drive file creation failed (${createRes.status}): ${detail || createRes.statusText}`,
    );
  }

  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error('Google Drive did not return a file ID after upload.');
  }

  return { fileId: created.id, syncedAt };
}

export async function downloadSaveFromDrive(
  accessToken: string,
): Promise<{ save: SaveData | null; fileId: string | null }> {
  if (!accessToken) {
    throw new Error('Not connected to Google Drive.');
  }

  const fileId = await findCloudSaveFileId(accessToken);
  if (!fileId) {
    return { save: null, fileId: null };
  }

  const res = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    if (res.status === 401) {
      throw new Error('Google Drive token expired. Please reconnect.');
    }
    throw new Error(
      `Drive download failed (${res.status}): ${detail || res.statusText}`,
    );
  }

  const raw = await res.text();
  const parsed = importSaveJson(raw);
  if (!parsed.ok) {
    throw new Error(`Cloud save file is corrupted: ${parsed.error}`);
  }

  return { save: parsed.save, fileId };
}

/**
 * Deletes every existing `pantheon-survivors-save.json` in Google Drive `appDataFolder`
 * and writes a fresh reset save so stale cloud data can NEVER re-hydrate on reload/sync.
 */
export async function resetCloudSaveOnDrive(
  accessToken: string,
  freshSave: SaveData,
): Promise<{ deletedCount: number; fileId: string; syncedAt: number }> {
  if (!accessToken) {
    throw new Error('Not connected to Google Drive.');
  }

  const query = encodeURIComponent(`name='${SAVE_FILENAME}' and trashed=false`);
  const listUrl = `${DRIVE_FILES_API}?spaces=appDataFolder&fields=files(id)&q=${query}&pageSize=20`;
  const listRes = await fetch(listUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!listRes.ok) {
    const detail = await listRes.text().catch(() => '');
    if (listRes.status === 401) {
      throw new Error('Google Drive token expired. Please reconnect.');
    }
    throw new Error(
      `Drive lookup failed (${listRes.status}): ${detail || listRes.statusText}`,
    );
  }

  const listData = (await listRes.json()) as { files?: Array<{ id?: string }> };
  const ids = (listData.files ?? [])
    .map((f) => f.id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);

  let deletedCount = 0;
  for (const id of ids) {
    const delRes = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (delRes.ok || delRes.status === 404) {
      deletedCount += 1;
    } else if (delRes.status === 401) {
      throw new Error('Google Drive token expired. Please reconnect.');
    }
  }

  // Write the brand-new reset save cleanly so Drive AppData reflects the reset state immediately
  const uploaded = await uploadSaveToDrive(accessToken, freshSave);
  return {
    deletedCount,
    fileId: uploaded.fileId,
    syncedAt: uploaded.syncedAt,
  };
}
