export const APP_VERSION = '1.0.2';
export const APP_VERSION_CODE = 102;
export const GITHUB_OWNER = 'tradergod';
export const GITHUB_REPO = 'ConnectGRC';
export const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;

export const PRESET_CLUBS = [
  'GRC (구미 러닝 크루)',
  '구미 마라톤 클럽',
  '금오산 트레일 크루',
  '낙동강 새벽 러너스',
  '구미 인동 러닝클럽',
] as const;

/** Compare two semantic versions like "1.0.2" and "1.0.1". Returns >0 if a > b */
export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (cleanA[i] || 0) - (cleanB[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
