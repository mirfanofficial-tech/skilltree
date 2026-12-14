/**
 * Single entry point for all API calls.
 *
 * When VITE_USE_MOCKS is not "false" every request is served by the in-browser
 * mock backend. Switch the flag off and the exact same calls go to the FastAPI
 * service at VITE_API_URL. Access tokens are refreshed automatically on 401.
 */
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { tokenStorage } from '@/utils/tokens';
import { mockRequest } from './mockRequest';

export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== 'false';
const BASE_URL = import.meta.env.VITE_API_URL || '/api';

type RequestOptions = {
  body?: Record<string, any>;
  params?: Record<string, string | number | boolean | undefined>;
};

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 20_000,
  headers: { 'Content-Type': 'application/json' },
});

client.interceptors.request.use((config) => {
  const token = tokenStorage.getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = tokenStorage.getRefresh();
  if (!refreshToken) return null;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        // Use a bare axios call here so the refresh request itself is not retried.
        const { data } = await axios.post<{ accessToken: string; refreshToken?: string }>(
          `${BASE_URL}/auth/refresh`,
          { refreshToken },
        );
        tokenStorage.set({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken || refreshToken,
        });
        return data.accessToken;
      } catch {
        tokenStorage.clear();
        window.dispatchEvent(new CustomEvent('auth:logout'));
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

client.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const url = original?.url || '';
    const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/refresh') || url.includes('/auth/register');
    if (error.response?.status === 401 && original && !original._retried && !isAuthEndpoint) {
      original._retried = true;
      const token = await refreshAccessToken();
      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return client.request(original);
      }
    }
    return Promise.reject(error);
  },
);

function toAxiosError(error: unknown): never {
  const axiosError = error as AxiosError<{
    detail?: string;
    message?: string;
    error?: { message?: string };
  }>;
  const data = axiosError.response?.data;
  const message =
    typeof data === 'string'
      ? data
      : data?.error?.message || data?.detail || data?.message || axiosError.message || 'The request could not be completed.';
  const wrapped = new Error(message) as Error & { status?: number };
  wrapped.status = axiosError.response?.status;
  throw wrapped;
}

export async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  if (USE_MOCKS) {
    return mockRequest<T>(method, path, options.body, options.params);
  }
  try {
    const { data } = await client.request<T>({
      method,
      url: path,
      data: options.body,
      params: options.params,
    });
    return data;
  } catch (error) {
    return toAxiosError(error);
  }
}

/** Fetches a file from a protected endpoint; large files get a longer time limit. */
export async function downloadFile(path: string, body: Record<string, unknown>): Promise<Blob> {
  if (USE_MOCKS) {
    return new Blob([JSON.stringify(await mockRequest('POST', path, body))], { type: 'application/json' });
  }
  try {
    const { data } = await client.post<Blob>(path, body, { responseType: 'blob', timeout: 300_000 });
    return data;
  } catch (error) {
    // The error body arrives as a file too; turn it back into JSON for the message.
    const failed = error as AxiosError;
    if (failed.response?.data instanceof Blob) {
      failed.response.data = JSON.parse((await failed.response.data.text()) || '{}');
    }
    return toAxiosError(failed);
  }
}

/** Sends one file as the whole request body, reporting how far it has got. */
export async function uploadFile<T>(path: string, file: File, onProgress?: (percent: number) => void): Promise<T> {
  if (USE_MOCKS) return mockRequest<T>('POST', path, { url: URL.createObjectURL(file) });
  try {
    const { data } = await client.post<T>(path, file, {
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      // Videos on a slow connection take a while.
      timeout: 900_000,
      onUploadProgress: (event) => onProgress?.(Math.round((event.loaded / (event.total || file.size)) * 100)),
    });
    return data;
  } catch (error) {
    return toAxiosError(error);
  }
}

export const api = {
  get: <T>(path: string, params?: RequestOptions['params']) => request<T>('GET', path, { params }),
  post: <T>(path: string, body?: RequestOptions['body']) => request<T>('POST', path, { body }),
  put: <T>(path: string, body?: RequestOptions['body']) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body?: RequestOptions['body']) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path),
};
