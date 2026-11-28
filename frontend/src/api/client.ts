declare const __API_URL__: string;

export const API_URL: string =
  typeof __API_URL__ === 'string' ? __API_URL__ : 'http://localhost:3000/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface ErrorBody {
  error?: string;
  message?: string | string[];
}

const NETWORK_ERROR_MESSAGE =
  'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.';

export async function request<T>(
  path: string,
  init: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers:
        init.body === undefined
          ? { Accept: 'application/json' }
          : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);
  }

  const body = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const { error, message } = (body ?? {}) as ErrorBody;
    throw new ApiError(
      response.status,
      error ?? 'HTTP_ERROR',
      Array.isArray(message) ? message.join('. ') : (message ?? 'Unexpected error'),
    );
  }
  return body as T;
}
