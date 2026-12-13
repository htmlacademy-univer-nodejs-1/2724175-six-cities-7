import axios, { AxiosInstance, AxiosRequestConfig, AxiosError } from 'axios';
import { toast } from 'react-toastify';

import { Token } from './utils';

const BACKEND_URL = process.env.REACT_APP_API_URL || 'http://localhost:3000';

export const resolveAssetUrl = (path: string): string => new URL(path, BACKEND_URL).href;
const REQUEST_TIMEOUT = 5000;

type ApiError = {
  error?: string;
  details?: { property: string; messages: string[] }[];
};

function errorMessage(error: AxiosError<ApiError>): string {
  const data = error.response?.data;
  if (data?.details?.length) {
    return data.details.map(({ property, messages }) => `${property}: ${messages.join(' ')}`).join('; ');
  }
  return data?.error || error.message;
}

export const createAPI = (): AxiosInstance => {
  const api = axios.create({
    baseURL: BACKEND_URL,
    timeout: REQUEST_TIMEOUT,
  });

  api.interceptors.request.use(
    (config: AxiosRequestConfig) => {
      const token = Token.get();

      if (token && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      return config;
    }
  );

  api.interceptors.response.use(
    (response) => response,
    (error: AxiosError<ApiError>) => {
      toast.dismiss();
      toast.warn(errorMessage(error));

      return Promise.reject(error);
    }
  );

  return api;
};
