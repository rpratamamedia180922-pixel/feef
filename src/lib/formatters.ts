export function formatIDR(value: number, compact = false): string {
  if (!isFinite(value)) return 'IDR 0';
  if (compact) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1e12) return `${sign}IDR ${(abs / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `${sign}IDR ${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sign}IDR ${(abs / 1e6).toFixed(1)}M`;
    if (abs >= 1e3) return `${sign}IDR ${(abs / 1e3).toFixed(0)}K`;
  }
  return `IDR ${Math.round(value).toLocaleString('en-US')}`;
}

export function formatNum(value: number, decimals = 0): string {
  if (!isFinite(value)) return '0';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPct(value: number, decimals = 1): string {
  if (!isFinite(value)) return '0.0%';
  return `${value.toFixed(decimals)}%`;
}
