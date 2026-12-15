require('dotenv').config();
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Wishlist = require('../models/Wishlist');
const Notification = require('../models/Notification');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const Razorpay = require('razorpay');
const crypto = require('crypto');

const JWT_SECRET = process.env.JWT_SECRET || "KISAN_SUPERMALL_SECRET_KEY_1020";
const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
const MAX_LOGIN_ATTEMPTS = 5;
const DEFAULT_RETURN_WINDOW_DAYS = 7;

const WEBSITE_LOGO_URL =
    process.env.CLOUDINARY_LOGO_URL ||
    "https://res.cloudinary.com/demo/image/upload/v1/WebsiteLogo.png";

const MILESTONE_REWARDS = [
    {
        milestone: 15,
        code: 'KISAN15',
        discountPercent: 15,
        label: '15% OFF · 15 Orders Milestone',
        title: '15 Orders Milestone Unlocked!',
        message: 'Amazing! You have completed 15 orders with Kisan SuperMall. Enjoy 15% OFF on your next order.'
    },
    {
        milestone: 25,
        code: 'SUPER25',
        discountPercent: 25,
        label: '25% OFF · 25 Orders Silver Reward',
        title: '25 Orders Silver Reward Unlocked!',
        message: 'You reached 25 orders! Use your exclusive Silver Member coupon code for 25% OFF.'
    },
    {
        milestone: 50,
        code: 'VIP50',
        discountPercent: 30,
        label: '30% OFF · 50 Orders Gold VIP Reward',
        title: '50 Orders Gold VIP Reward!',
        message: 'You are a Kisan SuperMall Gold VIP with 50 orders! Claim 30% OFF with your VIP coupon.'
    }
];

const RETURN_FLOW_STATUSES = [
    'Return Requested',
    'Pickup Delivery Partner',
    'Refund Initiated',
    'Refund Successful'
];

const EXCHANGE_FLOW_STATUSES = [
    'Exchange Requested',
    'Pickup Delivery Partner',
    'Replacement Dispatched',
    'Exchange Completed'
];

// Rate Limiter for Login (5 attempts per 15 minutes per IP)
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: MAX_LOGIN_ATTEMPTS,
    message: { message: "Too many login attempts. Please try again after 15 minutes." }
});

// Mail Transporter Setup
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Razorpay Instance
const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
});

const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

// ==========================================
// Helpers: Delivery Timestamp & 7-Day Window Calculation
// ==========================================
const getOrderDeliveredAt = (order) => {
    if (order?.deliveredAt) {
        const d = new Date(order.deliveredAt);
        if (!isNaN(d.getTime())) return d;
    }

    const createdAt = new Date(order.createdAt);
    if (order.deliveryType === 'Schedule' && order.scheduledDate && order.scheduledTime) {
        const target = new Date(`${order.scheduledDate}T${order.scheduledTime}`);
        if (!isNaN(target.getTime())) return target;
    }

    const totalDuration = order.deliveryType === 'Fast' ? 25 : 35;
    return new Date(createdAt.getTime() + totalDuration * 60000);
};

const getOrderReturnDeadline = (order) => {
    const deliveredAt = getOrderDeliveredAt(order);
    let windowDays = DEFAULT_RETURN_WINDOW_DAYS;

    if (typeof order.returnWindowDays === 'number' && !isNaN(order.returnWindowDays)) {
        windowDays = order.returnWindowDays;
    } else if (Array.isArray(order.items) && order.items.length > 0) {
        const itemDays = order.items.map((item) =>
            typeof item.returnWindowDays === 'number' && !isNaN(item.returnWindowDays)
                ? item.returnWindowDays
                : DEFAULT_RETURN_WINDOW_DAYS
        );
        windowDays = Math.max(...itemDays);
    }

    const deadline = new Date(deliveredAt.getTime() + windowDays * 24 * 60 * 60 * 1000);
    return { deliveredAt, windowDays, deadline };
};

