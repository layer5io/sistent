/**
 * The sentence a failed request should show the user, or `''` when it carries
 * none. The server answers a refused share with `{ error: string }`, which RTK
 * Query exposes as `error.data.error`; the other shapes are what host callbacks
 * and network failures produce.
 */
export const getResourceAccessErrorText = (error: unknown): string => {
  if (typeof error === 'string') return error.trim();
  if (!error || typeof error !== 'object') return '';

  const { data, error: nested, message } = error as Record<string, unknown>;
  return getResourceAccessErrorText(data) || firstText(nested, message);
};

const firstText = (...values: unknown[]): string =>
  values.find((value): value is string => typeof value === 'string' && !!value.trim())?.trim() ??
  '';
