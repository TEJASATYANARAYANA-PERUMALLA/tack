import crypto from 'node:crypto';
import { adminStorage, defaultStorageBucketName } from '../../../src/lib/firebase-admin.ts';
import { env } from '../config/env.ts';
import { validateDocumentUpload, verifyUploadedFileMagicBytes } from '../security/rbac.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface StorageStatus {
  provider: 'firebase-storage';
  bucketName: string;
  bucketConfigured: boolean;
  reachable: boolean;
  mode: 'ACTIVE' | 'BUCKET_NOT_ACTIVE' | 'NOT_CONFIGURED';
  note: string;
}

export function buildPrivateDocumentKey(userId: string, docId: string, safeFilename: string): string {
  if (!UUID_REGEX.test(userId) || !UUID_REGEX.test(docId)) {
    throw new Error('Invalid identifier for private document storage key.');
  }
  const cleanFile = safeFilename.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 100);
  if (!cleanFile || cleanFile.includes('..')) {
    throw new Error('Invalid sanitized filename.');
  }
  return `private-documents/${userId}/${docId}-${cleanFile}`;
}

export function assertUserOwnsStorageKey(userId: string, storageKey: string): boolean {
  if (!UUID_REGEX.test(userId) || !storageKey) return false;
  const expectedPrefix = `private-documents/${userId}/`;
  return storageKey.startsWith(expectedPrefix) && !storageKey.includes('..');
}

function resolveBucketName(): string {
  return env.firebaseStorageBucket || defaultStorageBucketName || '';
}

export async function probePrivateDocumentStorage(): Promise<StorageStatus> {
  const bucketName = resolveBucketName();
  if (!bucketName) {
    return {
      provider: 'firebase-storage',
      bucketName: '',
      bucketConfigured: false,
      reachable: false,
      mode: 'NOT_CONFIGURED',
      note: 'No Firebase Storage bucket is configured. Metadata-only vault remains active.',
    };
  }

  try {
    const bucket = adminStorage.bucket(bucketName);
    const [exists] = await bucket.exists();
    if (!exists) {
      return {
        provider: 'firebase-storage',
        bucketName,
        bucketConfigured: true,
        reachable: false,
        mode: 'BUCKET_NOT_ACTIVE',
        note: 'Bucket is referenced in config but has not been activated or granted runtime IAM access yet.',
      };
    }
    return {
      provider: 'firebase-storage',
      bucketName,
      bucketConfigured: true,
      reachable: true,
      mode: 'ACTIVE',
      note: 'Private encrypted Firebase Storage bucket is active and reachable.',
    };
  } catch {
    return {
      provider: 'firebase-storage',
      bucketName,
      bucketConfigured: true,
      reachable: false,
      mode: 'BUCKET_NOT_ACTIVE',
      note: 'Runtime credentials cannot access the Firebase Storage bucket yet. Activate Storage and grant bucket IAM permissions.',
    };
  }
}

export async function uploadPrivateDocumentBuffer(params: {
  userId: string;
  docId: string;
  filename: string;
  mimeType: string;
  data: Buffer;
}): Promise<
  | {
      ok: true;
      storageKey: string;
      safeFilename: string;
      sizeBytes: number;
      sha256: string;
      detectedType: string;
    }
  | {
      ok: false;
      code: 'VALIDATION_FAILED' | 'STORAGE_UNAVAILABLE';
      error: string;
    }
> {
  const metaCheck = validateDocumentUpload({
    filename: params.filename,
    mimeType: params.mimeType,
    sizeBytes: params.data.length,
  });
  if (!metaCheck.valid || !metaCheck.safeFilename || !metaCheck.extension) {
    return { ok: false, code: 'VALIDATION_FAILED', error: metaCheck.error ?? 'Invalid file.' };
  }

  const magicCheck = verifyUploadedFileMagicBytes(params.data, metaCheck.extension);
  if (!magicCheck.valid || !magicCheck.detectedType) {
    return { ok: false, code: 'VALIDATION_FAILED', error: magicCheck.error ?? 'Invalid file signature.' };
  }

  const status = await probePrivateDocumentStorage();
  if (status.mode !== 'ACTIVE') {
    return { ok: false, code: 'STORAGE_UNAVAILABLE', error: status.note };
  }

  const storageKey = buildPrivateDocumentKey(params.userId, params.docId, metaCheck.safeFilename);
  const sha256 = crypto.createHash('sha256').update(params.data).digest('hex');

  try {
    const file = adminStorage.bucket(status.bucketName).file(storageKey);
    await file.save(params.data, {
      resumable: false,
      contentType: magicCheck.detectedType,
      metadata: {
        cacheControl: 'private, max-age=0, no-store',
        metadata: {
          ownerUserId: params.userId,
          documentId: params.docId,
          sha256,
        },
      },
    });
    return {
      ok: true,
      storageKey,
      safeFilename: metaCheck.safeFilename,
      sizeBytes: params.data.length,
      sha256,
      detectedType: magicCheck.detectedType,
    };
  } catch {
    return {
      ok: false,
      code: 'STORAGE_UNAVAILABLE',
      error: 'Could not write document to private encrypted storage bucket.',
    };
  }
}

export async function downloadPrivateDocumentBuffer(params: {
  userId: string;
  storageKey: string;
}): Promise<{ ok: true; buffer: Buffer; contentType: string } | { ok: false; error: string }> {
  if (!assertUserOwnsStorageKey(params.userId, params.storageKey)) {
    return { ok: false, error: 'Unauthorized storage key access denied.' };
  }
  const bucketName = resolveBucketName();
  if (!bucketName) {
    return { ok: false, error: 'Private storage bucket is not configured.' };
  }
  try {
    const file = adminStorage.bucket(bucketName).file(params.storageKey);
    const [exists] = await file.exists();
    if (!exists) {
      return { ok: false, error: 'Stored document object was not found.' };
    }
    const [meta] = await file.getMetadata();
    const [buffer] = await file.download();
    return {
      ok: true,
      buffer,
      contentType: typeof meta.contentType === 'string' ? meta.contentType : 'application/octet-stream',
    };
  } catch {
    return { ok: false, error: 'Unable to retrieve document from private encrypted storage.' };
  }
}

export async function deletePrivateDocumentObject(params: {
  userId: string;
  storageKey: string;
}): Promise<boolean> {
  if (!assertUserOwnsStorageKey(params.userId, params.storageKey)) return false;
  const bucketName = resolveBucketName();
  if (!bucketName) return false;
  try {
    await adminStorage.bucket(bucketName).file(params.storageKey).delete({ ignoreNotFound: true });
    return true;
  } catch {
    return false;
  }
}