// ==========================================
// Helper: Compute & Persist Real-Time Order + Return/Exchange Status in MongoDB
// ==========================================
const computeLiveOrderStatus = (order, now = new Date()) => {
    if (!order) return 'Processing';
    if (order.status === 'Cancelled') return 'Cancelled';

    // 1. Post-Delivery Return / Exchange Pipeline
    const reqType = order.returnRequest?.type;
    if (
        reqType === 'return' ||
        RETURN_FLOW_STATUSES.includes(order.status)
    ) {
        if (order.status === 'Refund Successful') return 'Refund Successful';
        const requestedAt = order.returnRequest?.requestedAt
            ? new Date(order.returnRequest.requestedAt)
            : now;
        const elapsedMins = (now - requestedAt) / 60000;

        if (elapsedMins >= 25) return 'Refund Successful';
        if (elapsedMins >= 15) return 'Refund Initiated';
        if (elapsedMins >= 5) return 'Pickup Delivery Partner';
        return 'Return Requested';
    }

    if (
        reqType === 'exchange' ||
        EXCHANGE_FLOW_STATUSES.includes(order.status)
    ) {
        if (order.status === 'Exchange Completed') return 'Exchange Completed';
        const requestedAt = order.returnRequest?.requestedAt
            ? new Date(order.returnRequest.requestedAt)
            : now;
        const elapsedMins = (now - requestedAt) / 60000;

        if (elapsedMins >= 25) return 'Exchange Completed';
        if (elapsedMins >= 15) return 'Replacement Dispatched';
        if (elapsedMins >= 5) return 'Pickup Delivery Partner';
        return 'Exchange Requested';
    }

    // 2. Standard Delivery Pipeline
    if (order.status === 'Delivered' || order.status === 'Completed') {
        return order.status;
    }

    const createdAt = new Date(order.createdAt);
    const elapsedMins = (now - createdAt) / 60000;

    if (order.deliveryType === 'Schedule' && order.scheduledDate && order.scheduledTime) {
        const scheduledTarget = new Date(`${order.scheduledDate}T${order.scheduledTime}`);
        if (!isNaN(scheduledTarget.getTime())) {
            const minsToTarget = (scheduledTarget - now) / 60000;
            if (minsToTarget <= 0) return 'Delivered';
            if (minsToTarget <= 60) return 'In Transit';
            return 'Processing';
        }
    }

    const totalDuration = order.deliveryType === 'Fast' ? 25 : 35;
    if (elapsedMins >= totalDuration) return 'Delivered';
    if (elapsedMins >= 5) return 'In Transit';
    return 'Processing';
};

const syncOrderStatusesInDB = async (orders) => {
    if (!Array.isArray(orders) || orders.length === 0) return orders;

    const now = new Date();
    const bulkOps = [];

    for (const order of orders) {
        const nextStatus = computeLiveOrderStatus(order, now);
        const needsDeliveredTimestamp =
            (nextStatus === 'Delivered' || nextStatus === 'Completed') && !order.deliveredAt;

        if (nextStatus !== order.status || needsDeliveredTimestamp) {
            const updateFields = { status: nextStatus };
            order.status = nextStatus;

            if (needsDeliveredTimestamp) {
                const resolvedDeliveredAt = getOrderDeliveredAt(order);
                order.deliveredAt = resolvedDeliveredAt;
                updateFields.deliveredAt = resolvedDeliveredAt;
            }

            bulkOps.push({
                updateOne: {
                    filter: { _id: order._id },
                    update: { $set: updateFields }
                }
            });
        }
    }

    if (bulkOps.length > 0) {
        try {
            await Order.bulkWrite(bulkOps);
        } catch (err) {
            console.error('Bulk order status sync error:', err);
        }
    }

    return orders;
};

// ==========================================
// Helper: Sync Arrived Orders, Return/Refund Alerts, Udhar & Milestones
// ==========================================
const syncUserNotifications = async (userEmail) => {
    if (!userEmail) return;
    try {
        const validOrders = await Order.find({
            userEmail,
            status: { $ne: 'Cancelled' }
        }).sort({ createdAt: 1 });

        await syncOrderStatusesInDB(validOrders);

        for (const order of validOrders) {
            const hasArrived =
                order.status === 'Delivered' ||
                order.status === 'Completed' ||
                RETURN_FLOW_STATUSES.includes(order.status) ||
                EXCHANGE_FLOW_STATUSES.includes(order.status);

            if (hasArrived) {
                const arrivedAt = getOrderDeliveredAt(order);

                const existingArrived = await Notification.findOne({
                    userEmail,
                    type: 'order_arrived',
                    orderId: String(order.orderId)
                });

                if (!existingArrived) {
                    await Notification.create({
                        userEmail,
                        type: 'order_arrived',
                        title: 'Order Arrived!',
                        message: `Order #${order.orderId} has arrived at your doorstep. Thank you for shopping with us!`,
                        orderId: String(order.orderId),
                        createdAt: arrivedAt
                    });
                }
            }

            if (order.status === 'Refund Initiated' || order.status === 'Refund Successful') {
                const existingInitiated = await Notification.findOne({
                    userEmail,
                    type: 'refund_initiated',
                    orderId: String(order.orderId)
                });
                if (!existingInitiated) {
                    const amt = order.returnRequest?.refundAmount || order.total;
                    await Notification.create({
                        userEmail,
                        type: 'refund_initiated',
                        title: 'Refund Initiated',
                        message: `Pickup completed for Order #${order.orderId}. Refund of ₹${amt} has been initiated.`,
                        orderId: String(order.orderId)
                    });
                }
            }

            if (order.status === 'Refund Successful') {
                const existingSuccess = await Notification.findOne({
                    userEmail,
                    type: 'refund_successful',
                    orderId: String(order.orderId)
                });
                if (!existingSuccess) {
                    const amt = order.returnRequest?.refundAmount || order.total;
                    await Notification.create({
                        userEmail,
                        type: 'refund_successful',
                        title: 'Refund Successful!',
                        message: `₹${amt} for returned Order #${order.orderId} has been credited successfully.`,
                        orderId: String(order.orderId)
                    });
                }
            }

            if (order.status === 'Exchange Completed') {
                const existingExchangeDone = await Notification.findOne({
                    userEmail,
                    type: 'exchange_completed',
                    orderId: String(order.orderId)
                });
                if (!existingExchangeDone) {
                    await Notification.create({
                        userEmail,
                        type: 'exchange_completed',
                        title: 'Exchange Completed!',
                        message: `Your replacement item for Order #${order.orderId} has been delivered.`,
                        orderId: String(order.orderId)
                    });
                }
            }
        }

        const totalValidOrders = validOrders.length;

        if (totalValidOrders > 10) {
            const existingUdhar = await Notification.findOne({
                userEmail,
                type: 'udhar_unlocked'
            });
            if (!existingUdhar) {
                await Notification.create({
                    userEmail,
                    type: 'udhar_unlocked',
                    title: 'Udhar (Pay Later) Unlocked!',
                    message: 'Congratulations! You have completed more than 10 orders. You can now use 15-day Udhar credit at checkout.'
                });
            }
        }

        for (const reward of MILESTONE_REWARDS) {
            if (totalValidOrders >= reward.milestone) {
                const existingMilestone = await Notification.findOne({
                    userEmail,
                    type: 'milestone_coupon',
                    'coupon.milestone': reward.milestone
                });
                if (!existingMilestone) {
                    await Notification.create({
                        userEmail,
                        type: 'milestone_coupon',
                        title: reward.title,
                        message: reward.message,
                        coupon: {
                            code: reward.code,
                            discountPercent: reward.discountPercent,
                            label: reward.label,
                            milestone: reward.milestone
                        }
                    });
                }
            }
        }
    } catch (err) {
        console.error('Notification sync error:', err);
    }
};

