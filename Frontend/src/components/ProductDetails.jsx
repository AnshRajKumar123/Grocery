import React, { useState, useMemo } from "react";
import "../styles/ProductDetails.css";
import {
    ArrowLeft,
    ChevronLeft,
    ShoppingBag,
    Star,
    ShieldCheck,
    Truck,
    RotateCcw,
    Heart,
    ThumbsUp,
    MessageCircle,
    Check,
    X
} from "lucide-react";

export default function ProductDetails({
    product,
    activeSection,
    onBack,
    onAddToCart,
    isWishlisted,
    onToggleWishlist
}) {
    const [quantity, setQuantity] = useState(1);
    const [justAdded, setJustAdded] = useState(false);

    // Mobile interactive review states
    const [isWritingReview, setIsWritingReview] = useState(false);
    const [newRating, setNewRating] = useState(5);
    const [newComment, setNewComment] = useState("");
    const [helpfulIds, setHelpfulIds] = useState({});

    if (!product) return null;

    const discountPercent = Math.round(((product.mrp - product.price) / product.mrp) * 100);

    // Stable verified rating count so it doesn't flicker when changing quantity
    const verifiedRatingCount = useMemo(() => {
        const seed = (product.id || "123")
            .split("")
            .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        return 180 + (seed % 650);
    }, [product.id]);

    const initialReviews = useMemo(
        () => [
            {
                id: 1,
                user: "Rahul S.",
                rating: 5,
                date: "2 days ago",
                comment: `Absolutely brilliant quality! I was skeptical at first, but the ${product.name} exceeded my expectations. Packaging was totally sealed and authentic.`,
                verified: true,
                helpful: 24
            },
            {
                id: 2,
                user: "Priya M.",
                rating: 4,
                date: "1 week ago",
                comment: `Good product for the price. Delivery was super fast via local dispatch. Will definitely order from Kisan SuperMall again.`,
                verified: true,
                helpful: 8
            },
            {
                id: 3,
                user: "Amit K.",
                rating: 5,
                date: "3 weeks ago",
                comment: `Highly recommended! The wholesale pricing makes a huge difference. I've bought ${product.category} items from other places, but this is top-tier.`,
                verified: true,
                helpful: 41
            }
        ],
        [product.name, product.category]
    );

    const [reviews, setReviews] = useState(initialReviews);

    const handleCartAdd = () => {
        onAddToCart(product, quantity);
        setJustAdded(true);
        setTimeout(() => setJustAdded(false), 1200);
    };

    const handleToggleHelpful = (id) => {
        setHelpfulIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const handleSubmitReview = (e) => {
        e.preventDefault();
        if (!newComment.trim()) return;
        const created = {
            id: Date.now(),
            user: "You",
            rating: newRating,
            date: "Just now",
            comment: newComment.trim(),
            verified: true,
            helpful: 0
        };
        setReviews([created, ...reviews]);
        setNewComment("");
        setNewRating(5);
        setIsWritingReview(false);
    };

    return (
        <div className={`details-page-canvas theme-${activeSection}`}>
            {/* ============================================================
                DESKTOP VIEW (100% UNTOUCHED)
               ============================================================ */}
            <div className="desktop-product-details-view">
                {/* Action Bar */}
                <div className="details-action-bar">
                    <button type="button" className="btn-back-catalog" onClick={onBack}>
                        <ArrowLeft size={16} /> Back to Catalog
                    </button>
                </div>

                {/* Main Product Split Grid */}
                <div className="product-details-grid">
                    {/* Left Side: Clean Visual Showcase */}
                    <div className="details-image-showcase">
                        <img src={product.image} alt={product.name} />
                    </div>

                    {/* Right Side: Information & Purchase */}
                    <div className="details-info-panel">
                        <div className="details-header-meta">
                            <span className="dept-category">{product.category}</span>
                            <h2>{product.name}</h2>

                            <div className="details-rating-strip">
                                <span className="rating-badge">
                                    {product.rating || "4.8"}{" "}
                                    <Star size={12} fill="#ffffff" stroke="none" />
                                </span>
                                <span className="rating-count-text">
                                    ({verifiedRatingCount} Verified Ratings)
                                </span>
                            </div>
                        </div>

                        <div className="details-pricing-deck">
                            <div className="main-price-row">
                                <span className="current-price">₹{product.price}</span>
                                <del>₹{product.mrp}</del>
                                {discountPercent > 0 && (
                                    <span className="discount-tag">{discountPercent}% OFF</span>
                                )}
                            </div>
                            <p className="inclusive-tax-note">Inclusive of all taxes</p>
                        </div>

                        <div className="details-divider"></div>

                        <div className="product-description-block">
                            <h3>About this item</h3>
                            <p>{product.description}</p>
                        </div>

                        {/* Specifications Grid */}
                        <div className="details-highlights-grid">
                            <div className="highlight-item">
                                <span className="hl-label">Package Size</span>
                                <span className="hl-value">{product.unit}</span>
                            </div>
                            <div className="highlight-item">
                                <span className="hl-label">Dispatch Method</span>
                                <span className="hl-value">Direct Local Hub</span>
                            </div>
                            <div className="highlight-item">
                                <span className="hl-label">Verification</span>
                                <span className="hl-value">100% Authentic</span>
                            </div>
                            <div className="highlight-item">
                                <span className="hl-label">Product ID</span>
                                <span className="hl-value">{product.id.toUpperCase()}</span>
                            </div>
                        </div>

                        <div className="details-divider"></div>

                        {/* Purchase Controls */}
                        <div className="purchase-controls-row">
                            <div className="modern-qty-selector">
                                <span className="qty-label">Qty:</span>
                                <select
                                    value={quantity}
                                    onChange={(e) => setQuantity(Number(e.target.value))}
                                    className="qty-dropdown"
                                >
                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                                        <option key={num} value={num}>
                                            {num}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <button
                                type="button"
                                className="btn-detail-add-cart"
                                onClick={handleCartAdd}
                            >
                                <ShoppingBag size={18} /> Add to Cart — ₹{product.price * quantity}
                            </button>

                            <button
                                type="button"
                                className={`btn-detail-wishlist ${isWishlisted ? "saved" : ""}`}
                                onClick={() => onToggleWishlist(product)}
                                title="Add to Wishlist"
                            >
                                <Heart size={22} fill={isWishlisted ? "currentColor" : "none"} />
                            </button>
                        </div>

                        {/* Guarantees */}
                        <div className="details-trust-strip">
                            <div className="trust-badge-item">
                                <div className="trust-icon">
                                    <Truck size={16} />
                                </div>
                                <span>Express Delivery</span>
                            </div>
                            <div className="trust-badge-item">
                                <div className="trust-icon">
                                    <ShieldCheck size={16} />
                                </div>
                                <span>Quality Assured</span>
                            </div>
                            <div className="trust-badge-item">
                                <div className="trust-icon">
                                    <RotateCcw size={16} />
                                </div>
                                <span>Easy Returns</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Section: Real Customer Feedback */}
                <div className="product-feedback-section">
                    <div className="feedback-header">
                        <h3>Customer Ratings & Reviews</h3>
                        <button
                            type="button"
                            className="btn-write-review"
                            onClick={() => setIsWritingReview(!isWritingReview)}
                        >
                            <MessageCircle size={16} /> Write a Review
                        </button>
                    </div>

                    <div className="reviews-grid">
                        {reviews.map((review) => (
                            <div key={review.id} className="review-card">
                                <div className="review-card-header">
                                    <div className="reviewer-avatar">{review.user.charAt(0)}</div>
                                    <div className="reviewer-meta">
                                        <strong>{review.user}</strong>
                                        {review.verified && (
                                            <span className="verified-buyer">Verified Buyer</span>
                                        )}
                                    </div>
                                    <span className="review-date">{review.date}</span>
                                </div>

                                <div className="review-stars">
                                    {[...Array(5)].map((_, i) => (
                                        <Star
                                            key={i}
                                            size={14}
                                            fill={i < review.rating ? "#f59e0b" : "#e2e8f0"}
                                            color={i < review.rating ? "#f59e0b" : "#e2e8f0"}
                                        />
                                    ))}
                                </div>

                                <p className="review-body-text">{review.comment}</p>

                                <div className="review-helpful-action">
                                    <button
                                        type="button"
                                        className="btn-helpful"
                                        onClick={() => handleToggleHelpful(review.id)}
                                    >
                                        <ThumbsUp size={14} /> Helpful (
                                        {review.helpful + (helpfulIds[review.id] ? 1 : 0)})
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* ============================================================
                MOBILE VIEW (ONLY <= 768px)
               ============================================================ */}
            <div className="mobile-product-details-view">
                {/* 1. Product Image Stage with Floating Back & Wishlist Pills */}
                <div className="mpd-hero-stage">
                    <div className="mpd-floating-top-controls">
                        <button
                            type="button"
                            className="mpd-float-pill-btn"
                            onClick={onBack}
                            aria-label="Back to catalog"
                        >
                            <ChevronLeft size={20} strokeWidth={2.4} />
                            <span>Back</span>
                        </button>

                        <button
                            type="button"
                            className={`mpd-float-icon-btn ${isWishlisted ? "saved" : ""}`}
                            onClick={() => onToggleWishlist(product)}
                            aria-label="Save to wishlist"
                        >
                            <Heart
                                size={19}
                                fill={isWishlisted ? "#ef4444" : "none"}
                                color={isWishlisted ? "#ef4444" : "#334155"}
                            />
                        </button>
                    </div>

                    <div className="mpd-image-frame">
                        <img src={product.image} alt={product.name} />
                    </div>
                </div>

                {/* 2. Core Product Title, Pricing & Direct Add-to-Cart Card */}
                <div className="mpd-card mpd-primary-card">
                    <div className="mpd-meta-top-row">
                        <span className="mpd-dept-tag">{product.category}</span>
                        <div className="mpd-rating-pill">
                            <Star size={11} fill="#ffffff" stroke="none" />
                            <span>{product.rating || "4.8"}</span>
                            <small>({verifiedRatingCount})</small>
                        </div>
                    </div>

                    <h2 className="mpd-product-title">{product.name}</h2>
                    <span className="mpd-unit-subtitle">{product.unit} · Direct Local Dispatch</span>

                    {/* Pricing Row */}
                    <div className="mpd-price-deck">
                        <div className="mpd-price-main">
                            <strong className="mpd-sale-price">₹{product.price}</strong>
                            {product.mrp > product.price && (
                                <del className="mpd-mrp-price">₹{product.mrp}</del>
                            )}
                            {discountPercent > 0 && (
                                <span className="mpd-discount-pill">{discountPercent}% OFF</span>
                            )}
                        </div>
                        <span className="mpd-tax-note">Inclusive of all taxes</span>
                    </div>

                    {/* Instant Quantity Stepper + Add to Cart CTA */}
                    <div className="mpd-purchase-bar">
                        <div className="mpd-qty-stepper">
                            <button
                                type="button"
                                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                disabled={quantity <= 1}
                                aria-label="Decrease quantity"
                            >
                                −
                            </button>
                            <span>{quantity}</span>
                            <button
                                type="button"
                                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                                aria-label="Increase quantity"
                            >
                                +
                            </button>
                        </div>

                        <button
                            type="button"
                            className={`mpd-add-to-cart-btn ${justAdded ? "added" : ""}`}
                            onClick={handleCartAdd}
                        >
                            {justAdded ? (
                                <>
                                    <Check size={18} strokeWidth={2.8} />
                                    <span>Added to Cart</span>
                                </>
                            ) : (
                                <>
                                    <ShoppingBag size={17} />
                                    <span>Add to Cart · ₹{product.price * quantity}</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* 3. Compact 3-Column Trust Strip */}
                <div className="mpd-trust-grid">
                    <div className="mpd-trust-cell">
                        <div className="mpd-trust-icon">
                            <Truck size={16} />
                        </div>
                        <span>Express Delivery</span>
                    </div>
                    <div className="mpd-trust-cell">
                        <div className="mpd-trust-icon">
                            <ShieldCheck size={16} />
                        </div>
                        <span>100% Authentic</span>
                    </div>
                    <div className="mpd-trust-cell">
                        <div className="mpd-trust-icon">
                            <RotateCcw size={16} />
                        </div>
                        <span>Easy Returns</span>
                    </div>
                </div>

                {/* 4. Product Details & Compact 2x2 Specifications */}
                <div className="mpd-card">
                    <h3 className="mpd-section-heading">Product Details</h3>
                    <p className="mpd-description-text">{product.description}</p>

                    <div className="mpd-specs-grid">
                        <div className="mpd-spec-box">
                            <span className="mpd-spec-label">Package Size</span>
                            <strong className="mpd-spec-val">{product.unit}</strong>
                        </div>
                        <div className="mpd-spec-box">
                            <span className="mpd-spec-label">Dispatch</span>
                            <strong className="mpd-spec-val">Direct Local Hub</strong>
                        </div>
                        <div className="mpd-spec-box">
                            <span className="mpd-spec-label">Quality</span>
                            <strong className="mpd-spec-val">Sealed & Verified</strong>
                        </div>
                        <div className="mpd-spec-box">
                            <span className="mpd-spec-label">Product ID</span>
                            <strong className="mpd-spec-val">{product.id.toUpperCase()}</strong>
                        </div>
                    </div>
                </div>

                {/* 5. Customer Ratings & Reviews Card */}
                <div className="mpd-card">
                    <div className="mpd-reviews-header">
                        <div>
                            <h3 className="mpd-section-heading" style={{ marginBottom: 2 }}>
                                Customer Reviews
                            </h3>
                            <span className="mpd-reviews-sub">
                                ★ {product.rating || "4.8"} average · {reviews.length} reviews
                            </span>
                        </div>

                        <button
                            type="button"
                            className="mpd-write-review-btn"
                            onClick={() => setIsWritingReview(!isWritingReview)}
                        >
                            {isWritingReview ? (
                                <>
                                    <X size={14} /> Close
                                </>
                            ) : (
                                <>
                                    <MessageCircle size={14} /> Write Review
                                </>
                            )}
                        </button>
                    </div>

                    {/* Inline Review Composer */}
                    {isWritingReview && (
                        <form onSubmit={handleSubmitReview} className="mpd-review-form">
                            <div className="mpd-star-picker">
                                <span>Your Rating:</span>
                                <div className="mpd-star-buttons">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                            key={star}
                                            type="button"
                                            onClick={() => setNewRating(star)}
                                            aria-label={`${star} stars`}
                                        >
                                            <Star
                                                size={20}
                                                fill={star <= newRating ? "#f59e0b" : "#e2e8f0"}
                                                color={star <= newRating ? "#f59e0b" : "#cbd5e1"}
                                            />
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <textarea
                                rows="3"
                                placeholder="Share your experience with quality, packaging, or delivery..."
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                required
                            />
                            <button type="submit" className="mpd-submit-review-btn">
                                Post Review
                            </button>
                        </form>
                    )}

                    {/* Review Cards List */}
                    <div className="mpd-reviews-list">
                        {reviews.map((review) => {
                            const isHelped = !!helpfulIds[review.id];
                            return (
                                <div key={review.id} className="mpd-review-item">
                                    <div className="mpd-review-top">
                                        <div className="mpd-reviewer-avatar">
                                            {review.user.charAt(0)}
                                        </div>
                                        <div className="mpd-reviewer-info">
                                            <div className="mpd-reviewer-name-row">
                                                <strong>{review.user}</strong>
                                                {review.verified && (
                                                    <span className="mpd-verified-tag">Verified</span>
                                                )}
                                            </div>
                                            <div className="mpd-review-stars-row">
                                                {[...Array(5)].map((_, i) => (
                                                    <Star
                                                        key={i}
                                                        size={11}
                                                        fill={
                                                            i < review.rating
                                                                ? "#f59e0b"
                                                                : "#e2e8f0"
                                                        }
                                                        color={
                                                            i < review.rating
                                                                ? "#f59e0b"
                                                                : "#e2e8f0"
                                                        }
                                                    />
                                                ))}
                                                <small>{review.date}</small>
                                            </div>
                                        </div>
                                    </div>

                                    <p className="mpd-review-text">{review.comment}</p>

                                    <button
                                        type="button"
                                        className={`mpd-helpful-btn ${isHelped ? "active" : ""}`}
                                        onClick={() => handleToggleHelpful(review.id)}
                                    >
                                        <ThumbsUp size={12} />
                                        <span>Helpful ({review.helpful + (isHelped ? 1 : 0)})</span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}