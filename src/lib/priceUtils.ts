export const formatMoneyValue = (amount: number): string => {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0';
  const isWhole = Math.abs(num - Math.round(num)) < 0.001;
  return isWhole ? `$${Math.round(num)}` : `$${num.toFixed(2)}`;
};

export const formatServicePrice = (price: number, priceMax?: number | null): string => {
  const minVal = Number(price) || 0;
  const maxVal = priceMax !== null && priceMax !== undefined && priceMax !== ('' as any)
    ? Number(priceMax)
    : null;

  if (maxVal !== null && Number.isFinite(maxVal) && maxVal > minVal) {
    return `${formatMoneyValue(minVal)} - ${formatMoneyValue(maxVal)}`;
  }
  return formatMoneyValue(minVal);
};

export const normalizeFavoritePrices = (raw: unknown): number[] => {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<number>();
  for (const item of raw) {
    const n = Number(item);
    if (Number.isFinite(n) && n > 0) {
      unique.add(Math.round(n * 100) / 100);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
};

export const getLocalFavoritePrices = (serviceId?: string | null): number[] => {
  if (!serviceId || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`myturn_svc_fav_prices_${serviceId}`);
    if (!raw) return [];
    return normalizeFavoritePrices(JSON.parse(raw));
  } catch {
    return [];
  }
};

export const setLocalFavoritePrices = (serviceId: string, prices: number[]): void => {
  if (!serviceId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(`myturn_svc_fav_prices_${serviceId}`, JSON.stringify(normalizeFavoritePrices(prices)));
  } catch {
    // Ignore storage quota errors
  }
};

export const mergeFavoritePrices = (serviceId?: string | null, dbFavorites?: unknown): number[] => {
  const fromDb = normalizeFavoritePrices(dbFavorites);
  if (fromDb.length > 0) return fromDb;
  return getLocalFavoritePrices(serviceId);
};
