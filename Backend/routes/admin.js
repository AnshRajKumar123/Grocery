require('dotenv').config();
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Notification = require('../models/Notification');
const Coupon = require('../models/Coupon');

const JWT_SECRET = process.env.JWT_SECRET || 'KISAN_SUPERMALL_SECRET_KEY_1020';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@kisansupermall.com').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin@1234';
const ADMIN_GATE_KEY = process.env.ADMIN_GATE_KEY || 'KSM#9988@VAULT';

const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { message: 'Too many verification attempts. Please try again after 15 minutes.' }
});

const verifyAdmin = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!token) {
            return res.status(401).json({ message: 'Admin authorization token missing.' });
        }

        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.role !== 'admin') {
            return res.status(403).json({ message: 'Access denied. Admin privileges required.' });
        }

        req.admin = decoded;
        next();
    } catch {
        return res.status(401).json({ message: 'Invalid or expired admin session.' });
    }
};

// ==========================================
// STEP 1: POST /api/admin/verify-gate
// ==========================================
router.post('/verify-gate', adminLoginLimiter, (req, res) => {
    try {
        const { gateKey } = req.body;
        if (!gateKey || String(gateKey).trim() !== ADMIN_GATE_KEY) {
            return res.status(403).json({ message: 'Invalid portal access key.' });
        }

        const gateToken = jwt.sign({ role: 'admin_gate' }, JWT_SECRET, { expiresIn: '15m' });
        res.status(200).json({ verified: true, gateToken });
    } catch (err) {
        console.error('Admin Gate Error:', err);
        res.status(500).json({ message: 'Server error verifying portal key.' });
    }
});

