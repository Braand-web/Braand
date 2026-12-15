// Data-saver decision for low-end mobile / expensive data: an explicit user
// preference wins, then the browser Save-Data signal, then a slow connection.
export function shouldSaveData({ preference, saveData, effectiveType, downlinkMbps } = {}) {
  if (preference === 'on') return true;
  if (preference === 'off') return false;
  if (saveData === true) return true;
  if (['slow-2g', '2g', '3g'].includes(effectiveType)) return true;
  if (Number.isFinite(downlinkMbps) && downlinkMbps > 0 && downlinkMbps < 0.5) return true;
  return false;
}

/** Hints the UI can apply without changing content: media weight, motion. */
export function dataSaverHints(active) {
  return active
    ? { deferImages: true, autoplayMedia: false, animations: false, prefetch: false }
    : { deferImages: false, autoplayMedia: true, animations: true, prefetch: true };
}
