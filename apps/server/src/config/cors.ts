export function getCorsOrigin(): true | string | string[] {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw || raw === '*') {
    if (process.env.NODE_ENV === 'production') {
      console.warn(
        '[security] CORS_ORIGIN no está configurado en producción; se recomienda restringirlo al dominio del frontend.',
      );
    }
    return '*';
  }

  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.length === 0) {
    return '*';
  }

  return origins.length === 1 ? origins[0]! : origins;
}
