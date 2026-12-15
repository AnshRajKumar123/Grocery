import { invalidateCache } from './cache';

const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5001/api').replace(/\/$/, '');

export const ADMIN_TOKEN_KEY = 'ksm_admin_token';
export const ADMIN_BASE_PATH = (import.meta.env.VITE_ADMIN_ROUTE || '/ksm-vault-portal').replace(/\/$/, '');

const getAdminHeaders = () => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
};

export const adminApiService = {
    verifyGate: async (gateKey) => {
        const res = await fetch(`${BASE_URL}/admin/verify-gate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gateKey })
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    login: async (email, password, gateToken) => {
        const res = await fetch(`${BASE_URL}/admin/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, gateToken })
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    getMe: async () => {
        const res = await fetch(`${BASE_URL}/admin/me`, {
            method: 'GET',
            headers: getAdminHeaders()
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    getDashboard: async () => {
        const res = await fetch(`${BASE_URL}/admin/dashboard`, {
            method: 'GET',
            headers: getAdminHeaders()
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    // Orders
    getOrders: async () => {
        const res = await fetch(`${BASE_URL}/admin/orders`, {
            method: 'GET',
            headers: getAdminHeaders()
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    updateOrderAdmin: async (orderId, updates) => {
        const res = await fetch(`${BASE_URL}/admin/orders/${encodeURIComponent(orderId)}`, {
            method: 'PUT',
            headers: getAdminHeaders(),
            body: JSON.stringify(updates)
        });
        if (res.ok) {
            invalidateCache('orders:');
            invalidateCache(`track:${orderId}`);
            invalidateCache('notifications:');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    // Products
    getProducts: async () => {
        const res = await fetch(`${BASE_URL}/admin/products`, {
            method: 'GET',
            headers: getAdminHeaders()
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    createProduct: async (productData) => {
        const res = await fetch(`${BASE_URL}/admin/products`, {
            method: 'POST',
            headers: getAdminHeaders(),
            body: JSON.stringify(productData)
        });
        if (res.ok) {
            invalidateCache('store:products');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    updateProduct: async (productId, productData) => {
        const res = await fetch(`${BASE_URL}/admin/products/${encodeURIComponent(productId)}`, {
            method: 'PUT',
            headers: getAdminHeaders(),
            body: JSON.stringify(productData)
        });
        if (res.ok) {
            invalidateCache('store:products');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    deleteProduct: async (productId) => {
        const res = await fetch(`${BASE_URL}/admin/products/${encodeURIComponent(productId)}`, {
            method: 'DELETE',
            headers: getAdminHeaders()
        });
        if (res.ok) {
            invalidateCache('store:products');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    // Customers
    getCustomers: async () => {
        const res = await fetch(`${BASE_URL}/admin/customers`, {
            method: 'GET',
            headers: getAdminHeaders()
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    // Coupons
    getCoupons: async () => {
        const res = await fetch(`${BASE_URL}/admin/coupons`, {
            method: 'GET',
            headers: getAdminHeaders()
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    createCoupon: async (couponData) => {
        const res = await fetch(`${BASE_URL}/admin/coupons`, {
            method: 'POST',
            headers: getAdminHeaders(),
            body: JSON.stringify(couponData)
        });
        if (res.ok) {
            invalidateCache('notifications:');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    toggleCouponStatus: async (couponId) => {
        const res = await fetch(`${BASE_URL}/admin/coupons/${encodeURIComponent(couponId)}/toggle`, {
            method: 'PATCH',
            headers: getAdminHeaders()
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    deleteCoupon: async (couponId) => {
        const res = await fetch(`${BASE_URL}/admin/coupons/${encodeURIComponent(couponId)}`, {
            method: 'DELETE',
            headers: getAdminHeaders()
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    setCustomerUdhar: async (userId, enabled) => {
        const res = await fetch(`${BASE_URL}/admin/customers/${encodeURIComponent(userId)}/udhar`, {
            method: 'PUT',
            headers: getAdminHeaders(),
            body: JSON.stringify({ enabled })
        });
        if (res.ok) invalidateCache('notifications:');
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    setCustomerBan: async (userId, isBanned, reason = '') => {
        const res = await fetch(`${BASE_URL}/admin/customers/${encodeURIComponent(userId)}/ban`, {
            method: 'PUT',
            headers: getAdminHeaders(),
            body: JSON.stringify({ isBanned, reason })
        });
        if (res.ok) invalidateCache('notifications:');
        return { ok: res.ok, status: res.status, data: await res.json() };
    },
};