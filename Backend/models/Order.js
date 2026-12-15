const mongoose = require('mongoose');

const OrderSchema = new mongoose.Schema({
    userEmail: { type: String, required: true, index: true },
    orderId: { type: String, required: true, unique: true },
    items: [
        {
            id: String,
            name: String,
            quantity: Number,
            price: Number,
            image: String,
            returnPolicy: { type: String, default: 'both' },
            returnWindowDays: { type: Number, default: 7 }
        }
    ],
    total: { type: Number, required: true },
    deliveryEstimate: { type: String, default: 'Today (30-35 mins)' },
    status: {
        type: String,
        enum: [
            'Processing',
            'Confirmed',
            'In Transit',
            'Delivered',
            'Completed',
            'Cancelled',
            'Return Requested',
            'Exchange Requested',
            'Pickup Delivery Partner',
            'Refund Initiated',
            'Refund Successful',
            'Replacement Dispatched',
            'Exchange Completed'
        ],
        default: 'Processing'
    },
    cancelReason: { type: String, default: '' },
    deliveredAt: { type: Date, default: null },
    returnWindowDays: { type: Number, default: null },
    adminNotes: { type: String, default: '' },
    returnRequest: {
        type: {
            type: String,
            enum: ['', 'return', 'exchange'],
            default: ''
        },
        reason: { type: String, default: '' },
        note: { type: String, default: '' },
        itemIds: [{ type: String }],
        refundAmount: { type: Number, default: 0 },
        requestedAt: { type: Date }
    },
    deliveryType: { type: String, default: 'Standard' },
    deliveryFee: { type: Number, default: 0 },
    scheduledDate: { type: String, default: '' },
    scheduledTime: { type: String, default: '' },
    deliveryAddress: { type: Object, default: {} },
    paymentMethod: { type: String, default: 'Cash on Delivery' },
    razorpayPaymentId: { type: String, default: '' },
    codConfirmed: { type: Boolean, default: false },
    udharSettled: { type: Boolean, default: false },
    udharPaidAt: { type: Date, default: null },
    udharPaymentId: { type: String, default: '' },
    udharFinePaid: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Order', OrderSchema);