// ==========================================
// STEP 2: POST /api/admin/login
// ==========================================
router.post('/login', adminLoginLimiter, async (req, res) => {
    try {
        const { email, password, gateToken } = req.body;

        if (!gateToken) {
            return res.status(403).json({ message: 'Portal security gate must be unlocked first.' });
        }

        try {
            const decodedGate = jwt.verify(gateToken, JWT_SECRET);
            if (decodedGate.role !== 'admin_gate') {
                return res.status(403).json({ message: 'Invalid security gate token.' });
            }
        } catch {
            return res.status(403).json({ message: 'Security gate session expired. Please re-enter the access key.' });
        }

        if (!email || !password) {
            return res.status(400).json({ message: 'Please enter both admin email and password.' });
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        if (normalizedEmail !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
            return res.status(401).json({ message: 'Invalid admin credentials.' });
        }

        const token = jwt.sign(
            { email: ADMIN_EMAIL, name: 'SuperMall Admin', role: 'admin' },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.status(200).json({
            message: 'Admin login successful',
            token,
            admin: { email: ADMIN_EMAIL, name: 'SuperMall Admin', role: 'admin' }
        });
    } catch (err) {
        console.error('Admin Login Error:', err);
        res.status(500).json({ message: 'Server error during admin login.' });
    }
});

// ==========================================
// GET /api/admin/me
// ==========================================
router.get('/me', verifyAdmin, (req, res) => {
    res.status(200).json({
        admin: { email: req.admin.email, name: req.admin.name || 'SuperMall Admin', role: 'admin' }
    });
});

// ==========================================
// GET /api/admin/dashboard
// ==========================================
router.get('/dashboard', verifyAdmin, async (req, res) => {
    try {
        const [orders, users, dbProductsCount, activeCouponsCount] = await Promise.all([
            Order.find({}).sort({ createdAt: -1 }).lean(),
            User.find({}).select('name email phone createdAt').sort({ createdAt: -1 }).lean(),
            Product.countDocuments({ isDeleted: { $ne: true } }).catch(() => 0),
            Coupon.countDocuments({ isActive: true }).catch(() => 0)
        ]);

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);

        const RETURN_STATUSES = [
            'Return Requested',
            'Exchange Requested',
            'Pickup Delivery Partner',
            'Refund Initiated',
            'Replacement Dispatched'
        ];
        const COMPLETED_RETURN_STATUSES = ['Refund Successful', 'Exchange Completed'];

        const usersByEmail = {};
        for (const u of users) {
            if (u.email) usersByEmail[u.email.toLowerCase()] = u;
        }

        let totalRevenue = 0;
        let todayRevenue = 0;
        let activeOrdersCount = 0;
        let deliveredOrdersCount = 0;
        let cancelledOrdersCount = 0;
        let activeReturnsCount = 0;
        let completedReturnsCount = 0;

        const customerStatsMap = {};
        const weeklyProductStatsMap = {};

        for (const order of orders) {
            const isCancelled = order.status === 'Cancelled';
            const orderTotal = Number(order.total) || 0;
            const createdDate = new Date(order.createdAt);

            if (!isCancelled) {
                totalRevenue += orderTotal;
                if (createdDate >= startOfToday) todayRevenue += orderTotal;

                if (order.userEmail) {
                    const emailKey = order.userEmail.toLowerCase();
                    const profile = usersByEmail[emailKey];
                    if (!customerStatsMap[emailKey]) {
                        customerStatsMap[emailKey] = {
                            email: order.userEmail,
                            name: profile?.name || order.deliveryAddress?.fullName || order.userEmail.split('@')[0],
                            phone: profile?.phone || order.deliveryAddress?.phone || '',
                            totalOrders: 0,
                            totalSpent: 0
                        };
                    }
                    customerStatsMap[emailKey].totalOrders += 1;
                    customerStatsMap[emailKey].totalSpent += orderTotal;
                }

                if (createdDate >= sevenDaysAgo && Array.isArray(order.items)) {
                    for (const item of order.items) {
                        const prodKey = item.id || item.name;
                        if (!prodKey) continue;
                        const qty = Number(item.quantity) || 1;
                        const itemRev = (Number(item.price) || 0) * qty;

                        if (!weeklyProductStatsMap[prodKey]) {
                            weeklyProductStatsMap[prodKey] = {
                                id: item.id || prodKey,
                                name: item.name || 'Product',
                                image: item.image || '',
                                unitPrice: Number(item.price) || 0,
                                unitsSold: 0,
                                revenue: 0,
                                ordersCount: 0
                            };
                        }
                        weeklyProductStatsMap[prodKey].unitsSold += qty;
                        weeklyProductStatsMap[prodKey].revenue += itemRev;
                        weeklyProductStatsMap[prodKey].ordersCount += 1;
                        if (!weeklyProductStatsMap[prodKey].image && item.image) {
                            weeklyProductStatsMap[prodKey].image = item.image;
                        }
                    }
                }
            }

            if (isCancelled) cancelledOrdersCount += 1;
            else if (
                order.status === 'Processing' ||
                order.status === 'Confirmed' ||
                order.status === 'In Transit'
            ) {
                activeOrdersCount += 1;
            } else if (order.status === 'Delivered' || order.status === 'Completed') {
                deliveredOrdersCount += 1;
            } else if (RETURN_STATUSES.includes(order.status)) {
                activeReturnsCount += 1;
            } else if (COMPLETED_RETURN_STATUSES.includes(order.status)) {
                completedReturnsCount += 1;
            }
        }

        const allCustomerStats = Object.values(customerStatsMap);
        const udharEligibleUsers = allCustomerStats.filter((c) => c.totalOrders > 10).length;
        const nonCancelledOrders = orders.length - cancelledOrdersCount;
        const avgOrderValue =
            nonCancelledOrders > 0 ? Math.round(totalRevenue / nonCancelledOrders) : 0;

        const topCustomers = allCustomerStats
            .sort((a, b) => b.totalSpent - a.totalSpent || b.totalOrders - a.totalOrders)
            .slice(0, 5);

        const topWeeklyProducts = Object.values(weeklyProductStatsMap)
            .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
            .slice(0, 5);

        const dailyTrend = [];
        for (let i = 6; i >= 0; i--) {
            const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
            const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
            let dayRev = 0;
            let dayCount = 0;

            for (const o of orders) {
                if (o.status === 'Cancelled') continue;
                const d = new Date(o.createdAt);
                if (d >= dayStart && d < dayEnd) {
                    dayRev += Number(o.total) || 0;
                    dayCount += 1;
                }
            }

            dailyTrend.push({
                label: dayStart.toLocaleDateString('en-IN', { weekday: 'short' }),
                date: dayStart.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
                revenue: dayRev,
                orders: dayCount
            });
        }

        const returnQueue = orders
            .filter(
                (o) =>
                    RETURN_STATUSES.includes(o.status) ||
                    COMPLETED_RETURN_STATUSES.includes(o.status)
            )
            .slice(0, 6);

        res.status(200).json({
            stats: {
                totalRevenue,
                todayRevenue,
                avgOrderValue,
                totalOrders: orders.length,
                activeOrdersCount,
                deliveredOrdersCount,
                cancelledOrdersCount,
                activeReturnsCount,
                completedReturnsCount,
                totalCustomers: users.length,
                udharEligibleUsers,
                dbProductsCount,
                activeCouponsCount
            },
            dailyTrend,
            topWeeklyProducts,
            topCustomers,
            returnQueue
        });
    } catch (err) {
        console.error('Admin Dashboard Error:', err);
        res.status(500).json({ message: 'Failed to load admin dashboard metrics.' });
    }
});

// ==========================================
// ORDERS ROUTES: GET /orders & PUT /orders/:orderId
// ==========================================
router.get('/orders', verifyAdmin, async (req, res) => {
    try {
        const orders = await Order.find({}).sort({ createdAt: -1 }).lean();
        res.status(200).json({ orders });
    } catch (err) {
        console.error('Admin Orders Fetch Error:', err);
        res.status(500).json({ message: 'Failed to fetch orders.' });
    }
});

router.put('/orders/:orderId', verifyAdmin, async (req, res) => {
    try {
        const { orderId } = req.params;
        const {
            returnWindowDays,
            status,
            deliveryEstimate,
            adminNotes,
            cancelReason
        } = req.body;

        const order = await Order.findOne({ orderId: String(orderId) });
        if (!order) {
            return res.status(404).json({ message: 'Order not found.' });
        }

        const prevStatus = order.status;
        const CANCELLABLE_STATUSES = ['Processing', 'Confirmed', 'In Transit'];

        if (returnWindowDays !== undefined) {
            order.returnWindowDays =
                returnWindowDays === null || returnWindowDays === ''
                    ? null
                    : Number(returnWindowDays);
        }

        if (typeof deliveryEstimate === 'string') {
            order.deliveryEstimate = deliveryEstimate;
        }

        if (typeof adminNotes === 'string') {
            order.adminNotes = adminNotes;
        }

        if (typeof status === 'string' && status.trim()) {
            const nextStatus = status.trim();

            if (nextStatus === 'Cancelled' && prevStatus !== 'Cancelled') {
                if (!CANCELLABLE_STATUSES.includes(prevStatus)) {
                    return res.status(400).json({
                        message: `Cannot cancel an order that is already "${prevStatus}".`
                    });
                }

                const finalReason =
                    (cancelReason && String(cancelReason).trim()) ||
                    'Cancelled by Kisan SuperMall Admin';

                order.status = 'Cancelled';
                order.cancelReason = finalReason;

                if (order.userEmail) {
                    await Notification.create({
                        userEmail: order.userEmail,
                        type: 'order_cancelled',
                        title: 'Order Cancelled by Store Admin',
                        message: `Your Order #${order.orderId} was cancelled by Kisan SuperMall. Reason: ${finalReason}`,
                        orderId: String(order.orderId)
                    });
                }
            } else {
                order.status = nextStatus;
                if ((nextStatus === 'Delivered' || nextStatus === 'Completed') && !order.deliveredAt) {
                    order.deliveredAt = new Date();
                }
            }
        }

        await order.save();
        res.status(200).json({ message: 'Order updated successfully', order });
    } catch (err) {
        console.error('Admin Order Update Error:', err);
        res.status(500).json({ message: 'Server error updating order.' });
    }
});

// ==========================================
// PRODUCTS ROUTES: GET / POST / PUT / DELETE
// ==========================================
router.get('/products', verifyAdmin, async (req, res) => {
    try {
        const products = await Product.find({}).sort({ createdAt: -1 }).lean();
        res.status(200).json({ products });
    } catch (err) {
        console.error('Admin Products Fetch Error:', err);
        res.status(500).json({ message: 'Failed to fetch products.' });
    }
});

router.post('/products', verifyAdmin, async (req, res) => {
    try {
        const {
            id,
            section,
            name,
            category,
            price,
            mrp,
            stock = 50,
            unit,
            rating = 4.8,
            images = [],
            returnPolicy = 'both',
            returnWindowDays = 7,
            description
        } = req.body;

        const cleanImages = Array.isArray(images) ? images.filter(Boolean) : [];
        if (cleanImages.length < 3) {
            return res.status(400).json({
                message: 'Please provide at least 3 images for each product.'
            });
        }

        const productId =
            id && String(id).trim()
                ? String(id).trim()
                : `${section || 'prod'}-${Date.now()}`;

        const existing = await Product.findOne({ id: productId });
        if (existing) {
            return res.status(400).json({ message: 'A product with this ID already exists.' });
        }

        const newProduct = new Product({
            id: productId,
            section: section || 'fertilizer',
            name: String(name).trim(),
            category: String(category).trim(),
            price: Number(price),
            mrp: Number(mrp) || Number(price),
            stock: Number(stock) || 0,
            unit: String(unit).trim(),
            rating: Number(rating) || 4.8,
            image: cleanImages[0],
            images: cleanImages,
            returnPolicy: ['exchange', 'return', 'both'].includes(returnPolicy)
                ? returnPolicy
                : 'both',
            returnWindowDays: Math.max(0, Number(returnWindowDays) || 0),
            description: String(description).trim(),
            isDeleted: false
        });

        await newProduct.save();
        res.status(201).json({ message: 'Product added successfully', product: newProduct });
    } catch (err) {
        console.error('Admin Create Product Error:', err);
        res.status(500).json({ message: err.message || 'Failed to create product.' });
    }
});

router.put('/products/:productId', verifyAdmin, async (req, res) => {
    try {
        const { productId } = req.params;
        const {
            section,
            name,
            category,
            price,
            mrp,
            stock,
            unit,
            rating,
            images,
            returnPolicy,
            returnWindowDays,
            description,
            isDeleted
        } = req.body;

        const cleanImages = Array.isArray(images) ? images.filter(Boolean) : [];
        if (cleanImages.length < 3) {
            return res.status(400).json({
                message: 'Please keep at least 3 images on the product.'
            });
        }

        const updated = await Product.findOneAndUpdate(
            { id: String(productId) },
            {
                $set: {
                    section: section || 'fertilizer',
                    name: String(name).trim(),
                    category: String(category).trim(),
                    price: Number(price),
                    mrp: Number(mrp) || Number(price),
                    stock: Number(stock) ?? 0,
                    unit: String(unit).trim(),
                    rating: Number(rating) || 4.8,
                    image: cleanImages[0],
                    images: cleanImages,
                    returnPolicy: ['exchange', 'return', 'both'].includes(returnPolicy)
                        ? returnPolicy
                        : 'both',
                    returnWindowDays: Math.max(0, Number(returnWindowDays) || 0),
                    description: String(description).trim(),
                    isDeleted: Boolean(isDeleted)
                }
            },
            { new: true, upsert: true }
        );

        res.status(200).json({ message: 'Product updated successfully', product: updated });
    } catch (err) {
        console.error('Admin Update Product Error:', err);
        res.status(500).json({ message: err.message || 'Failed to update product.' });
    }
});

router.delete('/products/:productId', verifyAdmin, async (req, res) => {
    try {
        const deleted = await Product.findOneAndDelete({ id: String(req.params.productId) });
        if (!deleted) {
            return res.status(404).json({ message: 'Product not found.' });
        }
        res.status(200).json({ message: 'Product deleted.' });
    } catch (err) {
        console.error('Admin Delete Product Error:', err);
        res.status(500).json({ message: 'Failed to delete product.' });
    }
});

// ==========================================
// CUSTOMERS ROUTES: GET / PUT Udhar / PUT Ban
// ==========================================
router.get('/customers', verifyAdmin, async (req, res) => {
    try {
        const [users, orders, userNotifs] = await Promise.all([
            User.find({}).select('-password').sort({ createdAt: -1 }).lean(),
            Order.find({}).lean(),
            Notification.find({})
                .select('userEmail type createdAt')
                .lean()
        ]);

        const orderAgg = {};
        for (const ord of orders) {
            if (!ord.userEmail) continue;
            const key = ord.userEmail.toLowerCase();
            if (!orderAgg[key]) {
                orderAgg[key] = {
                    validOrders: 0,
                    totalSpent: 0,
                    firstOrderAt: null,
                    lastOrderAt: null
                };
            }
            if (ord.status !== 'Cancelled') {
                orderAgg[key].validOrders += 1;
                orderAgg[key].totalSpent += Number(ord.total) || 0;
            }
            if (ord.createdAt) {
                const ordDate = new Date(ord.createdAt);
                if (!Number.isNaN(ordDate.getTime())) {
                    if (!orderAgg[key].firstOrderAt || ordDate < new Date(orderAgg[key].firstOrderAt)) {
                        orderAgg[key].firstOrderAt = ord.createdAt;
                    }
                    if (!orderAgg[key].lastOrderAt || ordDate > new Date(orderAgg[key].lastOrderAt)) {
                        orderAgg[key].lastOrderAt = ord.createdAt;
                    }
                }
            }
        }

        const notifMap = {};
        const ACTIVITY_TYPES = new Set([
            'login',
            'logout',
            'order_placed',
            'return_requested',
            'exchange_requested'
        ]);

        for (const n of userNotifs) {
            if (!n.userEmail || !n.createdAt) continue;
            const key = n.userEmail.toLowerCase();
            const nDate = new Date(n.createdAt);
            if (Number.isNaN(nDate.getTime())) continue;

            if (!notifMap[key]) {
                notifMap[key] = { firstNotifAt: null, lastActivityNotifAt: null };
            }
            if (!notifMap[key].firstNotifAt || nDate < new Date(notifMap[key].firstNotifAt)) {
                notifMap[key].firstNotifAt = n.createdAt;
            }
            if (
                ACTIVITY_TYPES.has(n.type) &&
                (!notifMap[key].lastActivityNotifAt ||
                    nDate > new Date(notifMap[key].lastActivityNotifAt))
            ) {
                notifMap[key].lastActivityNotifAt = n.createdAt;
            }
        }

        const customers = users.map((u) => {
            const emailKey = (u.email || '').toLowerCase();
            const stats = orderAgg[emailKey] || {
                validOrders: 0,
                totalSpent: 0,
                firstOrderAt: null,
                lastOrderAt: null
            };
            const notifs = notifMap[emailKey] || {
                firstNotifAt: null,
                lastActivityNotifAt: null
            };

            const objectIdDate =
                u._id && typeof u._id.getTimestamp === 'function'
                    ? u._id.getTimestamp()
                    : null;

            // Earliest known timestamp = true account registration date
            const registrationCandidates = [
                u.createdAt,
                objectIdDate,
                stats.firstOrderAt,
                notifs.firstNotifAt
            ]
                .filter(Boolean)
                .map((d) => new Date(d))
                .filter((d) => !Number.isNaN(d.getTime()));

            const trueJoinedDate =
                registrationCandidates.length > 0
                    ? new Date(Math.min(...registrationCandidates.map((d) => d.getTime())))
                    : null;

            // Latest customer-initiated action = true last activity date
            const activityCandidates = [
                u.lastActiveAt,
                stats.lastOrderAt,
                notifs.lastActivityNotifAt
            ]
                .filter(Boolean)
                .map((d) => new Date(d))
                .filter((d) => !Number.isNaN(d.getTime()));

            const latestRealActivity =
                activityCandidates.length > 0
                    ? new Date(Math.max(...activityCandidates.map((d) => d.getTime())))
                    : null;

            const autoUnlocked = stats.validOrders > 10;
            const isUdharUnlocked = Boolean(u.udharEnabled) || autoUnlocked;

            return {
                ...u,
                createdAt: trueJoinedDate,
                lastActiveAt: latestRealActivity,
                validOrders: stats.validOrders,
                totalSpent: stats.totalSpent,
                isUdharUnlocked,
                udharManualEnabled: Boolean(u.udharEnabled),
                isBanned: Boolean(u.isBanned),
                banReason: u.banReason || ''
            };
        });

        res.status(200).json({ customers });
    } catch (err) {
        console.error('Admin Customers Fetch Error:', err);
        res.status(500).json({ message: 'Failed to load customers.' });
    }
});

router.put('/customers/:userId/udhar', verifyAdmin, async (req, res) => {
    try {
        const { enabled } = req.body;
        const nextEnabled = Boolean(enabled);

        const user = await User.findByIdAndUpdate(
            req.params.userId,
            { $set: { udharEnabled: nextEnabled } },
            { new: true }
        );
        if (!user) return res.status(404).json({ message: 'Customer not found.' });

        await Notification.create({
            userEmail: user.email,
            type: 'udhar_updated',
            title: nextEnabled ? 'Udhar (Pay Later) Enabled!' : 'Udhar Credit Disabled',
            message: nextEnabled
                ? 'Store Admin has enabled 15-day Udhar (Pay Later) credit on your account.'
                : 'Store Admin has disabled the Udhar (Pay Later) facility on your account.'
        });

        res.status(200).json({
            message: `Udhar ${nextEnabled ? 'enabled' : 'disabled'} for ${user.name}.`,
            udharEnabled: nextEnabled
        });
    } catch (err) {
        console.error('Toggle Customer Udhar Error:', err);
        res.status(500).json({ message: 'Failed to update Udhar status.' });
    }
});

router.put('/customers/:userId/ban', verifyAdmin, async (req, res) => {
    try {
        const { isBanned, reason = '' } = req.body;
        const nextBanned = Boolean(isBanned);

        if (nextBanned && !String(reason).trim()) {
            return res.status(400).json({ message: 'Please provide a reason for banning this user.' });
        }

        const cleanReason = nextBanned ? String(reason).trim() : '';

        const user = await User.findByIdAndUpdate(
            req.params.userId,
            {
                $set: {
                    isBanned: nextBanned,
                    banReason: cleanReason,
                    bannedAt: nextBanned ? new Date() : null
                }
            },
            { new: true }
        );
        if (!user) return res.status(404).json({ message: 'Customer not found.' });

        await Notification.create({
            userEmail: user.email,
            type: 'account_banned',
            title: nextBanned ? 'Your ID got banned by Admin' : 'Account Access Restored',
            message: nextBanned
                ? `Your ID got banned by Admin. Reason: ${cleanReason}. Ordering and cart actions are disabled.`
                : 'Your Kisan SuperMall account ban has been lifted by Admin. You can place orders again.'
        });

        res.status(200).json({
            message: nextBanned
                ? `${user.name} has been banned and notified.`
                : `${user.name}'s account has been unbanned.`,
            isBanned: nextBanned,
            banReason: cleanReason
        });
    } catch (err) {
        console.error('Ban Customer Error:', err);
        res.status(500).json({ message: 'Failed to update user ban status.' });
    }
});

// ==========================================
// COUPONS ROUTES: GET / POST / PATCH / DELETE
// ==========================================
router.get('/coupons', verifyAdmin, async (req, res) => {
    try {
        const [coupons, couponNotifications] = await Promise.all([
            Coupon.find({}).sort({ createdAt: -1 }).lean(),
            Notification.find({
                type: { $in: ['admin_coupon', 'welcome_coupon', 'milestone_coupon'] }
            })
                .sort({ createdAt: -1 })
                .limit(30)
                .lean()
        ]);

        res.status(200).json({ coupons, couponNotifications });
    } catch (err) {
        console.error('Admin Coupons Fetch Error:', err);
        res.status(500).json({ message: 'Failed to fetch coupons.' });
    }
});

router.post('/coupons', verifyAdmin, async (req, res) => {
    try {
        const {
            code,
            discountPercent,
            title,
            description,
            minOrderAmount = 0,
            targetType = 'all',
            targetEmail = '',
            notifyCustomers = true
        } = req.body;

        const cleanCode = String(code || '').trim().toUpperCase();
        const pct = Number(discountPercent);

        if (!cleanCode || !pct || pct < 1 || pct > 90 || !title || !description) {
            return res.status(400).json({
                message: 'Please provide code, discount (1–90%), title, and description.'
            });
        }

        const existing = await Coupon.findOne({ code: cleanCode });
        if (existing) {
            return res.status(400).json({ message: `Coupon code "${cleanCode}" already exists.` });
        }

        let recipientEmails = [];
        if (targetType === 'specific') {
            if (!targetEmail || !String(targetEmail).trim()) {
                return res.status(400).json({ message: 'Please enter a customer email.' });
            }
            recipientEmails = [String(targetEmail).trim().toLowerCase()];
        } else {
            const allUsers = await User.find({}).select('email').lean();
            recipientEmails = allUsers.map((u) => u.email).filter(Boolean);
        }

        const newCoupon = new Coupon({
            code: cleanCode,
            discountPercent: pct,
            title: String(title).trim(),
            description: String(description).trim(),
            minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
            targetType: targetType === 'specific' ? 'specific' : 'all',
            targetEmail: targetType === 'specific' ? String(targetEmail).trim().toLowerCase() : '',
            isActive: true,
            sentToCount: notifyCustomers ? recipientEmails.length : 0
        });

        await newCoupon.save();

        if (notifyCustomers && recipientEmails.length > 0) {
            const notifDocs = recipientEmails.map((email) => ({
                userEmail: email,
                type: 'admin_coupon',
                title: newCoupon.title,
                message: `${newCoupon.description}${
                    newCoupon.minOrderAmount > 0 ? ` (Min order ₹${newCoupon.minOrderAmount})` : ''
                }`,
                coupon: {
                    code: newCoupon.code,
                    discountPercent: newCoupon.discountPercent,
                    label: `${newCoupon.discountPercent}% OFF · Special Coupon`,
                    minOrderAmount: newCoupon.minOrderAmount
                }
            }));

            await Notification.insertMany(notifDocs);
        }

        res.status(201).json({
            message: notifyCustomers
                ? `Coupon ${cleanCode} created and sent to ${recipientEmails.length} customer Notification Center(s)!`
                : `Coupon ${cleanCode} created.`,
            coupon: newCoupon
        });
    } catch (err) {
        console.error('Admin Create Coupon Error:', err);
        res.status(500).json({ message: 'Failed to create coupon.' });
    }
});

router.patch('/coupons/:id/toggle', verifyAdmin, async (req, res) => {
    try {
        const coupon = await Coupon.findById(req.params.id);
        if (!coupon) return res.status(404).json({ message: 'Coupon not found.' });
        coupon.isActive = !coupon.isActive;
        await coupon.save();
        res.status(200).json({ coupon });
    } catch (err) {
        res.status(500).json({ message: 'Failed to toggle coupon.' });
    }
});

router.delete('/coupons/:id', verifyAdmin, async (req, res) => {
    try {
        const deleted = await Coupon.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json({ message: 'Coupon not found.' });
        res.status(200).json({ message: 'Coupon deleted.' });
    } catch (err) {
        res.status(500).json({ message: 'Failed to delete coupon.' });
    }
});

module.exports = router;