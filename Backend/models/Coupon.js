const mongoose = require('mongoose');

const CouponSchema = new mongoose.Schema({
    code: {
        type: String,
        required: true,
        unique: true,
        uppercase: true,
        trim: true
    },
    discountPercent: {
        type: Number,
        required: true,
        min: 1,
        max: 90
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        required: true,
        trim: true
    },
    minOrderAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    targetType: {
        type: String,
        enum: ['all', 'specific'],
        default: 'all'
    },
    targetEmail: {
        type: String,
        default: '',
        lowercase: true,
        trim: true
    },
    isActive: {
        type: Boolean,
        default: true
    },
    sentToCount: {
        type: Number,
        default: 0
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('Coupon', CouponSchema);