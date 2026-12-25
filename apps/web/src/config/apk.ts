export const GITHUB_RELEASE_APK_URL =
  'https://github.com/ogdrinkscoffee/GM-Studio/releases/latest/download/Grandmaster-Studio-latest.apk';

export function getAndroidApkDownloadUrl(): string {
  const custom = (import.meta as { env?: { VITE_APK_DOWNLOAD_URL?: string } }).env?.VITE_APK_DOWNLOAD_URL?.trim();
  if (custom && /^https?:\/\//i.test(custom)) {
    return custom;
  }
  return GITHUB_RELEASE_APK_URL;
}

export const ANDROID_APK_DOWNLOAD_URL = getAndroidApkDownloadUrl();