// ==========================================
// Helper: Schedule 5-Minute Arrival Reminder
// ==========================================
const scheduleFiveMinReminder = ({ userEmail, orderId, deliveryType, scheduledDate, scheduledTime, trackUrl }) => {
    if (process.env.VERCEL) return;

    let delayMs = 30 * 60 * 1000;

    if (deliveryType === 'Fast') {
        delayMs = 20 * 60 * 1000;
    } else if (deliveryType === 'Schedule' && scheduledDate && scheduledTime) {
        const targetTime = new Date(`${scheduledDate}T${scheduledTime}`).getTime();
        if (!isNaN(targetTime)) {
            delayMs = targetTime - Date.now() - (5 * 60 * 1000);
        }
    }

    if (delayMs <= 0 || delayMs > 2147483647) return;

    setTimeout(async () => {
        try {
            const latestOrder = await Order.findOne({ orderId: String(orderId) });
            if (!latestOrder || latestOrder.status === 'Cancelled' || latestOrder.status === 'Delivered') {
                return;
            }

            const reminderHtml = `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; padding: 20px;">
                <div style="background-color: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                    <div style="background-color: #0f172a; padding: 28px 20px; text-align: center;">
                        <img src="${WEBSITE_LOGO_URL}" alt="Kisan SuperMall Logo" style="width: 60px; height: 60px; border-radius: 12px; object-fit: cover; margin-bottom: 12px;" />
                        <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 900;">Arriving in 5 Minutes!</h1>
                        <p style="color: #4ade80; margin: 8px 0 0; font-size: 14px; font-weight: 700;">Your Kisan SuperMall order is almost at your doorstep</p>
                    </div>

                    <div style="padding: 30px 24px; text-align: center;">
                        <p style="margin: 0 0 8px; font-size: 13px; color: #64748b; text-transform: uppercase; font-weight: 700;">Order ID</p>
                        <h2 style="margin: 0 0 16px; font-size: 22px; color: #0f172a; font-weight: 800;">#${orderId}</h2>

                        <p style="font-size: 15px; color: #334155; line-height: 1.6; margin: 0 0 26px;">
                            Our delivery partner is just <strong>5 minutes away</strong> from your delivery address. Please keep your phone handy!
                        </p>

                        <a href="${trackUrl}" target="_blank" style="display: inline-block; background-color: #16a34a; color: #ffffff; text-decoration: none; font-weight: 800; font-size: 15px; padding: 14px 28px; border-radius: 12px;">
                            Track Your Order Live
                        </a>
                    </div>
                </div>
            </div>`;

            await transporter.sendMail({
                from: `Kisan SuperMall <${process.env.EMAIL_USER}>`,
                to: userEmail,
                subject: `Arriving in 5 Mins! Order #${orderId} - Kisan SuperMall`,
                html: reminderHtml
            });
        } catch (err) {
            console.error('5-min reminder job error:', err);
        }
    }, delayMs);
};

