import React, { useState, useEffect, useMemo, useRef } from "react";
import {
    LayoutDashboard,
    Package,
    ClipboardList,
    Users,
    Ticket,
    LogOut,
    RefreshCw,
    IndianRupee,
    ShoppingBag,
    RotateCcw,
    TrendingUp,
    Menu,
    X,
    SlidersHorizontal,
    Globe,
    ArrowUpRight,
    Award,
    Crown
} from "lucide-react";
import { adminApiService } from "../services/adminApi";
import { PRODUCTS_CATALOG, WebImage } from "../assets/asset";
import AdminOrdersPage from "./AdminOrdersPage";
import AdminProductsPage from "./AdminProductsPage";
import AdminCustomersPage from "./AdminCustomersPage";
import AdminCouponsPage from "./AdminCouponsPage";
import "../adminStyles/AdminDashboard.css";

const ORDER_STATUS_OPTIONS = [
    "Processing",
    "Confirmed",
    "In Transit",
    "Delivered",
    "Cancelled",
    "Return Requested",
    "Exchange Requested",
    "Pickup Delivery Partner",
    "Refund Initiated",
    "Refund Successful",
    "Replacement Dispatched",
    "Exchange Completed"
];

const LARGE_NUMBER_SCALES = [
    { threshold: 1e21, suffix: "Sx" }, // Sextillion
    { threshold: 1e18, suffix: "Qi" }, // Quintillion
    { threshold: 1e15, suffix: "Qa" }, // Quadrillion
    { threshold: 1e12, suffix: "T" },  // Trillion
    { threshold: 1e9, suffix: "B" },   // Billion
    { threshold: 1e6, suffix: "M" }    // Million
];

function getCompactCurrencyParts(amount) {
    const num = Math.max(0, Number(amount) || 0);
    for (const scale of LARGE_NUMBER_SCALES) {
        if (num >= scale.threshold) {
            const scaled = num / scale.threshold;
            const formatted =
                scaled >= 100
                    ? scaled.toFixed(1)
                    : scaled >= 10
                    ? scaled.toFixed(2)
                    : scaled.toFixed(2);
            return {
                isScaled: true,
                displayText: formatted.replace(/\.00$/, ""),
                suffix: scale.suffix
            };
        }
    }
    return {
        isScaled: false,
        numericValue: Math.round(num),
        suffix: ""
    };
}

function formatCompactMoney(amount, includeThousandK = false) {
    const num = Math.max(0, Number(amount) || 0);
    for (const scale of LARGE_NUMBER_SCALES) {
        if (num >= scale.threshold) {
            const scaled = num / scale.threshold;
            const clean = scaled.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
            return `₹${clean}${scale.suffix}`;
        }
    }
    if (includeThousandK && num >= 1000) {
        const kVal = (num / 1000).toFixed(1).replace(/\.0$/, "");
        return `₹${kVal}k`;
    }
    return `₹${Math.round(num).toLocaleString("en-IN")}`;
}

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
                        ? "transform 0.6s cubic-bezier(0.22, 1, 0.36, 1)"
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

function RollingNumber({
    value,
    prefix = "",
    suffix = "",
    formatCommas = false,
    compactCurrency = false
}) {
    const safeValue = Math.max(0, Number(value) || 0);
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

    let formatted = "";
    let resolvedSuffix = suffix;

    if (compactCurrency) {
        const parts = getCompactCurrencyParts(safeValue);
        if (parts.isScaled) {
            formatted = parts.displayText;
            resolvedSuffix = `${parts.suffix}${suffix}`;
        } else {
            formatted = parts.numericValue.toLocaleString("en-IN");
        }
    } else {
        const rounded = Math.round(safeValue);
        formatted = formatCommas ? rounded.toLocaleString("en-IN") : String(rounded);
    }

    const chars = formatted.split("");

    return (
        <span
            className="rolling-number-group"
            aria-label={`${prefix}${formatted}${resolvedSuffix}`}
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
            {resolvedSuffix && (
                <span className="rolling-suffix" aria-hidden="true">
                    {resolvedSuffix}
                </span>
            )}
        </span>
    );
}

