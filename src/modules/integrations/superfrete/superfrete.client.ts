import 'server-only';

import { getSuperFreteQuoteConfig } from './superfrete.config';
import type {
  SuperFreteQuoteRequest,
  SuperFreteQuoteResponse,
} from './superfrete.types';

const REQUEST_TIMEOUT_MS = 5000;
const PHYSICAL_VALIDATION_FIELDS = new Set([
  'correios.height',
  'correios.width',
  'correios.length',
  'correios.weight',
  'package_dimensions_sum_or_weight',
]);
const POSTAL_CODE_FIELDS = new Set(['from.postal_code', 'to.postal_code']);
const NO_RESULT_FIELD = 'freight.calculator.no_result';
const VALIDATION_FIELDS = new Set([
  ...PHYSICAL_VALIDATION_FIELDS,
  ...POSTAL_CODE_FIELDS,
  NO_RESULT_FIELD,
  'services',
  'products',
  'package',
]);

export class SuperFreteQuoteError extends Error {
  constructor(
    public readonly code: string,
    public readonly status?: number,
    public readonly fields: readonly string[] = []
  ) {
    super(code);
    this.name = 'SuperFreteQuoteError';
  }
}

function buildCalculatorUrl(baseUrl: string) {
  try {
    const url = new URL('/api/v0/calculator', baseUrl);
    if (
      (url.origin === 'https://api.superfrete.com' ||
        url.origin === 'https://sandbox.superfrete.com') &&
      !url.username && !url.password
    ) {
      return url;
    }
  } catch {
    // Keep the configured origin out of the error.
  }
  throw new SuperFreteQuoteError('superfrete_config_invalid');
}

function getValidationFields(data: unknown) {
  if (
    !data || typeof data !== 'object' || !('errors' in data) ||
    !data.errors || typeof data.errors !== 'object'
  ) {
    return [];
  }

  return Object.keys(data.errors).filter((field) => VALIDATION_FIELDS.has(field));
}

async function getHttpError(response: Response) {
  if (response.status === 401 || response.status === 403) {
    return new SuperFreteQuoteError('superfrete_quote_unauthorized', response.status);
  }

  if (response.status !== 400 && response.status !== 422) {
    return new SuperFreteQuoteError('superfrete_quote_failed', response.status);
  }

  const fields = getValidationFields(await response.json().catch(() => null));
  let code = 'superfrete_quote_validation_failed';
  if (fields.some((field) => PHYSICAL_VALIDATION_FIELDS.has(field))) {
    code = 'shipping_product_out_of_limits';
  } else if (fields.some((field) => POSTAL_CODE_FIELDS.has(field))) {
    code = 'shipping_postal_code_invalid';
  } else if (fields.includes(NO_RESULT_FIELD)) {
    code = 'superfrete_no_services';
  }

  return new SuperFreteQuoteError(code, response.status, fields);
}

export function isTransientSuperFreteQuoteError(error: unknown) {
  if (!(error instanceof SuperFreteQuoteError)) return false;

  return (
    error.code === 'superfrete_quote_timeout' ||
    error.code === 'superfrete_quote_network_failed' ||
    error.status === 429 ||
    (error.status !== undefined && error.status >= 500 && error.status <= 599)
  );
}

export async function quoteSuperFreteShipping(
  input: SuperFreteQuoteRequest
): Promise<SuperFreteQuoteResponse> {
  const config = getSuperFreteQuoteConfig();

  if (!config.token) {
    throw new SuperFreteQuoteError('superfrete_token_missing');
  }

  const url = buildCalculatorUrl(config.baseUrl);
  if (!/^\d+(?:,\d+)*$/.test(input.services) || /\s/.test(config.token)) {
    throw new SuperFreteQuoteError('superfrete_config_invalid');
  }

  let headers: Headers;
  try {
    headers = new Headers({
      Authorization: `Bearer ${config.token}`,
      'User-Agent': config.userAgent,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });
  } catch {
    throw new SuperFreteQuoteError('superfrete_config_invalid');
  }

  const body = JSON.stringify(input);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw await getHttpError(response);
    }

    const data: unknown = await response.json().catch(() => {
      if (controller.signal.aborted) {
        throw new SuperFreteQuoteError('superfrete_quote_timeout');
      }
      throw new SuperFreteQuoteError('superfrete_quote_invalid_response');
    });

    if (!Array.isArray(data) || data.some(
      (item) => !item || typeof item !== 'object' || Array.isArray(item)
    )) {
      throw new SuperFreteQuoteError('superfrete_quote_invalid_response');
    }

    return data as SuperFreteQuoteResponse;
  } catch (error) {
    if (error instanceof SuperFreteQuoteError) {
      throw error;
    }

    if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
      throw new SuperFreteQuoteError('superfrete_quote_timeout');
    }

    throw new SuperFreteQuoteError('superfrete_quote_network_failed');
  } finally {
    clearTimeout(timeout);
  }
}