// ==========================================
// Cloudinary Image Upload Route
// ==========================================
router.post('/upload-image', async (req, res) => {
    try {
        const { image, folder = 'kisan-supermall' } = req.body;
        if (!image) {
            return res.status(400).json({ message: 'No image data provided' });
        }

        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
        const apiKey = process.env.CLOUDINARY_API_KEY;
        const apiSecret = process.env.CLOUDINARY_API_SECRET;

        if (!cloudName || !apiKey || !apiSecret) {
            return res.status(500).json({ message: 'Cloudinary credentials are not configured on the server.' });
        }

        const timestamp = Math.round(Date.now() / 1000);
        const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
        const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex');

        const cloudRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file: image,
                api_key: apiKey,
                timestamp,
                folder,
                signature
            })
        });

        const data = await cloudRes.json();
        if (!cloudRes.ok) {
            return res.status(cloudRes.status).json({
                message: data.error?.message || 'Cloudinary upload failed'
            });
        }

        res.status(200).json({
            url: data.secure_url,
            publicId: data.public_id
        });
    } catch (err) {
        console.error('Cloudinary Upload Error:', err);
        res.status(500).json({ message: 'Server error uploading image to Cloudinary' });
    }
});

// ==========================================
// OTP Verification & Registration Routes
// ==========================================
router.post('/send-register-otp', async (req, res) => {
    try {
        const { email } = req.body;
        const user = await User.findOne({ email });
        if (user) return res.status(400).json({ message: 'User already exists' });

        const otp = generateOTP();

        const htmlTemplate = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; padding: 30px; border-radius: 12px; border: 1px solid #e2e8f0;">
            <div style="text-align: center; margin-bottom: 25px;">
                <img src="${WEBSITE_LOGO_URL}" alt="Kisan SuperMall Logo" style="width: 72px; height: 72px; border-radius: 14px; object-fit: cover; margin-bottom: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.05);" />
                <h1 style="color: #0f172a; margin: 0 0 5px; font-size: 24px; font-weight: 800;">Kisan SuperMall</h1>
            </div>
            <div style="background-color: #ffffff; padding: 40px 30px; border-radius: 16px; text-align: center;">
                <h2 style="color: #0f172a; margin-top: 0;">Verify Your Email</h2>
                <div style="margin: 30px 0;"><span style="font-size: 36px; font-weight: 800; color: #16a34a; letter-spacing: 8px; background: #f0fdf4; padding: 15px 25px; border-radius: 10px; border: 1px solid #bbf7d0;">${otp}</span></div>
            </div>
        </div>`;

        await transporter.sendMail({
            from: `Kisan SuperMall <${process.env.EMAIL_USER}>`,
            to: email,
            subject: 'Registration Verification Code',
            html: htmlTemplate
        });

        res.json({ message: 'OTP sent', otp });
    } catch (err) {
        console.error('OTP Email Error:', err);
        res.status(500).json({ message: 'Error sending email' });
    }
});

router.post('/register', async (req, res) => {
    try {
        const { name, email, phone, password } = req.body;
        if (!/^\d{10}$/.test(String(phone || ""))) {
            return res.status(400).json({ message: 'Mobile number must be exactly 10 digits.' });
        }
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        const user = new User({
            name,
            email,
            phone,
            password: hashedPassword,
            lastActiveAt: new Date()
        });
        await user.save();

        await Notification.create({
            userEmail: email,
            type: 'welcome_coupon',
            title: 'First Order Gift: 15% OFF!',
            message: `Welcome ${name}! Copy your first-order coupon code below and apply it at checkout.`,
            coupon: {
                code: 'WELCOME15',
                discountPercent: 15,
                label: '15% OFF · First Order Reward',
                milestone: 1
            }
        });

        res.status(201).json({ message: 'Registration successful' });
    } catch (err) {
        res.status(500).json({ message: 'Server error' });
    }
});

router.post('/login', loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user) return res.status(400).json({ message: 'Invalid credentials' });

        if (user.lockUntil && user.lockUntil > Date.now()) {
            const remainingMins = Math.ceil((user.lockUntil - Date.now()) / 60000);
            return res.status(403).json({
                message: `Account locked due to too many failed attempts. Try again in ${remainingMins} minute(s).`
            });
        }

        if (user.lockUntil && user.lockUntil <= Date.now()) {
            user.loginAttempts = 0;
            user.lockUntil = undefined;
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            user.loginAttempts = (user.loginAttempts || 0) + 1;

            if (user.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
                user.lockUntil = Date.now() + 15 * 60 * 1000;
                await user.save();
                return res.status(403).json({
                    message: 'Account locked due to 5 failed attempts. Please try again after 15 minutes.'
                });
            }

            await user.save();

            if (user.loginAttempts === MAX_LOGIN_ATTEMPTS - 1) {
                return res.status(400).json({
                    message: 'Invalid credentials. You have only one chance left before your account is locked for 15 minutes!'
                });
            }

            const attemptsLeft = MAX_LOGIN_ATTEMPTS - user.loginAttempts;
            return res.status(400).json({
                message: `Invalid credentials. ${attemptsLeft} attempts remaining.`
            });
        }

        user.loginAttempts = 0;
        user.lockUntil = undefined;
        user.lastActiveAt = new Date();
        await user.save();

        await Notification.create({
            userEmail: user.email,
            type: 'login',
            title: 'Signed In Successfully',
            message: `Welcome back, ${user.name || 'Member'}! You logged in to your account.`
        });

        await syncUserNotifications(user.email);

        const token = jwt.sign({ email: user.email }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ message: 'Login successful', token, user });
    } catch (err) {
        res.status(500).json({ message: 'Server error' });
    }
});

router.post('/logout', async (req, res) => {
    try {
        const { email } = req.body;
        if (email) {
            await Notification.create({
                userEmail: email,
                type: 'logout',
                title: 'Logged Out Securely',
                message: 'You signed out of your Kisan SuperMall account.'
            });
        }
        res.status(200).json({ message: 'Logout recorded' });
    } catch (err) {
        res.status(500).json({ message: 'Server error logging out' });
    }
});

router.get('/me', async (req, res) => {
    try {
        const token = req.headers.authorization?.split(" ")[1];
        if (!token) return res.status(401).json({ message: 'No token' });

        const decoded = jwt.verify(token, JWT_SECRET);
        const user = await User.findOne({ email: decoded.email }).select('-password');
        if (!user) return res.status(404).json({ message: 'User not found' });
        res.json({ user });
    } catch (err) {
        res.status(401).json({ message: 'Invalid token' });
    }
});

router.put('/profile', async (req, res) => {
    try {
        const { email, name, phone, gender, landmark, addresses } = req.body;
        let user = await User.findOne({ email });
        if (!user) return res.status(404).json({ message: 'User not found' });

        user.name = name || user.name;
        user.phone = phone || user.phone;
        user.gender = gender || user.gender;
        user.landmark = landmark || user.landmark;
        user.addresses = addresses || user.addresses;
        user.lastActiveAt = new Date();
        await user.save();
        res.status(200).json({ message: 'Profile updated', user });
    } catch (err) {
        res.status(500).json({ message: 'Server error' });
    }
});

router.delete('/account', async (req, res) => {
    try {
        const { email } = req.body;
        await User.findOneAndDelete({ email });
        await Order.deleteMany({ userEmail: email });
        await Wishlist.deleteOne({ userEmail: email });
        await Notification.deleteMany({ userEmail: email });
        res.status(200).json({ message: 'Account deleted' });
    } catch (err) {
        res.status(500).json({ message: 'Server error' });
    }
});

// ==========================================
// Notification Center Routes
// ==========================================
router.get('/notifications/:email', async (req, res) => {
    try {
        const { email } = req.params;
        await syncUserNotifications(email);

        const notifications = await Notification.find({ userEmail: email })
            .sort({ createdAt: -1 })
            .limit(60);

        const unreadCount = notifications.filter((n) => !n.isRead).length;
        res.status(200).json({ notifications, unreadCount });
    } catch (err) {
        console.error('Fetch Notifications Error:', err);
        res.status(500).json({ message: 'Server error fetching notifications' });
    }
});

router.put('/notifications/:email/read-all', async (req, res) => {
    try {
        await Notification.updateMany(
            { userEmail: req.params.email, isRead: false },
            { $set: { isRead: true } }
        );
        res.status(200).json({ message: 'All notifications marked as read' });
    } catch (err) {
        res.status(500).json({ message: 'Server error marking notifications read' });
    }
});

router.delete('/notifications/:email', async (req, res) => {
    try {
        await Notification.deleteMany({
            userEmail: req.params.email,
            type: { $nin: ['welcome_coupon', 'milestone_coupon', 'admin_coupon'] }
        });
        res.status(200).json({ message: 'Activity notifications cleared' });
    } catch (err) {
        res.status(500).json({ message: 'Server error clearing notifications' });
    }
});

// ==========================================
// Razorpay Payment Routes
// ==========================================
router.post('/razorpay/create-order', async (req, res) => {
    try {
        const amount = Number(req.body.amount);
        if (!amount || amount <= 0) {
            return res.status(400).json({ message: 'Invalid order amount.' });
        }
        if (amount > 500000) {
            return res.status(400).json({
                message: 'Order total exceeds Razorpay single-payment limit (₹5,00,000). Please reduce cart amount or use Cash on Delivery.'
            });
        }

        const options = {
            amount: Math.round(amount * 100),
            currency: 'INR',
            receipt: 'ksm_rcpt_' + Date.now()
        };

        const rzpOrder = await razorpay.orders.create(options);
        res.status(200).json({
            orderId: rzpOrder.id,
            amount: rzpOrder.amount,
            currency: rzpOrder.currency,
            keyId: process.env.RAZORPAY_KEY_ID
        });
    } catch (err) {
        console.error('Razorpay Create Order Error:', err);
        const razorpayDesc = err?.error?.description || 'Failed to initiate Razorpay payment.';
        res.status(err?.statusCode || 500).json({ message: razorpayDesc });
    }
});

router.post('/razorpay/verify-payment', async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

        const sign = razorpay_order_id + '|' + razorpay_payment_id;
        const expectedSign = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(sign.toString())
            .digest('hex');

        if (razorpay_signature === expectedSign) {
            return res.status(200).json({ verified: true, paymentId: razorpay_payment_id });
        } else {
            return res.status(400).json({ verified: false, message: 'Invalid payment signature' });
        }
    } catch (err) {
        console.error('Razorpay Verify Error:', err);
        res.status(500).json({ message: 'Server error verifying payment' });
    }
});

// ==========================================
// Orders & Return / Exchange Routes
// ==========================================
router.post('/orders', async (req, res) => {
    try {
        const {
            userEmail,
            orderId,
            items,
            total,
            deliveryEstimate,
            deliveryType,
            deliveryFee,
            scheduledDate,
            scheduledTime,
            deliveryAddress,
            paymentMethod,
            razorpayPaymentId,
            codConfirmed,
            returnWindowDays
        } = req.body;

        if (razorpayPaymentId) {
            const existingPaidOrder = await Order.findOne({ razorpayPaymentId });
            if (existingPaidOrder) {
                return res.status(200).json({ message: 'Order already recorded', order: existingPaidOrder });
            }
        }
        const existingOrder = await Order.findOne({ orderId });
        if (existingOrder) {
            return res.status(200).json({ message: 'Order already recorded', order: existingOrder });
        }

        const orderingUser = await User.findOne({ email: userEmail });
        if (orderingUser?.isBanned) {
            return res.status(403).json({
                message: `Your ID got banned by Admin. Reason: ${
                    orderingUser.banReason || 'Policy violation'
                }`
            });
        }

        const normalizedItems = (items || []).map((item) => ({
            ...item,
            returnPolicy: item.returnPolicy || 'both',
            returnWindowDays:
                typeof item.returnWindowDays === 'number'
                    ? item.returnWindowDays
                    : DEFAULT_RETURN_WINDOW_DAYS
        }));

        const newOrder = new Order({
            userEmail,
            orderId,
            items: normalizedItems,
            total,
            deliveryEstimate,
            status: 'Processing',
            returnWindowDays:
                typeof returnWindowDays === 'number' ? returnWindowDays : null,
            deliveryType,
            deliveryFee,
            scheduledDate,
            scheduledTime,
            deliveryAddress,
            paymentMethod,
            razorpayPaymentId: razorpayPaymentId || '',
            codConfirmed
        });
        await newOrder.save();

        if (orderingUser) {
            orderingUser.lastActiveAt = new Date();
            await orderingUser.save();
        }

        await Notification.create({
            userEmail,
            type: 'order_placed',
            title: 'Order Placed Successfully',
            message: `Order #${orderId} for ₹${total} (${normalizedItems.length} ${normalizedItems.length === 1 ? 'item' : 'items'}) has been confirmed.`,
            orderId: String(orderId)
        });

        await syncUserNotifications(userEmail);

        const trackUrl = `${FRONTEND_URL}/track/${orderId}`;

        const itemsHtml = normalizedItems.map(item => `
            <tr>
                <td style="padding: 12px 0; border-bottom: 1px solid #e2e8f0; text-align: left;">
                    <span style="font-weight: 700; color: #0f172a; font-size: 15px;">${item.name}</span><br/>
                    <span style="font-size: 13px; color: #64748b;">Qty: ${item.quantity}</span>
                </td>
                <td style="padding: 12px 0; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: 800; color: #0f172a; font-size: 15px;">
                    ₹${item.price * item.quantity}
                </td>
            </tr>
        `).join('');

        const emailHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; padding: 20px;">
            <div style="background-color: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                <div style="background-color: #0f172a; padding: 30px 20px; text-align: center;">
                    <img src="${WEBSITE_LOGO_URL}" alt="Kisan SuperMall Logo" style="width: 64px; height: 64px; border-radius: 12px; object-fit: cover; margin-bottom: 14px;" />
                    <h1 style="color: #ffffff; margin: 0; font-size: 26px; font-weight: 900; letter-spacing: -0.5px;">Kisan SuperMall</h1>
                    <p style="color: #94a3b8; margin: 8px 0 0; font-size: 14px;">Order Confirmed Successfully!</p>
                </div>
                
                <div style="padding: 30px 24px;">
                    <div style="margin-bottom: 24px; text-align: center;">
                        <p style="margin: 0 0 4px; font-size: 13px; color: #64748b; text-transform: uppercase; font-weight: 700;">Order ID</p>
                        <h2 style="margin: 0; font-size: 22px; color: #0f172a; font-weight: 800;">#${orderId}</h2>
                    </div>
                    
                    <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
                        ${itemsHtml}
                    </table>
                    
                    <div style="background-color: #f1f5f9; padding: 20px; border-radius: 12px;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 14px; color: #475569;">
                            <span style="float: left;">Items Subtotal</span>
                            <span style="float: right;">₹${total - (deliveryFee || 0)}</span>
                            <div style="clear: both;"></div>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 14px; color: #475569;">
                            <span style="float: left;">Delivery Fee (${deliveryType})</span>
                            <span style="float: right;">${deliveryFee ? `₹${deliveryFee}` : 'FREE'}</span>
                            <div style="clear: both;"></div>
                        </div>
                        <div style="display: flex; justify-content: space-between; border-top: 1.5px dashed #cbd5e1; padding-top: 16px; font-size: 18px; font-weight: 900; color: #0f172a;">
                            <span style="float: left;">Total Paid</span>
                            <span style="float: right;">₹${total}</span>
                            <div style="clear: both;"></div>
                        </div>
                    </div>

                    <div style="text-align: center; margin-top: 28px;">
                        <a href="${trackUrl}" target="_blank" style="display: inline-block; background-color: #16a34a; color: #ffffff; text-decoration: none; font-weight: 800; font-size: 15px; padding: 14px 28px; border-radius: 12px;">
                            Track Your Order
                        </a>
                    </div>
                    
                    <p style="text-align: center; margin: 20px 0 0; font-size: 13px; color: #64748b; line-height: 1.5;">
                        Thank you for shopping with us!<br/>
                        Track your order live anytime using the button above.
                    </p>
                </div>
            </div>
        </div>`;

        try {
            await transporter.sendMail({
                from: `Kisan SuperMall <${process.env.EMAIL_USER}>`,
                to: userEmail,
                subject: `Order Invoice #${orderId} - Kisan SuperMall`,
                html: emailHtml
            });
        } catch (emailErr) {
            console.error('Invoice Email Error:', emailErr);
        }

        scheduleFiveMinReminder({
            userEmail,
            orderId,
            deliveryType,
            scheduledDate,
            scheduledTime,
            trackUrl
        });

        res.status(201).json({ message: 'Order created successfully', order: newOrder });
    } catch (err) {
        console.error("Order Creation Error:", err);
        res.status(500).json({ message: 'Server error creating order' });
    }
});

