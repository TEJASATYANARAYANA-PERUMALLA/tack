import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const configuredBucket =
  process.env['FIREBASE_STORAGE_BUCKET']?.trim() ||
  (firebaseConfig as { storageBucket?: string }).storageBucket ||
  '';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
      ...(configuredBucket ? { storageBucket: configuredBucket } : {}),
    });

export const adminAuth = getAuth(adminApp);
export const adminStorage = getStorage(adminApp);
export const defaultStorageBucketName = configuredBucket;
