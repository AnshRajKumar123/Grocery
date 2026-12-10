import React, { useState } from "react";
import { Heart, Plus, TrendingUp } from "lucide-react";

function animateProductToCart(buttonEl, imageSrc) {
    if (!buttonEl || !imageSrc) return;

    const isMobile = window.innerWidth <= 768;
    const cartTarget = isMobile
        ? document.querySelector(".mobile-bottom-navbar .mobile-cart-dock-btn")
        : document.querySelector(".main-nav-bar .cart-indicator-btn");

    if (!cartTarget) return;

    const btnRect = buttonEl.getBoundingClientRect();
    const cartRect = cartTarget.getBoundingClientRect();

    const orbSize = 44;
    const startX = btnRect.left + btnRect.width / 2 - orbSize / 2;
    const startY = btnRect.top - orbSize * 0.4;
    const endX = cartRect.left + cartRect.width / 2 - orbSize / 2;
    const endY = cartRect.top + cartRect.height / 2 - orbSize / 2;

    // Curve smoothly toward the bottom-right Cart circle on mobile, or top-right Cart on desktop
    const midX = isMobile
        ? startX + (endX - startX) * 0.65
        : (startX + endX) / 2 + (startX > endX ? -36 : 36);
    const midY = isMobile
        ? startY + (endY - startY) * 0.45
        : Math.min(startY, endY) - 48;

    const orb = document.createElement("div");
    orb.className = "fly-to-cart-orb";

    const img = document.createElement("img");
    img.src = imageSrc;
    img.alt = "";
    orb.appendChild(img);

    document.body.appendChild(orb);

    const animation = orb.animate(
        [
            {
                offset: 0,
                transform: `translate3d(${startX}px, ${startY + 12}px, 0) scale(0.35)`,
                opacity: 0.4
            },
            {
                offset: 0.22,
                transform: `translate3d(${startX}px, ${startY - 12}px, 0) scale(1.08)`,
                opacity: 1
            },
            {
                offset: 0.62,
                transform: `translate3d(${midX}px, ${midY}px, 0) scale(0.75)`,
                opacity: 0.95
            },
            {
                offset: 1,
                transform: `translate3d(${endX}px, ${endY}px, 0) scale(0.22)`,
                opacity: 0.15
            }
        ],
        {
            duration: 1100,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "forwards"
        }
    );

    const cleanup = () => {
        if (orb.parentNode) orb.parentNode.removeChild(orb);
        cartTarget.classList.remove("cart-receive-bounce");
        void cartTarget.offsetWidth;
        cartTarget.classList.add("cart-receive-bounce");
    };

    animation.onfinish = cleanup;
    setTimeout(() => {
        if (orb.parentNode) orb.parentNode.removeChild(orb);
    }, 1200);
}

export default function ProductCard({
    product,
    onAddToCart,
    onSelectProduct,
    isWishlisted,
    onToggleWishlist,
    isBestSeller
}) {
    const [isPulsing, setIsPulsing] = useState(false);

    const handleAddClick = (e) => {
        e.stopPropagation();

        // Trigger button glow ring + fly animation when user is logged in
        if (localStorage.getItem("ksm_token")) {
            setIsPulsing(true);
            setTimeout(() => setIsPulsing(false), 450);
            animateProductToCart(e.currentTarget, product.image);
        }

        onAddToCart(product);
    };

    return (
        <article
            className="store-product-card"
            onClick={() => onSelectProduct(product)}
        >
            <div className="product-image-container">
                <img src={product.image} alt={product.name} loading="lazy" />

                {/* Badges Overlay */}
                <div className="card-top-badges">
                    {isBestSeller && (
                        <span className="best-seller-chip">
                            <TrendingUp size={11} /> Top Rated
                        </span>
                    )}
                </div>

                <button
                    type="button"
                className={`wishlist-fab ${isWishlisted ? "active" : ""}`}
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleWishlist(product);
                    }}
                >
                    <Heart
                        size={16}
                        fill={isWishlisted ? "#ef4444" : "transparent"}
                        color={isWishlisted ? "#ef4444" : "#64748b"}
                    />
                </button>
            </div>

            <div className="product-details-body">
                <span className="product-category-sub">{product.category}</span>
                <h4>{product.name}</h4>
                <p className="product-desc-snippet">{product.description}</p>

                <div className="pricing-action-footer">
                    <div className="price-tag-group">
                        <div>
                            <strong>₹{product.price}</strong>
                            <del>₹{product.mrp}</del>
                        </div>
                        <span className="unit-spec-note">{product.unit}</span>
                    </div>

                    <button
                        type="button"
                        className={`btn-add-cart-circle ${isPulsing ? "is-pulsing" : ""}`}
                        onClick={handleAddClick}
                        aria-label="Add to cart"
                    >
                        <Plus size={20} />
                    </button>
                </div>
            </div>
        </article>
    );
}