// Initiate Return or Exchange on a Delivered Order (Enforces 7-Day / Custom Order Window)
router.post('/orders/:orderId/return-exchange', async (req, res) => {
    try {
        const { orderId } = req.params;
        const { type, reason, note = '', itemIds = [] } = req.body;

        if (type !== 'return' && type !== 'exchange') {
            return res.status(400).json({ message: 'Invalid request type. Must be return or exchange.' });
        }
        if (!reason || !String(reason).trim()) {
            return res.status(400).json({ message: 'Please select a reason.' });
        }

        const order = await Order.findOne({ orderId: String(orderId) });
        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        await syncOrderStatusesInDB([order]);

        if (order.status !== 'Delivered' && order.status !== 'Completed') {
            return res.status(400).json({
                message: 'Return or exchange can only be requested after delivery.'
            });
        }

        const { windowDays, deadline } = getOrderReturnDeadline(order);
        if (windowDays <= 0 || new Date() > deadline) {
            return res.status(400).json({
                message:
                    windowDays <= 0
                        ? 'This order is marked non-returnable.'
                        : `The ${windowDays}-day return/exchange window expired on ${deadline.toLocaleDateString('en-IN')}.`
            });
        }

        const selectedItems =
            Array.isArray(itemIds) && itemIds.length > 0
                ? order.items.filter((i) => itemIds.includes(i.id))
                : order.items;

        const refundAmount =
            type === 'return'
                ? selectedItems.reduce((sum, item) => sum + item.price * item.quantity, 0) ||
                  order.total
                : 0;

        const nextStatus = type === 'exchange' ? 'Exchange Requested' : 'Return Requested';

        order.status = nextStatus;
        order.returnRequest = {
            type,
            reason: String(reason).trim(),
            note: String(note).trim(),
            itemIds: selectedItems.map((i) => i.id),
            refundAmount,
            requestedAt: new Date()
        };

        await order.save();

        await Notification.create({
            userEmail: order.userEmail,
            type: type === 'exchange' ? 'exchange_requested' : 'return_requested',
            title: type === 'exchange' ? 'Exchange Request Submitted' : 'Return Request Submitted',
            message:
                type === 'exchange'
                    ? `Exchange requested for Order #${orderId} (${reason}). Pickup partner will be assigned shortly.`
                    : `Return requested for Order #${orderId} (${reason}). Refund of ₹${refundAmount} will process after pickup.`,
            orderId: String(orderId)
        });

        res.status(200).json({
            message:
                type === 'exchange'
                    ? 'Exchange request submitted successfully!'
                    : 'Return request submitted successfully!',
            order
        });
    } catch (err) {
        console.error('Return/Exchange Error:', err);
        res.status(500).json({ message: 'Server error submitting request' });
    }
});

