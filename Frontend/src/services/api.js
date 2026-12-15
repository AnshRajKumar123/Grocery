import {
    fetchWithCache,
    setCachedData,
    invalidateCache,
    clearAllCache
} from './cache';

const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5001/api').replace(/\/$/, '');

const getAuthHeaders = () => {
    const token = localStorage.getItem('ksm_token');
    return {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
};

const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });

export const apiService = {
    login: async (email, password) => {
        const res = await fetch(`${BASE_URL}/auth/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (res.ok && data.user) {
            clearAllCache();
            setCachedData('user:me', { ok: true, status: 200, data: { user: data.user } });
        }
        return { ok: res.ok, status: res.status, data };
    },

    logout: async (email) => {
        clearAllCache();
        const res = await fetch(`${BASE_URL}/auth/logout`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email })
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    getMe: async (options = {}) => {
        return fetchWithCache(
            'user:me',
            async () => {
                const res = await fetch(`${BASE_URL}/auth/me`, { method: 'GET', headers: getAuthHeaders() });
                return { ok: res.ok, status: res.status, data: await res.json() };
            },
            { freshTtlMs: 2 * 60 * 1000, maxTtlMs: 10 * 60 * 1000, ...options }
        );
    },

    sendRegisterOtp: async (email) => {
        const res = await fetch(`${BASE_URL}/auth/send-register-otp`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email })
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    register: async (userData) => {
        const res = await fetch(`${BASE_URL}/auth/register`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(userData)
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    updateProfile: async (userData) => {
        const res = await fetch(`${BASE_URL}/auth/profile`, {
            method: 'PUT', headers: getAuthHeaders(), body: JSON.stringify(userData)
        });
        const data = await res.json();
        if (res.ok && data.user) {
            setCachedData('user:me', { ok: true, status: 200, data: { user: data.user } });
        }
        return { ok: res.ok, status: res.status, data };
    },

    deleteAccount: async (email) => {
        const res = await fetch(`${BASE_URL}/auth/account`, {
            method: 'DELETE', headers: getAuthHeaders(), body: JSON.stringify({ email })
        });
        if (res.ok) clearAllCache();
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    uploadImage: async (fileOrDataUrl, folder = 'kisan-supermall') => {
        const imagePayload =
            typeof fileOrDataUrl === 'string'
                ? fileOrDataUrl
                : await fileToBase64(fileOrDataUrl);

        const res = await fetch(`${BASE_URL}/auth/upload-image`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ image: imagePayload, folder })
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    // ==========================================
    // STOREFRONT PRODUCTS SYNC (CACHED)
    // ==========================================
    getStoreProducts: async (options = {}) => {
        return fetchWithCache(
            'store:products',
            async () => {
                const res = await fetch(`${BASE_URL}/auth/products`, {
                    method: 'GET'
                });
                return { ok: res.ok, status: res.status, data: await res.json() };
            },
            { freshTtlMs: 15 * 1000, maxTtlMs: 2 * 60 * 1000, ...options }
        );
    },

    // ==========================================
    // NOTIFICATION CENTER METHODS (CACHED)
    // ==========================================
    getNotifications: async (email, options = {}) => {
        return fetchWithCache(
            `notifications:${email}`,
            async () => {
                const res = await fetch(`${BASE_URL}/auth/notifications/${encodeURIComponent(email)}`, {
                    method: 'GET',
                    headers: getAuthHeaders()
                });
                return { ok: res.ok, status: res.status, data: await res.json() };
            },
            { freshTtlMs: 45 * 1000, maxTtlMs: 5 * 60 * 1000, ...options }
        );
    },

    markAllNotificationsRead: async (email) => {
        const res = await fetch(`${BASE_URL}/auth/notifications/${encodeURIComponent(email)}/read-all`, {
            method: 'PUT',
            headers: getAuthHeaders()
        });
        if (res.ok) invalidateCache(`notifications:${email}`);
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    clearActivityNotifications: async (email) => {
        const res = await fetch(`${BASE_URL}/auth/notifications/${encodeURIComponent(email)}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
        });
        if (res.ok) invalidateCache(`notifications:${email}`);
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    // ==========================================
    // ORDERS, RETURN / EXCHANGE & ADMIN OVERRIDE METHODS
    // ==========================================
    createOrder: async (orderData) => {
        const res = await fetch(`${BASE_URL}/auth/orders`, {
            method: 'POST', headers: getAuthHeaders(), body: JSON.stringify(orderData)
        });
        if (res.ok && orderData?.userEmail) {
            invalidateCache(`orders:${orderData.userEmail}`);
            invalidateCache(`notifications:${orderData.userEmail}`);
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    requestReturnOrExchange: async (orderId, payload) => {
        const res = await fetch(`${BASE_URL}/auth/orders/${orderId}/return-exchange`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            invalidateCache('orders:');
            invalidateCache(`track:${orderId}`);
            invalidateCache('notifications:');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    updateOrderAdmin: async (orderId, updates) => {
        const res = await fetch(`${BASE_URL}/auth/orders/${orderId}/admin-update`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(updates)
        });
        if (res.ok) {
            invalidateCache('orders:');
            invalidateCache(`track:${orderId}`);
            invalidateCache('notifications:');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    getOrders: async (email, options = {}) => {
        return fetchWithCache(
            `orders:${email}`,
            async () => {
                const res = await fetch(`${BASE_URL}/auth/orders/${email}`, { method: 'GET', headers: getAuthHeaders() });
                return { ok: res.ok, status: res.status, data: await res.json() };
            },
            { freshTtlMs: 45 * 1000, maxTtlMs: 5 * 60 * 1000, ...options }
        );
    },

    cancelOrder: async (orderId, reason) => {
        const res = await fetch(`${BASE_URL}/auth/orders/${orderId}/cancel`, {
            method: 'PUT', headers: getAuthHeaders(), body: JSON.stringify({ reason })
        });
        if (res.ok) {
            invalidateCache('orders:');
            invalidateCache(`track:${orderId}`);
            invalidateCache('notifications:');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    trackSingleOrder: async (orderId, options = {}) => {
        return fetchWithCache(
            `track:${orderId}`,
            async () => {
                const res = await fetch(`${BASE_URL}/auth/orders/track/${orderId}`, { method: 'GET', headers: getAuthHeaders() });
                return { ok: res.ok, status: res.status, data: await res.json() };
            },
            { freshTtlMs: 25 * 1000, maxTtlMs: 2 * 60 * 1000, ...options }
        );
    },

    confirmCodOrder: async (orderId) => {
        const res = await fetch(`${BASE_URL}/auth/orders/${orderId}/confirm-cod`, { method: 'PUT', headers: getAuthHeaders() });
        if (res.ok) {
            invalidateCache('orders:');
            invalidateCache(`track:${orderId}`);
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    // ==========================================
    // WISHLIST METHODS (CACHED)
    // ==========================================
    getWishlist: async (email, options = {}) => {
        return fetchWithCache(
            `wishlist:${email}`,
            async () => {
                const res = await fetch(`${BASE_URL}/auth/wishlist/${email}`, { method: 'GET', headers: getAuthHeaders() });
                return { ok: res.ok, status: res.status, data: await res.json() };
            },
            { freshTtlMs: 2 * 60 * 1000, maxTtlMs: 10 * 60 * 1000, ...options }
        );
    },

    syncWishlist: async (userEmail, items) => {
        setCachedData(`wishlist:${userEmail}`, {
            ok: true,
            status: 200,
            data: { wishlist: items }
        });
        const res = await fetch(`${BASE_URL}/auth/wishlist`, {
            method: 'POST', headers: getAuthHeaders(), body: JSON.stringify({ userEmail, items })
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    // ==========================================
    // RAZORPAY API METHODS
    // ==========================================
    createRazorpayOrder: async (amount) => {
        const res = await fetch(`${BASE_URL}/auth/razorpay/create-order`, {
            method: 'POST', headers: getAuthHeaders(), body: JSON.stringify({ amount })
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    verifyRazorpayPayment: async (paymentData) => {
        const res = await fetch(`${BASE_URL}/auth/razorpay/verify-payment`, {
            method: 'POST', headers: getAuthHeaders(), body: JSON.stringify(paymentData)
        });
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

    payUdharOrder: async (orderId, payload) => {
        const res = await fetch(`${BASE_URL}/auth/orders/${encodeURIComponent(orderId)}/pay-udhar`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
        });
        if (res.ok) {
            invalidateCache('orders:');
            invalidateCache(`track:${orderId}`);
            invalidateCache('notifications:');
        }
        return { ok: res.ok, status: res.status, data: await res.json() };
    },

};