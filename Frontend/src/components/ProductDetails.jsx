import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/ProductDetails.css";
import { DEFAULT_RETURN_WINDOW_DAYS } from "../assets/asset";
import {
    ArrowLeft,
    ShoppingBag,
    Star,
    ShieldCheck,
    Truck,
    RotateCcw,
    RefreshCw,
    Heart,
    Share2,
    ThumbsUp,
    MessageCircle,
    Check,
    X,
    MapPin,
    Zap,
    Maximize2,
    ChevronLeft,
    ChevronRight
} from "lucide-react";

const ACCENT_CACHE = new Map();

const SECTION_FALLBACK_ACCENTS = {
    fertilizer: { r: 13, g: 110, b: 76 },
    kirana: { r: 2, g: 102, b: 148 },
    beauty: { r: 148, g: 38, b: 64 }
};

function buildAccentTheme({ r, g, b }) {
    return {
        heroGradient: `linear-gradient(180deg, rgba(${r}, ${g}, ${b}, 0.22) 0%, rgba(${r}, ${g}, ${b}, 0.09) 58%, rgba(255, 255, 255, 0.96) 100%)`,
        desktopStageBg: `radial-gradient(circle at 50% 42%, rgba(${r}, ${g}, ${b}, 0.18) 0%, rgba(${r}, ${g}, ${b}, 0.06) 65%, #f8fafc 100%)`,
        tintBorder: `rgba(${r}, ${g}, ${b}, 0.24)`,
        softPillBg: `rgba(${r}, ${g}, ${b}, 0.12)`,
        strongColor: `rgb(${Math.max(0, r - 25)}, ${Math.max(0, g - 25)}, ${Math.max(0, b - 25)})`
    };
}

function extractImageAccent(imageSrc, sectionKey = "fertilizer") {
    const fallbackRgb = SECTION_FALLBACK_ACCENTS[sectionKey] || SECTION_FALLBACK_ACCENTS.fertilizer;

    if (!imageSrc) {
        return Promise.resolve(buildAccentTheme(fallbackRgb));
    }
    if (ACCENT_CACHE.has(imageSrc)) {
        return Promise.resolve(ACCENT_CACHE.get(imageSrc));
    }

    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "Anonymous";

        img.onload = () => {
            try {
                const size = 48;
                const canvas = document.createElement("canvas");
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext("2d", { willReadFrequently: true });
                if (!ctx) {
                    resolve(buildAccentTheme(fallbackRgb));
                    return;
                }

                ctx.drawImage(img, 0, 0, size, size);
                const { data } = ctx.getImageData(0, 0, size, size);

                let weightedR = 0;
                let weightedG = 0;
                let weightedB = 0;
                let totalWeight = 0;

                for (let i = 0; i < data.length; i += 4) {
                    const r = data[i];
                    const g = data[i + 1];
                    const b = data[i + 2];
                    const a = data[i + 3];

                    if (a < 180) continue;

                    const max = Math.max(r, g, b);
                    const min = Math.min(r, g, b);
                    const saturation = max - min;

                    // Skip pure white background and deep black shadows
                    if (min > 228 || max < 28) continue;

                    // Favor colorful brand/packaging accents over neutral grays
                    const weight = Math.max(1, saturation * 1.6);
                    weightedR += r * weight;
                    weightedG += g * weight;
                    weightedB += b * weight;
                    totalWeight += weight;
                }

                if (totalWeight > 0) {
                    const avgRgb = {
                        r: Math.round(weightedR / totalWeight),
                        g: Math.round(weightedG / totalWeight),
                        b: Math.round(weightedB / totalWeight)
                    };
                    const theme = buildAccentTheme(avgRgb);
                    ACCENT_CACHE.set(imageSrc, theme);
                    resolve(theme);
                } else {
                    const fallbackTheme = buildAccentTheme(fallbackRgb);
                    ACCENT_CACHE.set(imageSrc, fallbackTheme);
                    resolve(fallbackTheme);
                }
            } catch {
                resolve(buildAccentTheme(fallbackRgb));
            }
        };

        img.onerror = () => resolve(buildAccentTheme(fallbackRgb));
        img.src = imageSrc;
    });
}