export default function AdminDashboard({ admin, onAdminLogout, onOpenStorefront }) {
    const [activeNav, setActiveNav] = useState("dashboard");
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

    const [dashboardData, setDashboardData] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    const [animatedStats, setAnimatedStats] = useState({
        totalRevenue: 0,
        totalOrders: 0,
        activeReturnsCount: 0,
        totalCustomers: 0
    });

    const [editingOrder, setEditingOrder] = useState(null);
    const [editStatus, setEditStatus] = useState("");
    const [editReturnDays, setEditReturnDays] = useState("7");
    const [editAdminNotes, setEditAdminNotes] = useState("");
    const [isSavingOrder, setIsSavingOrder] = useState(false);

    const staticCatalogCount = useMemo(
        () => Object.values(PRODUCTS_CATALOG).flat().length,
        []
    );

    const loadDashboard = async (silent = false) => {
        if (silent) setIsRefreshing(true);
        else setIsLoading(true);
        setErrorMsg("");

        try {
            const res = await adminApiService.getDashboard();
            if (res.ok) {
                setDashboardData(res.data);
            } else if (res.status === 401 || res.status === 403) {
                onAdminLogout();
            } else {
                setErrorMsg(res.data?.message || "Failed to load dashboard data.");
            }
        } catch {
            setErrorMsg("Unable to connect to the backend server.");
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    };

    useEffect(() => {
        loadDashboard(false);
    }, []);

    useEffect(() => {
        if (!dashboardData?.stats) return;
        const raf = requestAnimationFrame(() => {
            setAnimatedStats({
                totalRevenue: dashboardData.stats.totalRevenue || 0,
                totalOrders: dashboardData.stats.totalOrders || 0,
                activeReturnsCount: dashboardData.stats.activeReturnsCount || 0,
                totalCustomers: dashboardData.stats.totalCustomers || 0
            });
        });
        return () => cancelAnimationFrame(raf);
    }, [dashboardData]);

    const openQuickEditModal = (order) => {
        setEditingOrder(order);
        setEditStatus(order.status || "Processing");
        setEditReturnDays(
            typeof order.returnWindowDays === "number" ? String(order.returnWindowDays) : "7"
        );
        setEditAdminNotes(order.adminNotes || "");
    };

    const handleSaveOrderOverride = async (e) => {
        e.preventDefault();
        if (!editingOrder || isSavingOrder) return;

        setIsSavingOrder(true);
        try {
            const res = await adminApiService.updateOrderAdmin(editingOrder.orderId, {
                status: editStatus,
                returnWindowDays: editReturnDays === "" ? null : Number(editReturnDays),
                adminNotes: editAdminNotes
            });
            if (res.ok) {
                setEditingOrder(null);
                await loadDashboard(true);
            } else {
                alert(res.data?.message || "Failed to update order.");
            }
        } catch {
            alert("Server error updating order.");
        } finally {
            setIsSavingOrder(false);
        }
    };

    const stats = dashboardData?.stats || {
        totalRevenue: 0,
        todayRevenue: 0,
        avgOrderValue: 0,
        totalOrders: 0,
        activeOrdersCount: 0,
        deliveredOrdersCount: 0,
        cancelledOrdersCount: 0,
        activeReturnsCount: 0,
        completedReturnsCount: 0,
        totalCustomers: 0,
        udharEligibleUsers: 0,
        dbProductsCount: 0,
        activeCouponsCount: 0
    };

    const dailyTrend = dashboardData?.dailyTrend || [];
    const maxDayRevenue = Math.max(1, ...dailyTrend.map((d) => d.revenue));
    const topWeeklyProducts = dashboardData?.topWeeklyProducts || [];
    const topCustomers = dashboardData?.topCustomers || [];
    const returnQueue = dashboardData?.returnQueue || [];
    const totalCatalogProducts = Math.max(stats.dbProductsCount, staticCatalogCount);

    const navSections = [
        {
            heading: "Overview",
            items: [
                {
                    id: "dashboard",
                    label: "Executive Dashboard",
                    subtitle: "Revenue, trends & top ranks",
                    icon: LayoutDashboard
                }
            ]
        },
        {
            heading: "Store Management",
            items: [
                {
                    id: "orders",
                    label: "Orders & Returns",
                    subtitle: "Fulfillment & 7-day policy",
                    icon: ClipboardList,
                    badge: stats.totalOrders
                },
                {
                    id: "products",
                    label: "Products Catalog",
                    subtitle: "Min 3 photos & stock",
                    icon: Package,
                    badge: totalCatalogProducts
                },
                {
                    id: "customers",
                    label: "Customer Details",
                    subtitle: "Profiles & Udhar status",
                    icon: Users,
                    badge: stats.totalCustomers
                },
                {
                    id: "coupons",
                    label: "Coupons & Alerts",
                    subtitle: "Create & push promo cards",
                    icon: Ticket,
                    badge: stats.activeCouponsCount
                }
            ]
        }
    ];

    const pageHeaderMap = {
        dashboard: {
            title: "Executive Dashboard",
            subtitle: "Live revenue metrics, top weekly sellers & customer leaderboard"
        },
        orders: {
            title: "Orders & Returns Management",
            subtitle: "Manage delivery statuses, return/exchange requests & custom return windows"
        },
        products: {
            title: "Products Details & Catalog",
            subtitle: "Add or update products with minimum 3 images and return/exchange policies"
        },
        customers: {
            title: "Customer Details & Udhar",
            subtitle: "View registered customers, order volume, total spend & Udhar unlock status"
        },
        coupons: {
            title: "Coupons & Notification Center",
            subtitle: "Create promo codes and push reward cards straight to customers' Alerts"
        }
    };

    const activeHeader = pageHeaderMap[activeNav] || pageHeaderMap.dashboard;

    return (
        <div className="adm-shell">
            {isMobileSidebarOpen && (
                <div
                    className="adm-sidebar-backdrop"
                    onClick={() => setIsMobileSidebarOpen(false)}
                />
            )}

            {/* Redesigned Executive Sidebar */}
            <aside className={`adm-sidebar ${isMobileSidebarOpen ? "open" : ""}`}>
                <div className="adm-sidebar-brand">
                    <div className="adm-brand-logo-wrap">
                        <img src={WebImage.WebsiteLogo} alt="Kisan SuperMall" />
                    </div>
                    <div className="adm-brand-copy">
                        <strong>Kisan SuperMall</strong>
                        <span>Enterprise Admin</span>
                    </div>
                    <button
                        type="button"
                        className="adm-mobile-close-nav"
                        onClick={() => setIsMobileSidebarOpen(false)}
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Live Website Card Inside Sidebar */}
                <button
                    type="button"
                    className="adm-live-site-card"
                    onClick={onOpenStorefront}
                >
                    <div className="adm-live-site-icon">
                        <Globe size={17} />
                    </div>
                    <div className="adm-live-site-copy">
                        <strong>
                            Kisan SuperMall Website <span className="adm-live-dot" />
                        </strong>
                        <small>Open live customer storefront</small>
                    </div>
                    <ArrowUpRight size={16} className="adm-live-arrow" />
                </button>

                {/* Grouped Navigation Sections */}
                <div className="adm-sidebar-scroll">
                    {navSections.map((group) => (
                        <div key={group.heading} className="adm-nav-group">
                            <span className="adm-nav-group-label">{group.heading}</span>
                            <div className="adm-nav-group-list">
                                {group.items.map((item) => {
                                    const IconComponent = item.icon;
                                    const isActive = activeNav === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            className={`adm-nav-btn ${isActive ? "active" : ""}`}
                                            onClick={() => {
                                                setActiveNav(item.id);
                                                setIsMobileSidebarOpen(false);
                                            }}
                                        >
                                            <div className="adm-nav-icon-box">
                                                <IconComponent size={17} />
                                            </div>
                                            <div className="adm-nav-text">
                                                <span className="adm-nav-label">{item.label}</span>
                                                <small className="adm-nav-sub">{item.subtitle}</small>
                                            </div>
                                            {typeof item.badge === "number" && item.badge > 0 && (
                                                <span className="adm-nav-pill">{item.badge}</span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="adm-sidebar-footer">
                    <div className="adm-admin-chip">
                        <div className="adm-admin-avatar">
                            {(admin?.name || "A").charAt(0).toUpperCase()}
                        </div>
                        <div className="adm-admin-meta">
                            <strong>{admin?.name || "SuperMall Admin"}</strong>
                            <small>{admin?.email}</small>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="adm-logout-btn"
                        onClick={onAdminLogout}
                    >
                        <LogOut size={15} />
                        <span>Sign Out Safely</span>
                    </button>
                </div>
            </aside>

            {/* Main Content Area */}
            <div className="adm-main-area">
                <header className="adm-topbar">
                    <div className="adm-topbar-left">
                        <button
                            type="button"
                            className="adm-hamburger-btn"
                            onClick={() => setIsMobileSidebarOpen(true)}
                            aria-label="Open menu"
                        >
                            <Menu size={20} />
                        </button>
                        <div>
                            <h1>{activeHeader.title}</h1>
                            <p>{activeHeader.subtitle}</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="adm-refresh-btn"
                        onClick={() => loadDashboard(true)}
                        disabled={isRefreshing || isLoading}
                    >
                        <RefreshCw size={15} className={isRefreshing ? "adm-spin" : ""} />
                        <span>{isRefreshing ? "Syncing..." : "Refresh"}</span>
                    </button>
                </header>

                {errorMsg && (
                    <div className="adm-dash-error">
                        <span>{errorMsg}</span>
                    </div>
                )}

                <main className="adm-content-body">
                    {activeNav === "dashboard" &&
                        (isLoading ? (
                            <div className="adm-kpi-grid">
                                {[1, 2, 3, 4].map((n) => (
                                    <div
                                        key={n}
                                        className="skeleton-box"
                                        style={{ height: "136px", borderRadius: "18px" }}
                                    />
                                ))}
                            </div>
                        ) : (
                            <>
                                <section className="adm-kpi-grid">
                                    <div className="adm-kpi-card">
                                        <div className="adm-kpi-top">
                                            <span>Total Revenue</span>
                                            <div className="adm-kpi-icon emerald">
                                                <IndianRupee size={18} />
                                            </div>
                                        </div>
                                        <strong className="adm-kpi-number">
                                            <RollingNumber
                                                value={animatedStats.totalRevenue}
                                                prefix="₹"
                                                compactCurrency={true}
                                            />
                                        </strong>
                                        <span
                                            className="adm-exact-total-line"
                                            title={`Exact Total: ₹${Number(
                                                stats.totalRevenue || 0
                                            ).toLocaleString("en-IN")}`}
                                        >
                                            Exact: ₹
                                            {Number(stats.totalRevenue || 0).toLocaleString(
                                                "en-IN"
                                            )}
                                        </span>
                                        <small className="positive">
                                            +{formatCompactMoney(stats.todayRevenue, true)} today ·
                                            Avg {formatCompactMoney(stats.avgOrderValue, true)}
                                        </small>
                                    </div>

                                    <div className="adm-kpi-card">
                                        <div className="adm-kpi-top">
                                            <span>Total Orders</span>
                                            <div className="adm-kpi-icon blue">
                                                <ShoppingBag size={18} />
                                            </div>
                                        </div>
                                        <strong className="adm-kpi-number">
                                            <RollingNumber
                                                value={animatedStats.totalOrders}
                                                formatCommas={true}
                                            />
                                        </strong>
                                        <small>
                                            {stats.activeOrdersCount} active ·{" "}
                                            {stats.deliveredOrdersCount} delivered
                                        </small>
                                    </div>

                                    <div className="adm-kpi-card">
                                        <div className="adm-kpi-top">
                                            <span>Returns & Exchanges</span>
                                            <div className="adm-kpi-icon amber">
                                                <RotateCcw size={18} />
                                            </div>
                                        </div>
                                        <strong className="adm-kpi-number">
                                            <RollingNumber
                                                value={animatedStats.activeReturnsCount}
                                                formatCommas={true}
                                            />
                                        </strong>
                                        <small>
                                            {stats.completedReturnsCount} completed · 7-day default
                                            window
                                        </small>
                                    </div>

                                    <div className="adm-kpi-card">
                                        <div className="adm-kpi-top">
                                            <span>Customers & Products</span>
                                            <div className="adm-kpi-icon purple">
                                                <Users size={18} />
                                            </div>
                                        </div>
                                        <strong className="adm-kpi-number">
                                            <RollingNumber
                                                value={animatedStats.totalCustomers}
                                                suffix=" Users"
                                                formatCommas={true}
                                            />
                                        </strong>
                                        <small>
                                            {stats.udharEligibleUsers} Udhar-unlocked ·{" "}
                                            {totalCatalogProducts} products
                                        </small>
                                    </div>
                                </section>

                                <section className="adm-analytics-grid">
                                    <div className="adm-panel-card">
                                        <div className="adm-panel-head">
                                            <div>
                                                <h3>
                                                    <TrendingUp size={17} /> Last 7 Days Revenue
                                                </h3>
                                                <span>Daily non-cancelled order volume</span>
                                            </div>
                                        </div>

                                        <div className="adm-bar-chart">
                                            {dailyTrend.map((day, idx) => {
                                                const heightPct = Math.max(
                                                    8,
                                                    Math.round((day.revenue / maxDayRevenue) * 100)
                                                );
                                                return (
                                                    <div key={idx} className="adm-bar-col">
                                                        <span
                                                            className="adm-bar-val"
                                                            title={`₹${Number(
                                                                day.revenue || 0
                                                            ).toLocaleString("en-IN")}`}
                                                        >
                                                            {formatCompactMoney(day.revenue, true)}
                                                        </span>
                                                        <div className="adm-bar-track">
                                                            <div
                                                                className="adm-bar-fill"
                                                                style={{ height: `${heightPct}%` }}
                                                            />
                                                        </div>
                                                        <strong className="adm-bar-day">
                                                            {day.label}
                                                        </strong>
                                                        <small className="adm-bar-date">
                                                            {day.date}
                                                        </small>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div className="adm-panel-card">
                                        <div className="adm-panel-head">
                                            <div>
                                                <h3>Fulfillment Breakdown</h3>
                                                <span>Current order distribution</span>
                                            </div>
                                        </div>

                                        <div className="adm-breakdown-list">
                                            <div className="adm-breakdown-row">
                                                <span className="dot processing" />
                                                <span className="label">
                                                    Active (Processing / Transit)
                                                </span>
                                                <strong>{stats.activeOrdersCount}</strong>
                                            </div>
                                            <div className="adm-breakdown-row">
                                                <span className="dot delivered" />
                                                <span className="label">Delivered</span>
                                                <strong>{stats.deliveredOrdersCount}</strong>
                                            </div>
                                            <div className="adm-breakdown-row">
                                                <span className="dot returns" />
                                                <span className="label">
                                                    Active Return / Exchange
                                                </span>
                                                <strong>{stats.activeReturnsCount}</strong>
                                            </div>
                                            <div className="adm-breakdown-row">
                                                <span className="dot completed" />
                                                <span className="label">
                                                    Refunded / Exchanged
                                                </span>
                                                <strong>{stats.completedReturnsCount}</strong>
                                            </div>
                                            <div className="adm-breakdown-row">
                                                <span className="dot cancelled" />
                                                <span className="label">Cancelled</span>
                                                <strong>{stats.cancelledOrdersCount}</strong>
                                            </div>
                                        </div>
                                    </div>
                                </section>

                                <section className="adm-leaderboards-grid">
                                    <div className="adm-panel-card">
                                        <div className="adm-panel-head">
                                            <div>
                                                <h3>
                                                    <Award size={17} color="#d97706" /> Top 5
                                                    Selling Products (This Week)
                                                </h3>
                                                <span>Ordered from highest to lowest units sold</span>
                                            </div>
                                            <span className="adm-sort-tag">Max → Min</span>
                                        </div>

                                        {topWeeklyProducts.length === 0 ? (
                                            <p className="adm-empty-note">
                                                No product sales recorded in the last 7 days.
                                            </p>
                                        ) : (
                                            <div className="adm-rank-list">
                                                {topWeeklyProducts.map((item, idx) => (
                                                    <div key={item.id} className="adm-rank-row">
                                                        <span
                                                            className={`adm-rank-badge rank-${idx + 1}`}
                                                        >
                                                            #{idx + 1}
                                                        </span>
                                                        <div className="adm-rank-thumb">
                                                            {item.image ? (
                                                                <img
                                                                    src={item.image}
                                                                    alt={item.name}
                                                                />
                                                            ) : (
                                                                <Package size={16} />
                                                            )}
                                                        </div>
                                                        <div className="adm-rank-info">
                                                            <strong>{item.name}</strong>
                                                            <small>
                                                                {item.ordersCount}{" "}
                                                                {item.ordersCount === 1
                                                                    ? "order"
                                                                    : "orders"}{" "}
                                                                ·{" "}
                                                                {formatCompactMoney(
                                                                    item.unitPrice,
                                                                    true
                                                                )}
                                                                /unit
                                                            </small>
                                                        </div>
                                                        <div className="adm-rank-metric">
                                                            <strong>{item.unitsSold} sold</strong>
                                                            <span
                                                                title={`₹${Number(
                                                                    item.revenue || 0
                                                                ).toLocaleString("en-IN")}`}
                                                            >
                                                                {formatCompactMoney(
                                                                    item.revenue,
                                                                    false
                                                                )}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="adm-panel-card">
                                        <div className="adm-panel-head">
                                            <div>
                                                <h3>
                                                    <Crown size={17} color="#065f46" /> Top 5
                                                    Customers
                                                </h3>
                                                <span>
                                                    Ordered from highest to lowest total spend
                                                </span>
                                            </div>
                                            <span className="adm-sort-tag">Max → Min</span>
                                        </div>

                                        {topCustomers.length === 0 ? (
                                            <p className="adm-empty-note">
                                                No customer orders recorded yet.
                                            </p>
                                        ) : (
                                            <div className="adm-rank-list">
                                                {topCustomers.map((cust, idx) => (
                                                    <div key={cust.email} className="adm-rank-row">
                                                        <span
                                                            className={`adm-rank-badge rank-${idx + 1}`}
                                                        >
                                                            #{idx + 1}
                                                        </span>
                                                        <div className="adm-cust-avatar">
                                                            {(cust.name || "U")
                                                                .charAt(0)
                                                                .toUpperCase()}
                                                        </div>
                                                        <div className="adm-rank-info">
                                                            <strong>
                                                                {cust.name}
                                                                {cust.totalOrders > 10 && (
                                                                    <span className="adm-udhar-tag">
                                                                        Udhar
                                                                    </span>
                                                                )}
                                                            </strong>
                                                            <small>{cust.email}</small>
                                                        </div>
                                                        <div className="adm-rank-metric">
                                                            <strong
                                                                title={`₹${Number(
                                                                    cust.totalSpent || 0
                                                                ).toLocaleString("en-IN")}`}
                                                            >
                                                                {formatCompactMoney(
                                                                    cust.totalSpent,
                                                                    false
                                                                )}
                                                            </strong>
                                                            <span>
                                                                {cust.totalOrders}{" "}
                                                                {cust.totalOrders === 1
                                                                    ? "order"
                                                                    : "orders"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </section>

                                {returnQueue.length > 0 && (
                                    <section className="adm-panel-card">
                                        <div className="adm-panel-head">
                                            <div>
                                                <h3>
                                                    <RotateCcw size={17} /> Active Return & Exchange
                                                    Queue
                                                </h3>
                                                <span>
                                                    Manage pickups, refunds, or custom return windows
                                                </span>
                                            </div>
                                        </div>

                                        <div className="adm-table-wrap">
                                            <table className="adm-table">
                                                <thead>
                                                    <tr>
                                                        <th>Order ID</th>
                                                        <th>Customer</th>
                                                        <th>Type & Reason</th>
                                                        <th>Status</th>
                                                        <th>Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {returnQueue.map((ord) => (
                                                        <tr key={ord._id}>
                                                            <td>
                                                                <strong>#{ord.orderId}</strong>
                                                            </td>
                                                            <td>{ord.userEmail}</td>
                                                            <td>
                                                                <span className="adm-rx-type">
                                                                    {ord.returnRequest?.type ===
                                                                    "exchange"
                                                                        ? "Exchange"
                                                                        : "Return"}
                                                                </span>{" "}
                                                                · {ord.returnRequest?.reason || "—"}
                                                            </td>
                                                            <td>
                                                                <span
                                                                    className={`adm-status-pill ${ord.status
                                                                        .toLowerCase()
                                                                        .replace(/\s+/g, "-")}`}
                                                                >
                                                                    {ord.status}
                                                                </span>
                                                            </td>
                                                            <td>
                                                                <button
                                                                    type="button"
                                                                    className="adm-table-btn"
                                                                    onClick={() =>
                                                                        openQuickEditModal(ord)
                                                                    }
                                                                >
                                                                    <SlidersHorizontal size={13} />{" "}
                                                                    Manage
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </section>
                                )}
                            </>
                        ))}

                    {activeNav === "orders" && (
                        <AdminOrdersPage
                            onUnauthorized={onAdminLogout}
                            onDataMutated={() => loadDashboard(true)}
                        />
                    )}

                    {activeNav === "products" && (
                        <AdminProductsPage
                            onUnauthorized={onAdminLogout}
                            onDataMutated={() => loadDashboard(true)}
                        />
                    )}

                    {activeNav === "customers" && (
                        <AdminCustomersPage onUnauthorized={onAdminLogout} />
                    )}

                    {activeNav === "coupons" && (
                        <AdminCouponsPage
                            onUnauthorized={onAdminLogout}
                            onDataMutated={() => loadDashboard(true)}
                        />
                    )}
                </main>
            </div>

            {editingOrder && (
                <div
                    className="adm-modal-backdrop"
                    onClick={() => !isSavingOrder && setEditingOrder(null)}
                >
                    <div className="adm-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="adm-modal-head">
                            <h3>Manage Order #{editingOrder.orderId}</h3>
                            <button
                                type="button"
                                onClick={() => setEditingOrder(null)}
                                disabled={isSavingOrder}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveOrderOverride} className="adm-modal-form">
                            <div className="adm-modal-field">
                                <label>Order / Return Status</label>
                                <select
                                    value={editStatus}
                                    onChange={(e) => setEditStatus(e.target.value)}
                                    disabled={isSavingOrder}
                                >
                                    {ORDER_STATUS_OPTIONS.map((st) => (
                                        <option key={st} value={st}>
                                            {st}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="adm-modal-field">
                                <label>Return / Exchange Window (Days after delivery)</label>
                                <input
                                    type="number"
                                    min="0"
                                    max="60"
                                    value={editReturnDays}
                                    onChange={(e) => setEditReturnDays(e.target.value)}
                                    disabled={isSavingOrder}
                                    required
                                />
                                <small className="adm-helper-text">
                                    Default is 7 days. Set to 0 to mark this order non-returnable.
                                </small>
                            </div>

                            <div className="adm-modal-field">
                                <label>Admin Internal Note (Optional)</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Extended return window per customer call"
                                    value={editAdminNotes}
                                    onChange={(e) => setEditAdminNotes(e.target.value)}
                                    disabled={isSavingOrder}
                                />
                            </div>

                            <div className="adm-modal-actions">
                                <button
                                    type="button"
                                    className="adm-btn-secondary"
                                    onClick={() => setEditingOrder(null)}
                                    disabled={isSavingOrder}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="adm-primary-btn"
                                    disabled={isSavingOrder}
                                >
                                    {isSavingOrder ? "Saving..." : "Save Order Changes"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}