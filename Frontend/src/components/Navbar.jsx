import React, { useState, useRef, useEffect } from "react";
import { useLocation } from "react-router-dom";
import "../styles/Navbar.css";
import { SECTIONS_DATA, WebImage } from "../assets/asset";
import { ADMIN_BASE_PATH } from "../services/adminApi";
import {
    ShoppingBag,
    Search,
    User,
    LogIn,
    ChevronDown,
    ChevronRight,
    Heart,
    Bell,
    Headphones,
    Menu,
    Home,
    Package,
    ClipboardList,
    X
} from "lucide-react";

const DIGITS_REEL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const CELL_HEIGHT_EM = 1.2;

function RollingDigit({ digit, direction }) {
    const targetNum = Number(digit);
    const [pos, setPos] = useState(targetNum);
    const [animate, setAnimate] = useState(false);
    const posRef = useRef(targetNum);

    useEffect(() => {
        const currentPos = posRef.current;
        const currentBase = currentPos % 10;
        if (currentBase === targetNum) return;

        let raf1 = 0;
        let raf2 = 0;

        if (direction === "up") {
            const nextPos =
                targetNum > currentBase
                    ? currentPos >= 10
                        ? 10 + targetNum
                        : targetNum
                    : 10 + targetNum;

            setAnimate(true);
            setPos(nextPos);
            posRef.current = nextPos;
        } else {
            if (targetNum < currentBase) {
                const nextPos = currentPos >= 10 ? 10 + targetNum : targetNum;
                setAnimate(true);
                setPos(nextPos);
                posRef.current = nextPos;
            } else {
                const startWrapped = 10 + currentBase;
                setAnimate(false);
                setPos(startWrapped);
                posRef.current = startWrapped;

                raf1 = requestAnimationFrame(() => {
                    raf2 = requestAnimationFrame(() => {
                        setAnimate(true);
                        setPos(targetNum);
                        posRef.current = targetNum;
                    });
                });
            }
        }

        return () => {
            if (raf1) cancelAnimationFrame(raf1);
            if (raf2) cancelAnimationFrame(raf2);
        };
    }, [targetNum, direction]);

    const handleTransitionEnd = (e) => {
        if (e.target !== e.currentTarget) return;
        if (posRef.current >= 10) {
            const normalized = posRef.current % 10;
            setAnimate(false);
            setPos(normalized);
            posRef.current = normalized;
        }
    };

    return (
        <span className="rolling-digit-window" aria-hidden="true">
            <span
                className="rolling-digit-reel"
                onTransitionEnd={handleTransitionEnd}
                style={{
                    transform: `translate3d(0, -${pos * CELL_HEIGHT_EM}em, 0)`,
                    transition: animate
                        ? "transform 0.52s cubic-bezier(0.22, 1, 0.36, 1)"
                        : "none"
                }}
            >
                {DIGITS_REEL.map((num, idx) => (
                    <span key={idx} className="rolling-digit-cell">
                        {num}
                    </span>
                ))}
            </span>
        </span>
    );
}

function RollingNumber({ value, prefix = "", formatCommas = false }) {
    const safeValue = Math.max(0, Math.round(Number(value) || 0));
    const prevValueRef = useRef(safeValue);
    const directionRef = useRef("up");

    if (safeValue > prevValueRef.current) {
        directionRef.current = "up";
    } else if (safeValue < prevValueRef.current) {
        directionRef.current = "down";
    }

    useEffect(() => {
        prevValueRef.current = safeValue;
    }, [safeValue]);

    const formatted = formatCommas
        ? safeValue.toLocaleString("en-IN")
        : String(safeValue);

    const chars = formatted.split("");

    return (
        <span
            className="rolling-number-group"
            aria-label={`${prefix}${formatted}`}
        >
            {prefix && (
                <span className="rolling-prefix" aria-hidden="true">
                    {prefix}
                </span>
            )}
            {chars.map((ch, idx) => {
                const placeKey = `place-${chars.length - 1 - idx}`;
                if (/\d/.test(ch)) {
                    return (
                        <RollingDigit
                            key={placeKey}
                            digit={ch}
                            direction={directionRef.current}
                        />
                    );
                }
                return (
                    <span key={placeKey} className="rolling-separator" aria-hidden="true">
                        {ch}
                    </span>
                );
            })}
        </span>
    );
}