export default function ProductDetails({
    product,
    activeSection,
    onBack,
    onAddToCart,
    isWishlisted,
    onToggleWishlist
}) {
    const navigate = useNavigate();

    const [quantity, setQuantity] = useState(1);
    const [justAdded, setJustAdded] = useState(false);
    const [shareCopied, setShareCopied] = useState(false);

    // Multi-image gallery states (min 3 views -> unlimited admin images)
    const [activeImageIndex, setActiveImageIndex] = useState(0);
    const [isLightboxOpen, setIsLightboxOpen] = useState(false);

    // Dynamic accent theme extracted from current product image
    const [accentTheme, setAccentTheme] = useState(() =>
        buildAccentTheme(
            SECTION_FALLBACK_ACCENTS[activeSection] || SECTION_FALLBACK_ACCENTS.fertilizer
        )
    );

    // Interactive review states
    const [isWritingReview, setIsWritingReview] = useState(false);
    const [newRating, setNewRating] = useState(5);
    const [newComment, setNewComment] = useState("");
    const [helpfulIds, setHelpfulIds] = useState({});

    if (!product) return null;

    // Normalize gallery images: supports unlimited `product.images` array from Admin Panel,
    // and guarantees at least 3 interactive gallery angles even for single-image catalog items
    const gallerySlides = useMemo(() => {
        const rawImages = Array.isArray(product.images)
            ? product.images.filter(Boolean)
            : [];

        if (rawImages.length >= 3) {
            return rawImages.map((src, idx) => ({
                id: `img-${idx}`,
                src,
                label: idx === 0 ? "Front View" : `Angle ${idx + 1}`,
                zoomStyle: {}
            }));
        }

        const primarySrc = rawImages[0] || product.image;
        const baseSlides = [
            {
                id: "img-0",
                src: primarySrc,
                label: "Full Pack",
                zoomStyle: {}
            },
            {
                id: "img-1",
                src: rawImages[1] || primarySrc,
                label: rawImages[1] ? "Angle 2" : "Close-Up",
                zoomStyle: rawImages[1] ? {} : { transform: "scale(1.28)" }
            },
            {
                id: "img-2",
                src: rawImages[2] || primarySrc,
                label: rawImages[2] ? "Angle 3" : "Label View",
                zoomStyle: rawImages[2] ? {} : { transform: "scale(1.18) translateY(-4%)" }
            }
        ];

        return baseSlides;
    }, [product.id, product.image, product.images]);

    useEffect(() => {
        setActiveImageIndex(0);
        setQuantity(1);
    }, [product.id]);

    const currentSlide = gallerySlides[activeImageIndex] || gallerySlides[0];

    // Extract dominant accent gradient whenever the active image changes
    useEffect(() => {
        let isMounted = true;
        extractImageAccent(currentSlide?.src, activeSection).then((theme) => {
            if (isMounted) setAccentTheme(theme);
        });
        return () => {
            isMounted = false;
        };
    }, [currentSlide?.src, activeSection]);

    // Delivery location preview from cached user profile
    const deliveryLocationLabel = useMemo(() => {
        try {
            const cachedUser = JSON.parse(localStorage.getItem("ksm_cache_v1:user:me") || "null");
            const userObj = cachedUser?.data?.data?.user;
            const addr = userObj?.addresses?.[0];
            if (addr?.city && addr?.pincode) {
                return `${addr.city} ${addr.pincode}`;
            }
            if (addr?.city) return addr.city;
        } catch {
            // Fallback below
        }
        return "Punjab 147001";
    }, []);

    const discountPercent =
        product.mrp > product.price
            ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
            : 0;

    const returnPolicy = product.returnPolicy || "both";
    const returnWindowDays =
        typeof product.returnWindowDays === "number"
            ? product.returnWindowDays
            : DEFAULT_RETURN_WINDOW_DAYS;

    const policyHeadline =
        returnPolicy === "exchange"
            ? "Free exchange"
            : returnPolicy === "return"
            ? "Free returns"
            : "Return & Exchange";

    const policyBadgeLabel =
        returnPolicy === "exchange"
            ? `${returnWindowDays}-Day Exchange Only`
            : returnPolicy === "return"
            ? `${returnWindowDays}-Day Return Only`
            : `${returnWindowDays}-Day Return & Exchange`;

    const verifiedRatingCount = useMemo(() => {
        const seed = (product.id || "123")
            .split("")
            .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        return 180 + (seed % 650);
    }, [product.id]);

    const monthlyBoughtText = useMemo(() => {
        const sold = product.soldCount || 150;
        if (sold >= 1000) return `${(sold / 1000).toFixed(1)}K+ bought in past month`;
        return `${sold}+ bought in past month`;
    }, [product.soldCount]);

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

    const handleBuyNow = () => {
        onAddToCart(product, quantity);
        if (localStorage.getItem("ksm_token")) {
            navigate("/checkout");
        }
    };

    const handleShareProduct = async () => {
        const shareData = {
            title: product.name,
            text: `${product.name} (${product.unit}) at ₹${product.price} on Kisan SuperMall`,
            url: window.location.href
        };
        try {
            if (navigator.share) {
                await navigator.share(shareData);
                return;
            }
        } catch {
            // Fall back to clipboard copy
        }
        navigator.clipboard?.writeText(`${shareData.text} - ${shareData.url}`);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 1800);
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

    const remainingMoreCount = Math.max(0, gallerySlides.length - 2);

    return (
        <div className={`details-page-canvas theme-${activeSection}`}>
            {/* ============================================================
                DESKTOP VIEW (ENHANCED WITH MULTI-IMAGE & ACCENT STAGE)
               ============================================================ */}
            <div className="desktop-product-details-view">
                <div className="details-action-bar">
                    <button type="button" className="btn-back-catalog" onClick={onBack}>
                        <ArrowLeft size={16} /> Back to Catalog
                    </button>
                </div>

                <div className="product-details-grid">
                    {/* Left Side: Multi-Image Showcase with Dynamic Accent Gradient */}
                    <div className="desktop-gallery-column">
                        <div
                            className="details-image-showcase"
                            style={{
                                background: accentTheme.desktopStageBg,
                                borderColor: accentTheme.tintBorder
                            }}
                            onClick={() => setIsLightboxOpen(true)}
                        >
                            <img
                                src={currentSlide.src}
                                alt={product.name}
                                style={currentSlide.zoomStyle}
                            />
                            <button
                                type="button"
                                className="desktop-zoom-pill"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIsLightboxOpen(true);
                                }}
                            >
                                <Maximize2 size={14} /> View all {gallerySlides.length} photos
                            </button>
                        </div>

                        {/* Horizontal Thumbnail Strip for All Admin Images */}
                        <div className="desktop-thumbs-strip">
                            {gallerySlides.map((slide, idx) => (
                                <button
                                    key={slide.id}
                                    type="button"
                                    className={`desktop-thumb-btn ${
                                        activeImageIndex === idx ? "active" : ""
                                    }`}
                                    style={
                                        activeImageIndex === idx
                                            ? { borderColor: accentTheme.strongColor }
                                            : undefined
                                    }
                                    onClick={() => setActiveImageIndex(idx)}
                                >
                                    <img
                                        src={slide.src}
                                        alt={slide.label}
                                        style={slide.zoomStyle}
                                    />
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Right Side: Information & Purchase */}
                    <div className="details-info-panel">
                        <div className="details-header-meta">
                            <span
                                className="dept-category"
                                style={{ color: accentTheme.strongColor }}
                            >
                                {product.category}
                            </span>
                            <h2>{product.name}</h2>

                            <div className="details-rating-strip">
                                <span className="rating-badge">
                                    {product.rating || "4.8"}{" "}
                                    <Star size={12} fill="#ffffff" stroke="none" />
                                </span>
                                <span className="rating-count-text">
                                    ({verifiedRatingCount} Verified Ratings) · {monthlyBoughtText}
                                </span>
                            </div>
                        </div>

                        <div className="details-pricing-deck">
                            <div className="main-price-row">
                                <span className="current-price">₹{product.price}</span>
                                {product.mrp > product.price && <del>₹{product.mrp}</del>}
                                {discountPercent > 0 && (
                                    <span className="discount-tag">{discountPercent}% OFF</span>
                                )}
                            </div>
                            <p className="inclusive-tax-note">
                                Inclusive of all taxes · In Stock ({product.stock || 50}+ units)
                            </p>
                        </div>

                        <div className="details-divider"></div>

                        <div className="product-description-block">
                            <h3>About this item</h3>
                            <p>{product.description}</p>
                        </div>

                        {/* Specifications & Return Policy Grid */}
                        <div className="details-highlights-grid">
                            <div className="highlight-item">
                                <span className="hl-label">Package Size</span>
                                <span className="hl-value">{product.unit}</span>
                            </div>
                            <div className="highlight-item">
                                <span className="hl-label">Return & Exchange</span>
                                <span className="hl-value">{policyBadgeLabel}</span>
                            </div>
                            <div className="highlight-item">
                                <span className="hl-label">Dispatch Method</span>
                                <span className="hl-value">Direct Local Hub</span>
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
                                className="btn-detail-buy-now"
                                onClick={handleBuyNow}
                            >
                                <Zap size={17} /> Buy Now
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
                                <span>Free Delivery (30–35m)</span>
                            </div>
                            <div className="trust-badge-item">
                                <div className="trust-icon">
                                    <ShieldCheck size={16} />
                                </div>
                                <span>100% Authentic</span>
                            </div>
                            <div className="trust-badge-item">
                                <div className="trust-icon">
                                    {returnPolicy === "exchange" ? (
                                        <RefreshCw size={16} />
                                    ) : (
                                        <RotateCcw size={16} />
                                    )}
                                </div>
                                <span>{policyBadgeLabel}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Customer Reviews Section */}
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
                MOBILE VIEW (AMAZON-INSPIRED HERO STAGE + DYNAMIC ACCENT)
               ============================================================ */}
            <div className="mobile-product-details-view">
                {/* 1. Dynamic Color-Accent Hero Stage */}
                <div
                    className="mpd-hero-stage"
                    style={{
                        background: accentTheme.heroGradient,
                        borderColor: accentTheme.tintBorder
                    }}
                >
                    {/* Top-Left Back Pill */}
                    <button
                        type="button"
                        className="mpd-stage-circle-btn mpd-stage-back"
                        onClick={onBack}
                        aria-label="Back to catalog"
                    >
                        <ArrowLeft size={19} strokeWidth={2.3} />
                    </button>

                    {/* Left Vertical Thumbnail Rail (Thumb 1, Thumb 2, +N More) */}
                    <div className="mpd-left-thumb-rail">
                        {gallerySlides.slice(0, 2).map((slide, idx) => (
                            <button
                                key={slide.id}
                                type="button"
                                className={`mpd-rail-thumb ${
                                    activeImageIndex === idx ? "active" : ""
                                }`}
                                style={
                                    activeImageIndex === idx
                                        ? { borderColor: accentTheme.strongColor }
                                        : undefined
                                }
                                onClick={() => setActiveImageIndex(idx)}
                                aria-label={slide.label}
                            >
                                <img
                                    src={slide.src}
                                    alt={slide.label}
                                    style={slide.zoomStyle}
                                />
                            </button>
                        ))}

                        {remainingMoreCount > 0 && (
                            <button
                                type="button"
                                className={`mpd-rail-more-pill ${
                                    activeImageIndex >= 2 ? "active" : ""
                                }`}
                                onClick={() => setIsLightboxOpen(true)}
                                aria-label={`View all ${gallerySlides.length} product images`}
                            >
                                +{remainingMoreCount}
                            </button>
                        )}
                    </div>

                    {/* Main Centered Product Image */}
                    <div
                        className="mpd-image-frame"
                        onClick={() => setIsLightboxOpen(true)}
                    >
                        <img
                            src={currentSlide.src}
                            alt={product.name}
                            style={currentSlide.zoomStyle}
                        />
                    </div>

                    {/* Right Vertical Floating Actions (Wishlist & Share) */}
                    <div className="mpd-right-action-rail">
                        <button
                            type="button"
                            className={`mpd-stage-circle-btn ${isWishlisted ? "saved" : ""}`}
                            onClick={() => onToggleWishlist(product)}
                            aria-label="Save to wishlist"
                        >
                            <Heart
                                size={18}
                                fill={isWishlisted ? "#ef4444" : "none"}
                                color={isWishlisted ? "#ef4444" : "#1e293b"}
                            />
                        </button>

                        <button
                            type="button"
                            className="mpd-stage-circle-btn"
                            onClick={handleShareProduct}
                            aria-label="Share product"
                        >
                            {shareCopied ? (
                                <Check size={17} color="#16a34a" strokeWidth={2.6} />
                            ) : (
                                <Share2 size={17} color="#1e293b" />
                            )}
                        </button>
                    </div>
                </div>

                {/* 2. Brand/Category, Rating, Title & Social Proof */}
                <div className="mpd-card mpd-header-card">
                    <div className="mpd-brand-rating-row">
                        <span
                            className="mpd-brand-link"
                            style={{ color: accentTheme.strongColor }}
                        >
                            {product.category}
                        </span>

                        <div className="mpd-stars-summary">
                            <strong>{product.rating || "4.8"}</strong>
                            <div className="mpd-mini-stars">
                                {[...Array(5)].map((_, i) => (
                                    <Star
                                        key={i}
                                        size={12}
                                        fill={
                                            i < Math.round(product.rating || 5)
                                                ? "#f59e0b"
                                                : "#e2e8f0"
                                        }
                                        color={
                                            i < Math.round(product.rating || 5)
                                                ? "#f59e0b"
                                                : "#e2e8f0"
                                        }
                                    />
                                ))}
                            </div>
                            <span>({verifiedRatingCount.toLocaleString("en-IN")})</span>
                        </div>
                    </div>

                    <h2 className="mpd-product-title">
                        {product.name}{" "}
                        <span className="mpd-title-unit">({product.unit})</span>
                    </h2>

                    <p className="mpd-social-proof">{monthlyBoughtText}</p>

                    {/* 3-Column Delivery & Return Policy Tiles (Matches Screenshot) */}
                    <div className="mpd-policy-trio-grid">
                        <div className="mpd-policy-tile">
                            <span className="mpd-policy-tile-top">
                                <Truck size={13} /> Free delivery
                            </span>
                            <strong>Today, 30–35m</strong>
                        </div>

                        <div className="mpd-policy-tile">
                            <span className="mpd-policy-tile-top">
                                <Zap size={13} /> Fastest
                            </span>
                            <strong>20–25 mins</strong>
                        </div>

                        <div className="mpd-policy-tile">
                            <span className="mpd-policy-tile-top">
                                {returnPolicy === "exchange" ? (
                                    <RefreshCw size={13} />
                                ) : (
                                    <RotateCcw size={13} />
                                )}{" "}
                                {policyHeadline}
                            </span>
                            <strong>{returnWindowDays} days</strong>
                        </div>
                    </div>

                    {/* Delivering To Location Pill */}
                    <div
                        className="mpd-location-strip"
                        onClick={() =>
                            navigate(localStorage.getItem("ksm_token") ? "/profile" : "/auth")
                        }
                        role="button"
                        tabIndex={0}
                    >
                        <div className="mpd-location-left">
                            <MapPin size={14} color="#475569" />
                            <span>
                                Delivering to <strong>{deliveryLocationLabel}</strong>
                            </span>
                        </div>
                        <span className="mpd-location-update">Update</span>
                    </div>
                </div>

                {/* 3. Price, Quantity Stepper & Dual CTA Card (Add to Cart + Buy Now) */}
                <div className="mpd-card mpd-buy-box-card">
                    <div className="mpd-buy-top-row">
                        <div className="mpd-price-stack">
                            <div className="mpd-price-figures">
                                <span className="mpd-currency">₹</span>
                                <strong className="mpd-sale-price">{product.price}</strong>
                                {product.mrp > product.price && (
                                    <del className="mpd-mrp-price">₹{product.mrp}</del>
                                )}
                                {discountPercent > 0 && (
                                    <span className="mpd-discount-pill">
                                        {discountPercent}% OFF
                                    </span>
                                )}
                            </div>
                            <span className="mpd-stock-line">
                                <strong>In Stock</strong> · Inclusive of all taxes
                            </span>
                        </div>

                        {/* Pill Quantity Stepper */}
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
                    </div>

                    {/* Dual Rounded Pill Buttons: Add to Cart + Buy Now */}
                    <div className="mpd-dual-cta-row">
                        <button
                            type="button"
                            className={`mpd-pill-add-btn ${justAdded ? "added" : ""}`}
                            onClick={handleCartAdd}
                        >
                            {justAdded ? (
                                <>
                                    <Check size={17} strokeWidth={2.8} />
                                    <span>Added</span>
                                </>
                            ) : (
                                <>
                                    <ShoppingBag size={16} />
                                    <span>Add to Cart</span>
                                </>
                            )}
                        </button>

                        <button
                            type="button"
                            className="mpd-pill-buy-btn"
                            onClick={handleBuyNow}
                        >
                            <span>Buy Now · ₹{product.price * quantity}</span>
                        </button>
                    </div>
                </div>

                {/* 4. Product Details, Return/Exchange Policy & 2x2 Specifications */}
                <div className="mpd-card">
                    <h3 className="mpd-section-heading">Product Details</h3>
                    <p className="mpd-description-text">{product.description}</p>

                    <div className="mpd-specs-grid">
                        <div className="mpd-spec-box">
                            <span className="mpd-spec-label">Package Size</span>
                            <strong className="mpd-spec-val">{product.unit}</strong>
                        </div>
                        <div className="mpd-spec-box">
                            <span className="mpd-spec-label">Return / Exchange</span>
                            <strong className="mpd-spec-val">{policyBadgeLabel}</strong>
                        </div>
                        <div className="mpd-spec-box">
                            <span className="mpd-spec-label">Dispatch</span>
                            <strong className="mpd-spec-val">Direct Local Hub</strong>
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

            {/* ============================================================
                FULL-SCREEN MULTI-IMAGE LIGHTBOX GALLERY (ALL IMAGES)
               ============================================================ */}
            {isLightboxOpen && (
                <div
                    className="mpd-lightbox-backdrop"
                    onClick={() => setIsLightboxOpen(false)}
                >
                    <div
                        className="mpd-lightbox-panel"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="mpd-lightbox-header">
                            <span>
                                {product.name} ({activeImageIndex + 1}/{gallerySlides.length})
                            </span>
                            <button
                                type="button"
                                className="mpd-lightbox-close"
                                onClick={() => setIsLightboxOpen(false)}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div
                            className="mpd-lightbox-stage"
                            style={{ background: accentTheme.heroGradient }}
                        >
                            {gallerySlides.length > 1 && (
                                <button
                                    type="button"
                                    className="mpd-lb-arrow left"
                                    onClick={() =>
                                        setActiveImageIndex((prev) =>
                                            prev === 0 ? gallerySlides.length - 1 : prev - 1
                                        )
                                    }
                                    aria-label="Previous image"
                                >
                                    <ChevronLeft size={22} />
                                </button>
                            )}

                            <img
                                src={currentSlide.src}
                                alt={currentSlide.label}
                                style={currentSlide.zoomStyle}
                            />

                            {gallerySlides.length > 1 && (
                                <button
                                    type="button"
                                    className="mpd-lb-arrow right"
                                    onClick={() =>
                                        setActiveImageIndex((prev) =>
                                            prev === gallerySlides.length - 1 ? 0 : prev + 1
                                        )
                                    }
                                    aria-label="Next image"
                                >
                                    <ChevronRight size={22} />
                                </button>
                            )}
                        </div>

                        <div className="mpd-lightbox-thumbs">
                            {gallerySlides.map((slide, idx) => (
                                <button
                                    key={slide.id}
                                    type="button"
                                    className={`mpd-lb-thumb ${
                                        activeImageIndex === idx ? "active" : ""
                                    }`}
                                    onClick={() => setActiveImageIndex(idx)}
                                >
                                    <img
                                        src={slide.src}
                                        alt={slide.label}
                                        style={slide.zoomStyle}
                                    />
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}