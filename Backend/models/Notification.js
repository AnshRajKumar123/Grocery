const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
    userEmail: {
        type: String,
        required: true,
        index: true
    },
    type: {
        type: String,
        enum: [
            'welcome_coupon',
            'login',
            'logout',
            'order_placed',
            'order_arrived',
            'order_cancelled',
            'account_banned',
            'udhar_unlocked',
            'udhar_updated',
            'udhar_settled',
            'milestone_coupon',
            'admin_coupon',
            'return_requested',
            'exchange_requested',
            'refund_initiated',
            'refund_successful',
            'exchange_completed'
        ],
        required: true
    },
    title: {
        type: String,
        required: true
    },
    message: {
        type: String,
        required: true
    },
    orderId: {
        type: String,
        default: ''
    },
    coupon: {
        code: { type: String, default: '' },
        discountPercent: { type: Number, default: 0 },
        label: { type: String, default: '' },
        milestone: { type: Number, default: 0 },
        minOrderAmount: { type: Number, default: 0 }
    },
    isRead: {
        type: Boolean,
        default: false
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('Notification', NotificationSchema);