// Admin Panel Endpoint: Override returnWindowDays, status, deliveryEstimate, notes, or item policies on any order
router.put('/orders/:orderId/admin-update', async (req, res) => {
    try {
        const { orderId } = req.params;
        const {
            returnWindowDays,
            status,
            deliveryEstimate,
            adminNotes,
            items
        } = req.body;

        const order = await Order.findOne({ orderId: String(orderId) });
        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        if (returnWindowDays !== undefined) {
            order.returnWindowDays =
                returnWindowDays === null || returnWindowDays === ''
                    ? null
                    : Number(returnWindowDays);
        }
        if (typeof status === 'string' && status.trim()) {
            order.status = status.trim();
            if ((status === 'Delivered' || status === 'Completed') && !order.deliveredAt) {
                order.deliveredAt = new Date();
            }
        }
        if (typeof deliveryEstimate === 'string') {
            order.deliveryEstimate = deliveryEstimate;
        }
        if (typeof adminNotes === 'string') {
            order.adminNotes = adminNotes;
        }
        if (Array.isArray(items) && items.length > 0) {
            order.items = items;
        }

        await order.save();
        res.status(200).json({ message: 'Order updated by admin', order });
    } catch (err) {
        console.error('Admin Order Update Error:', err);
        res.status(500).json({ message: 'Server error updating order' });
    }
});