export default function Navbar({
    activeSection,
    setActiveSection,
    searchQuery,
    setSearchQuery,
    cartCount,
    cartTotal = 0,
    onOpenCart,
    currentUser,
    onOpenAuth,
    onOpenProfile,
    onOpenWishlist,
    onOpenOrders,
    onOpenNotifications,
    isNotificationsOpen = false,
    unreadAlertsCount = 0,
    onOpenCustomerService,
    onGoHome
}) {
    const location = useLocation();
    const isAuthPage = location.pathname === "/auth";
    const isAdminRoute = location.pathname.startsWith(ADMIN_BASE_PATH);
    const isCheckoutPage = location.pathname === "/checkout";

    const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
    const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
    const [isMobileCategoryOpen, setIsMobileCategoryOpen] = useState(false);

    // Separate one-time entrance state from update pulse state so removing .is-updating never replays entrance
    const [isCartBarEntering, setIsCartBarEntering] = useState(false);
    const [pulseKey, setPulseKey] = useState(0);

    const userDropdownRef = useRef(null);
    const categoryDropdownRef = useRef(null);
    const mobileCategoryRef = useRef(null);
    const wasCartVisibleRef = useRef(false);
    const prevCartTotalRef = useRef(cartTotal);

    const currentSectionMeta = SECTIONS_DATA.find((s) => s.id === activeSection);
    const isCartBarVisible = !isCheckoutPage && cartCount > 0;

    // Run entrance animation ONLY when the floating cart bar transitions from hidden -> visible
    useEffect(() => {
        if (isCartBarVisible && !wasCartVisibleRef.current) {
            setIsCartBarEntering(true);
            const timer = setTimeout(() => setIsCartBarEntering(false), 400);
            wasCartVisibleRef.current = true;
            prevCartTotalRef.current = cartTotal;
            return () => clearTimeout(timer);
        }
        if (!isCartBarVisible) {
            wasCartVisibleRef.current = false;
            setIsCartBarEntering(false);
        }
    }, [isCartBarVisible]);

    // Trigger non-destructive sheen + gentle pulse when cartTotal changes while bar is already visible
    useEffect(() => {
        if (isCartBarVisible && wasCartVisibleRef.current && prevCartTotalRef.current !== cartTotal) {
            setPulseKey((k) => k + 1);
        }
        prevCartTotalRef.current = cartTotal;
    }, [cartTotal, isCartBarVisible]);

    // Close dropdowns on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (userDropdownRef.current && !userDropdownRef.current.contains(e.target)) {
                setIsUserDropdownOpen(false);
            }
            if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(e.target)) {
                setIsCategoryDropdownOpen(false);
            }
            if (mobileCategoryRef.current && !mobileCategoryRef.current.contains(e.target)) {
                setIsMobileCategoryOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Hide both top & bottom navbars completely on the Auth page & Secret Admin Portal
    if (isAuthPage || isAdminRoute) {
        return null;
    }

    const isHomeActive = location.pathname === "/";
    const isWishlistActive = location.pathname === "/wishlist";
    const isOrdersActive = location.pathname === "/orders" || location.pathname.startsWith("/track");
    const isProfileActive = location.pathname === "/profile";

    return (
        <>
            <header className="master-header">
                {/* ============================================================
                    DESKTOP & TABLET UNIFIED NAVBAR (100% UNTOUCHED)
                   ============================================================ */}
                <div className="main-nav-bar">
                    <div className="nav-left-cluster">
                        <div className="brand-identity" onClick={onGoHome} style={{ cursor: "pointer" }}>
                            <div className="brand-logo-frame">
                                <img
                                    src={WebImage.WebsiteLogo}
                                    alt="Kisan SuperMall Logo"
                                    className="brand-logo-img"
                                />
                            </div>
                            <div className="brand-text-col">
                                <h1>Kisan SuperMall</h1>
                                <p>Direct Wholesale & Retail Hub</p>
                            </div>
                        </div>
                    </div>

                    <div className="nav-search-box">
                        <Search size={16} color="#64748b" />
                        <input
                            type="text"
                            placeholder={`Search ${currentSectionMeta?.title || "products"} across Kisan SuperMall...`}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <div className="nav-right-cluster">
                        {currentUser ? (
                            <div className="user-dropdown-container" ref={userDropdownRef}>
                                <button
                                    type="button"
                                    className="user-menu-trigger-btn"
                                    onClick={() => setIsUserDropdownOpen(!isUserDropdownOpen)}
                                >
                                    <div className="user-avatar-badge">
                                        {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : "U"}
                                    </div>
                                    <span className="user-display-name">
                                        {currentUser.name ? currentUser.name.split(" ")[0] : "Account"}
                                    </span>
                                    <ChevronDown size={14} className={isUserDropdownOpen ? "rotated" : ""} />
                                </button>

                                {isUserDropdownOpen && (
                                    <div className="user-dropdown-popover">
                                        <div className="user-popover-header">
                                            <strong>{currentUser.name}</strong>
                                            <small>{currentUser.phone || currentUser.email || "Verified Member"}</small>
                                        </div>
                                        <div className="user-popover-links">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    onOpenProfile();
                                                    setIsUserDropdownOpen(false);
                                                }}
                                            >
                                                <User size={15} /> Profile Settings
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (onOpenWishlist) onOpenWishlist();
                                                    setIsUserDropdownOpen(false);
                                                }}
                                            >
                                                <Heart size={15} /> My Wishlist
                                            </button>
                                            <button
                                                type="button"
                                                className="mobile-nav-item"
                                                onClick={() => {
                                                    if (onOpenOrders) onOpenOrders();
                                                    setIsUserDropdownOpen(false);
                                                }}
                                            >
                                                <ClipboardList size={15} /><span>Orders</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (onOpenNotifications) onOpenNotifications();
                                                    setIsUserDropdownOpen(false);
                                                }}
                                            >
                                                <Bell size={15} /> Notifications
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (onOpenCustomerService) onOpenCustomerService();
                                                    setIsUserDropdownOpen(false);
                                                }}
                                            >
                                                <Headphones size={15} /> Customer Service
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <button
                                type="button"
                                className="auth-signin-btn"
                                onClick={onOpenAuth}
                            >
                                <LogIn size={16} />
                                <span>Login / Sign In</span>
                            </button>
                        )}

                        <div className="category-dropdown-wrapper" ref={categoryDropdownRef}>
                            <button
                                type="button"
                                className="category-dropdown-trigger"
                                onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                            >
                                <Menu size={18} />
                                <span>Categories</span>
                                <ChevronDown size={14} className={isCategoryDropdownOpen ? "rotated" : ""} />
                            </button>

                            {isCategoryDropdownOpen && (
                                <div className="category-dropdown-menu">
                                    {SECTIONS_DATA.map((sec) => (
                                        <button
                                            key={sec.id}
                                            type="button"
                                            className={`category-dropdown-item ${activeSection === sec.id ? "active" : ""}`}
                                            onClick={() => {
                                                setActiveSection(sec.id);
                                                setSearchQuery("");
                                                onGoHome();
                                                setIsCategoryDropdownOpen(false);
                                            }}
                                        >
                                            <Package size={15} />
                                            <span>{sec.title}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <button
                            type="button"
                            className="cart-indicator-btn"
                            aria-label="Open Shopping Cart"
                            onClick={onOpenCart}
                        >
                            <ShoppingBag size={18} />
                            <span className="cart-text-label">Cart</span>
                            <span className="cart-count-badge">{cartCount}</span>
                        </button>
                    </div>
                </div>

                {/* ============================================================
                    MOBILE REDESIGNED TOP HEADER (ONLY <= 768px)
                   ============================================================ */}
                <div className="mobile-top-header">
                    <div className="mobile-top-row">
                        <div className="mobile-brand-group" onClick={onGoHome}>
                            <div className="mobile-logo-badge">
                                <img
                                    src={WebImage.WebsiteLogo}
                                    alt="Kisan SuperMall"
                                    className="mobile-logo-img"
                                />
                            </div>
                            <div className="mobile-brand-copy">
                                <h1>Kisan SuperMall</h1>
                                <span>{currentSectionMeta?.title || "Wholesale & Retail"}</span>
                            </div>
                        </div>

                        <div className="mobile-category-wrapper" ref={mobileCategoryRef}>
                            <button
                                type="button"
                                className="mobile-category-trigger"
                                onClick={() => setIsMobileCategoryOpen(!isMobileCategoryOpen)}
                                aria-label="Categories"
                            >
                                <Menu size={15} />
                                <span>Categories</span>
                                <ChevronDown size={14} className={isMobileCategoryOpen ? "rotated" : ""} />
                            </button>

                            {isMobileCategoryOpen && (
                                <div className="mobile-category-menu">
                                    {SECTIONS_DATA.map((sec) => (
                                        <button
                                            key={sec.id}
                                            type="button"
                                            className={`mobile-category-item ${activeSection === sec.id ? "active" : ""}`}
                                            onClick={() => {
                                                setActiveSection(sec.id);
                                                setSearchQuery("");
                                                onGoHome();
                                                setIsMobileCategoryOpen(false);
                                            }}
                                        >
                                            <Package size={15} />
                                            <span>{sec.title}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Mobile Pill Search Bar */}
                    <div className="mobile-search-box">
                        <Search size={15} color="#64748b" />
                        <input
                            type="text"
                            placeholder="Search products, seeds, groceries..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                className="mobile-search-clear-btn"
                                onClick={() => setSearchQuery("")}
                                aria-label="Clear search"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                </div>
            </header>

            {/* Mobile Floating Cart Summary Bar with Rolling Digits & Smooth Hover/Sheen */}
            {isCartBarVisible && (
                <div
                    className={`mobile-floating-cart-bar ${isCartBarEntering ? "is-entering" : ""}`}
                    onClick={onOpenCart}
                    role="button"
                    tabIndex={0}
                >
                    {pulseKey > 0 && (
                        <span key={pulseKey} className="cart-bar-sheen-layer" aria-hidden="true" />
                    )}

                    <div className="mobile-floating-cart-left">
                        <span className="mobile-floating-cart-sub">
                            <RollingNumber value={cartCount} />{" "}
                            {cartCount === 1 ? "item" : "items"} · prices incl. GST
                        </span>
                        <strong className="mobile-floating-cart-total">
                            <RollingNumber value={cartTotal} prefix="₹" formatCommas={true} />
                        </strong>
                    </div>
                    <div className="mobile-floating-cart-right">
                        <span>View bill</span>
                        <ChevronRight size={20} strokeWidth={2.5} className="cart-bar-chevron" />
                    </div>
                </div>
            )}

            {/* ============================================================
                APPLE-STYLE FLOATING BOTTOM DOCK (CART AT LAST / RIGHT)
               ============================================================ */}
            {!isCheckoutPage && (
                <nav className="mobile-bottom-navbar" aria-label="Mobile Navigation">
                    <div className="mobile-nav-pill">
                        <button
                            type="button"
                            className={`mobile-nav-item ${isHomeActive ? "active" : ""}`}
                            onClick={onGoHome}
                            aria-label="Home"
                        >
                            <Home size={20} strokeWidth={isHomeActive ? 2.4 : 1.9} />
                            <span>Home</span>
                        </button>

                        <button
                            type="button"
                            className={`mobile-nav-item ${isWishlistActive ? "active" : ""}`}
                            onClick={() => {
                                if (onOpenWishlist) onOpenWishlist();
                            }}
                            aria-label="Wishlist"
                        >
                            <Heart size={20} strokeWidth={isWishlistActive ? 2.4 : 1.9} />
                            <span>Wishlist</span>
                        </button>

                        <button
                            type="button"
                            className={`mobile-nav-item ${isNotificationsOpen ? "active" : ""}`}
                            onClick={() => {
                                if (onOpenNotifications) onOpenNotifications();
                            }}
                            aria-label="Alerts"
                        >
                            <span className="mobile-nav-icon-wrap">
                                <Bell size={20} strokeWidth={isNotificationsOpen ? 2.4 : 1.9} />
                                {unreadAlertsCount > 0 && (
                                    <span className="mobile-alert-badge">
                                        {unreadAlertsCount > 9 ? "9+" : unreadAlertsCount}
                                    </span>
                                )}
                            </span>
                            <span>Alerts</span>
                        </button>

                        <button
                            type="button"
                            className={`mobile-nav-item ${isProfileActive ? "active" : ""}`}
                            onClick={() => {
                                if (currentUser) {
                                    onOpenProfile();
                                } else {
                                    onOpenAuth();
                                }
                            }}
                            aria-label={currentUser ? "Profile" : "Login"}
                        >
                            <User size={20} strokeWidth={isProfileActive ? 2.4 : 1.9} />
                            <span>{currentUser ? "Profile" : "Login"}</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        className="mobile-cart-dock-btn"
                        onClick={onOpenCart}
                        aria-label="Open Cart"
                    >
                        <ShoppingBag size={22} strokeWidth={2.2} />
                        {cartCount > 0 && (
                            <span className="mobile-cart-dock-badge">{cartCount}</span>
                        )}
                    </button>
                </nav>
            )}
        </>
    );
}