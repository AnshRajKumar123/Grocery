const mongoose = require('mongoose');

const ProductSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    section: {
        type: String,
        enum: ['fertilizer', 'kirana', 'beauty'],
        required: true,
        index: true
    },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, required: true, min: 0 },
    stock: { type: Number, default: 50, min: 0 },
    soldCount: { type: Number, default: 0 },
    unit: { type: String, required: true },
    rating: { type: Number, default: 4.8, min: 1, max: 5 },
    image: { type: String, required: true },
    images: {
        type: [{ type: String, required: true }],
        validate: {
            validator: function (arr) {
                return Array.isArray(arr) && arr.length >= 3;
            },
            message: 'Each product must have at least 3 images.'
        }
    },
    returnPolicy: {
        type: String,
        enum: ['exchange', 'return', 'both'],
        default: 'both'
    },
    returnWindowDays: {
        type: Number,
        default: 7,
        min: 0
    },
    description: { type: String, required: true },
    isDeleted: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Product', ProductSchema);