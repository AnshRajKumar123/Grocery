import React, { useState, useEffect, useMemo } from "react";
import "../styles/NotificationCenter.css";
import { apiService } from "../services/api";
import {
    X,
    Bell,
    Gift,
    ShoppingBag,
    CheckCircle2,
    LogIn,
    LogOut,
    Unlock,
    Copy,
    Check,
    Truck,
    Sparkles,
    Wallet,
    CheckCheck,
    Trash2,
    XCircle
} from "lucide-react";

const COUPON_NOTIFICATION_TYPES = new Set([
    "welcome_coupon",
    "milestone_coupon",
    "admin_coupon"
]);

export default function NotificationCenter({
    isOpen,
    onClose,
    user,
    onOpenAuth,
    onTrackOrder,
    onUnreadChange
}) {
    const [notifications, setNotifications] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [activeFilter, setActiveFilter] = useState("all");
    const [copiedCode, setCopiedCode] = useState("");

    useEffect(() => {
        if (!isOpen || !user?.email) return;

        const loadNotifications = async () => {
            setIsLoading(true);
            try {
                const res = await apiService.getNotifications(user.email);
                if (res.ok) {
                    const list = res.data.notifications || [];
                    setNotifications(list);
                    if (onUnreadChange) {
                        onUnreadChange(res.data.unreadCount ?? 0);
                    }
                }
            } catch (err) {
                console.error("Failed to fetch notifications:", err);
            } finally {
                setIsLoading(false);
            }
        };

        loadNotifications();
    }, [isOpen, user?.email]);

    const handleMarkAllRead = async () => {
        if (!user?.email) return;
        try {
            const res = await apiService.markAllNotificationsRead(user.email);
            if (res.ok) {
                setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                if (onUnreadChange) onUnreadChange(0);
            }
        } catch (err) {
            console.error("Failed to mark read:", err);
        }
    };

    const handleClearActivity = async () => {
        if (!user?.email) return;
        try {
            const res = await apiService.clearActivityNotifications(user.email);
            if (res.ok) {
                setNotifications((prev) =>
                    prev.filter((n) => COUPON_NOTIFICATION_TYPES.has(n.type))
                );
            }
        } catch (err) {
            console.error("Failed to clear activity:", err);
        }
    };

    const handleCopyCoupon = (code) => {
        if (!code) return;
        navigator.clipboard?.writeText(code);
        setCopiedCode(code);
        setTimeout(() => setCopiedCode(""), 1800);
    };

    const filteredNotifications = useMemo(() => {
        if (activeFilter === "coupons") {
            return notifications.filter((n) => COUPON_NOTIFICATION_TYPES.has(n.type));
        }
        if (activeFilter === "activity") {
            return notifications.filter((n) => !COUPON_NOTIFICATION_TYPES.has(n.type));
        }
        return notifications;
    }, [notifications, activeFilter]);

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    const formatTimestamp = (dateStr) => {
        const date = new Date(dateStr);
        const diffMs = Date.now() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);

        if (diffMins < 1) return "Just now";
        if (diffMins < 60) return `${diffMins}m ago`;
        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `${diffHours}h ago`;

        return date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit"
        });
    };

    const renderTypeIcon = (type) => {
        switch (type) {
            case "welcome_coupon":
            case "milestone_coupon":
            case "admin_coupon":
                return <Gift size={18} />;
            case "order_placed":
                return <ShoppingBag size={18} />;
            case "order_arrived":
                return <CheckCircle2 size={18} />;
            case "udhar_unlocked":
                return <Unlock size={18} />;
            case "login":
                return <LogIn size={18} />;
            case "logout":
                return <LogOut size={18} />;
            case "order_cancelled":
                return <XCircle size={18} />;
            case "udhar_settled":
                return <CheckCircle2 size={18} />;
            case "account_banned":
                return <Ban size={18} />;
            case "udhar_updated":
                return <Wallet size={18} />;
            default:
                return <Bell size={18} />;
        }
    };

    if (!isOpen) return null;

    return (
        <div className="notif-backdrop" onClick={onClose}>
            <aside
                className="notif-drawer-panel"
                onClick={(e) => e.stopPropagation()}
                aria-label="Notification Center"
            >
                {/* Header */}
                <div className="notif-header">
                    <div className="notif-header-title">
                        <div className="notif-header-icon">
                            <Bell size={18} />
                        </div>
                        <div>
                            <h3>Notifications & Rewards</h3>
                            <span>
                                {user
                                    ? `${unreadCount} unread alert${unreadCount === 1 ? "" : "s"}`
                                    : "Sign in to view your alerts"}
                            </span>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="notif-close-btn"
                        onClick={onClose}
                        aria-label="Close notifications"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Guest State */}
                {!user ? (
                    <div className="notif-empty-state">
                        <div className="notif-empty-circle">
                            <Bell size={30} />
                        </div>
                        <h4>Login to See Your Alerts</h4>
                        <p>
                            Track login activity, order arrivals, Udhar unlock status, and your
                            unlocked coupon cards.
                        </p>
                        <button
                            type="button"
                            className="notif-signin-cta"
                            onClick={() => {
                                onClose();
                                onOpenAuth();
                            }}
                        >
                            Sign In / Create Account
                        </button>
                    </div>
                ) : (
                    <>
                        {/* Filter Pills & Quick Controls */}
                        <div className="notif-toolbar">
                            <div className="notif-filter-pills">
                                {[
                                    { id: "all", label: "All" },
                                    { id: "coupons", label: "Coupons" },
                                    { id: "activity", label: "Orders & Logins" }
                                ].map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        className={`notif-pill-tab ${activeFilter === tab.id ? "active" : ""
                                            }`}
                                        onClick={() => setActiveFilter(tab.id)}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            {notifications.length > 0 && (
                                <div className="notif-toolbar-actions">
                                    {unreadCount > 0 && (
                                        <button
                                            type="button"
                                            className="notif-mini-action"
                                            onClick={handleMarkAllRead}
                                            title="Mark all as read"
                                        >
                                            <CheckCheck size={14} /> Read all
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="notif-mini-action danger"
                                        onClick={handleClearActivity}
                                        title="Clear activity logs"
                                    >
                                        <Trash2 size={13} /> Clear logs
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Body List */}
                        <div className="notif-feed-list">
                            {isLoading ? (
                                [1, 2, 3, 4].map((n) => (
                                    <div
                                        key={n}
                                        className="skeleton-box"
                                        style={{
                                            width: "100%",
                                            height: "92px",
                                            borderRadius: "16px"
                                        }}
                                    />
                                ))
                            ) : filteredNotifications.length === 0 ? (
                                <div className="notif-empty-state">
                                    <div className="notif-empty-circle">
                                        <Sparkles size={28} />
                                    </div>
                                    <h4>No Alerts Here Yet</h4>
                                    <p>
                                        Order updates, login alerts, and coupon cards will appear
                                        here automatically.
                                    </p>
                                </div>
                            ) : (
                                filteredNotifications.map((item) => {
                                    const hasCoupon =
                                        COUPON_NOTIFICATION_TYPES.has(item.type) &&
                                        item.coupon?.code;
                                    const minOrd = Number(item.coupon?.minOrderAmount) || 0;

                                    return (
                                        <article
                                            key={item._id}
                                            className={`notif-card type-${item.type} ${!item.isRead ? "unread" : ""
                                                }`}
                                        >
                                            <div className={`notif-type-badge ${item.type}`}>
                                                {renderTypeIcon(item.type)}
                                            </div>

                                            <div className="notif-card-body">
                                                <div className="notif-card-top">
                                                    <h5>{item.title}</h5>
                                                    <span className="notif-time">
                                                        {formatTimestamp(item.createdAt)}
                                                    </span>
                                                </div>

                                                <p>{item.message}</p>

                                                {/* Coupon Ticket Card */}
                                                {hasCoupon && (
                                                    <div className="notif-coupon-ticket">
                                                        <div className="notif-coupon-left">
                                                            <span className="notif-coupon-off">
                                                                {item.coupon.discountPercent}% OFF
                                                                {minOrd > 0
                                                                    ? ` · Min ₹${minOrd}`
                                                                    : ""}
                                                            </span>
                                                            <strong className="notif-coupon-code">
                                                                {item.coupon.code}
                                                            </strong>
                                                            <small>
                                                                {item.coupon.label ||
                                                                    `${item.coupon.discountPercent}% OFF Reward`}
                                                            </small>
                                                        </div>

                                                        <button
                                                            type="button"
                                                            className={`notif-copy-coupon-btn ${copiedCode === item.coupon.code
                                                                ? "copied"
                                                                : ""
                                                                }`}
                                                            onClick={() =>
                                                                handleCopyCoupon(item.coupon.code)
                                                            }
                                                        >
                                                            {copiedCode === item.coupon.code ? (
                                                                <>
                                                                    <Check size={14} /> Copied
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Copy size={14} /> Copy Code
                                                                </>
                                                            )}
                                                        </button>
                                                    </div>
                                                )}

                                                {/* Order Quick Track / View Pill */}
                                                {item.orderId && (
                                                    <div className="notif-order-footer">
                                                        <span className="notif-order-id-chip">
                                                            ID: #{item.orderId}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            className="notif-track-link"
                                                            onClick={() => {
                                                                onClose();
                                                                onTrackOrder(item.orderId);
                                                            }}
                                                        >
                                                            <Truck size={13} /> Track Order
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </article>
                                    );
                                })
                            )}
                        </div>
                    </>
                )}
            </aside>
        </div>
    );
}