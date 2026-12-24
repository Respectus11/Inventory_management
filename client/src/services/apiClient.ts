import axios from 'axios';

export type UserRole = 'OWNER' | 'INVENTORY_CLERK' | 'CASHIER' | 'ADMIN';

export interface AuthUser {
  user_id: number;
  full_name: string;
  username: string;
  email: string;
  role: UserRole;
}

export interface Product {
  product_id: number;
  category_id: number;
  category_name?: string;
  supplier_id: number | null;
  supplier_name?: string | null;
  sku: string;
  barcode: string;
  name: string;
  unit_of_measure: string;
  cost_price?: string | number;
  selling_price: string | number;
  current_stock: number;
  reorder_level: number;
  expiry_date: string | null;
  is_active: boolean;
}

export interface Category {
  category_id: number;
  name: string;
  description: string | null;
}

export interface Supplier {
  supplier_id: number;
  company_name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  is_active: boolean;
}

export interface Receipt {
  sale_id: number;
  receipt_number: string;
  created_at: string;
  cashier_name: string;
  payment_method: 'CASH' | 'CARD' | 'MOBILE_PAYMENT' | 'BANK_TRANSFER';
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  items: Array<{
    product_id: number;
    name: string;
    sku: string;
    quantity: number;
    unit_price: number;
    subtotal: number;
  }>;
}

function resolveApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_URL?.trim();
  if (!raw) return '/api';
  const withProto = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
  const url = new URL(withProto);
  if (!url.hostname.includes('.') && url.hostname !== 'localhost') {
    url.hostname = `${url.hostname}.onrender.com`;
  }
  const clean = url.toString().replace(/\/+$/, '');
  return clean.endsWith('/api') ? clean : `${clean}/api`;
}

export const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('retailflow_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('retailflow_token');
      localStorage.removeItem('retailflow_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