router.get('/orders/:email', async (req, res) => {
    try {
        const orders = await Order.find({ userEmail: req.params.email }).sort({ createdAt: -1 });
        await syncOrderStatusesInDB(orders);
        res.json({ orders });
    } catch (err) {
        res.status(500).json({ message: 'Server error fetching orders' });
    }
});

router.put('/orders/:orderId/cancel', async (req, res) => {
    try {
        const { orderId } = req.params;
        const { reason } = req.body;
        const order = await Order.findOneAndUpdate(
            { orderId: String(orderId) },
            { status: 'Cancelled', cancelReason: reason || 'Changed my mind' },
            { new: true }
        );
        if (!order) return res.status(404).json({ message: 'Order not found' });
        res.status(200).json({ message: 'Order cancelled successfully', order });
    } catch (err) {
        res.status(500).json({ message: 'Server error cancelling order' });
    }
});

router.get('/orders/track/:orderId', async (req, res) => {
    try {
        const order = await Order.findOne({ orderId: String(req.params.orderId) });
        if (!order) return res.status(404).json({ message: 'Order not found' });
        await syncOrderStatusesInDB([order]);
        res.json({ order });
    } catch (err) {
        res.status(500).json({ message: 'Server error tracking order' });
    }
});

router.put('/orders/:orderId/confirm-cod', async (req, res) => {
    try {
        const order = await Order.findOneAndUpdate(
            { orderId: String(req.params.orderId) },
            { codConfirmed: true, status: 'Processing' },
            { new: true }
        );
        if (!order) return res.status(404).json({ message: 'Order not found' });
        res.status(200).json({ message: 'COD Confirmed', order });
    } catch (err) {
        res.status(500).json({ message: 'Server error confirming COD' });
    }
});

