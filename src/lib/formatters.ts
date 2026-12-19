function formatCompactNumber(value: number, decimals = 1): string {
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatIDR(value: number, compact = false): string {
  if (!isFinite(value)) return 'Rp 0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (compact) {
    if (abs >= 1e12) return `${sign}Rp ${formatCompactNumber(abs / 1e12, 2)} T`;
    if (abs >= 1e9) return `${sign}Rp ${formatCompactNumber(abs / 1e9, 2)} M`;
    if (abs >= 1e6) return `${sign}Rp ${formatCompactNumber(abs / 1e6, 1)} jt`;
    if (abs >= 1e3) return `${sign}Rp ${formatCompactNumber(abs / 1e3, 0)} rb`;
    return `${sign}Rp ${Math.round(abs).toLocaleString('id-ID')}`;
  }

  return `${sign}Rp ${Math.round(abs).toLocaleString('id-ID')}`;
}

export function formatNum(value: number, decimals = 0): string {
  if (!isFinite(value)) return '0';
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPct(value: number, decimals = 1): string {
  if (!isFinite(value)) return '0,0%';
  return `${value.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}