// Settle Udhar (Pay Later) Order + Any Overdue Fine
router.put('/orders/:orderId/pay-udhar', async (req, res) => {
    try {
        const { orderId } = req.params;
        const { paymentId = '', finePaid = 0 } = req.body;

        const order = await Order.findOne({ orderId: String(orderId) });
        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        if (order.udharSettled) {
            return res.status(200).json({ message: 'Udhar already paid for this order', order });
        }

        const cleanFine = Math.max(0, Number(finePaid) || 0);
        order.udharSettled = true;
        order.udharPaidAt = new Date();
        order.udharPaymentId = String(paymentId || '');
        order.udharFinePaid = cleanFine;

        await order.save();

        await Notification.create({
            userEmail: order.userEmail,
            type: 'udhar_settled',
            title: 'Udhar Payment Received!',
            message: `Thank you! Udhar dues of ₹${order.total + cleanFine}${
                cleanFine > 0 ? ` (incl. ₹${cleanFine} late fine)` : ''
            } for Order #${order.orderId} have been settled.`,
            orderId: String(order.orderId)
        });

        res.status(200).json({ message: 'Udhar payment settled successfully', order });
    } catch (err) {
        console.error('Pay Udhar Error:', err);
        res.status(500).json({ message: 'Server error settling Udhar payment' });
    }
});

// ==========================================
// Wishlist Routes
// ==========================================
router.get('/wishlist/:email', async (req, res) => {
    try {
        const wishlist = await Wishlist.findOne({ userEmail: req.params.email });
        res.json({ wishlist: wishlist ? wishlist.items : [] });
    } catch (err) {
        res.status(500).json({ message: 'Server error fetching wishlist' });
    }
});

router.post('/wishlist', async (req, res) => {
    try {
        const { userEmail, items } = req.body;
        let wishlist = await Wishlist.findOne({ userEmail });

        if (wishlist) {
            wishlist.items = items;
            wishlist.updatedAt = Date.now();
        } else {
            wishlist = new Wishlist({ userEmail, items });
        }

        await wishlist.save();
        res.status(200).json({ message: 'Wishlist synced successfully', wishlist: wishlist.items });
    } catch (err) {
        res.status(500).json({ message: 'Server error syncing wishlist' });
    }
});

// ==========================================
// Public Storefront Products Route (Syncs Admin Changes to Storefront)
// ==========================================
router.get('/products', async (req, res) => {
    try {
        const products = await Product.find({}).sort({ createdAt: -1 }).lean();
        res.status(200).json({ products });
    } catch (err) {
        console.error('Public Products Fetch Error:', err);
        res.status(500).json({ message: 'Server error fetching store products' });
    }
});

module.exports = router;