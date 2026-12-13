import React, { useState, useEffect } from "react";
import {
    Ticket,
    Plus,
    Send,
    Bell,
    Trash2,
    Power,
    CheckCircle2,
    AlertCircle,
    Users,
    User
} from "lucide-react";
import { adminApiService } from "../services/adminApi";
import "../adminStyles/AdminCouponsPage.css";

export default function AdminCouponsPage({ onUnauthorized, onDataMutated }) {
    const [coupons, setCoupons] = useState([]);
    const [couponNotifications, setCouponNotifications] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    const [code, setCode] = useState("");
    const [discountPercent, setDiscountPercent] = useState("15");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [minOrderAmount, setMinOrderAmount] = useState("0");
    const [targetType, setTargetType] = useState("all");
    const [targetEmail, setTargetEmail] = useState("");
    const [notifyCustomers, setNotifyCustomers] = useState(true);

    const [isCreating, setIsCreating] = useState(false);
    const [feedbackMsg, setFeedbackMsg] = useState({ type: "", text: "" });

    const loadCoupons = async () => {
        setIsLoading(true);
        try {
            const res = await adminApiService.getCoupons();
            if (res.ok) {
                setCoupons(res.data.coupons || []);
                setCouponNotifications(res.data.couponNotifications || []);
            } else if (res.status === 401 || res.status === 403) {
                onUnauthorized();
            }
        } catch (err) {
            console.error("Failed to fetch coupons:", err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadCoupons();
    }, []);

    const handleCreateCoupon = async (e) => {
        e.preventDefault();
        if (isCreating) return;
        setFeedbackMsg({ type: "", text: "" });

        setIsCreating(true);
        try {
            const res = await adminApiService.createCoupon({
                code: code.trim().toUpperCase(),
                discountPercent: Number(discountPercent),
                title: title.trim(),
                description: description.trim(),
                minOrderAmount: Number(minOrderAmount) || 0,
                targetType,
                targetEmail: targetType === "specific" ? targetEmail.trim() : "",
                notifyCustomers
            });

            if (res.ok) {
                setFeedbackMsg({ type: "success", text: res.data.message });
                setCode("");
                setTitle("");
                setDescription("");
                setMinOrderAmount("0");
                setTargetEmail("");
                await loadCoupons();
                if (onDataMutated) onDataMutated();
            } else {
                setFeedbackMsg({
                    type: "error",
                    text: res.data?.message || "Failed to create coupon."
                });
            }
        } catch {
            setFeedbackMsg({ type: "error", text: "Server error creating coupon." });
        } finally {
            setIsCreating(false);
        }
    };

    const handleToggleCoupon = async (id) => {
        try {
            const res = await adminApiService.toggleCouponStatus(id);
            if (res.ok) {
                await loadCoupons();
                if (onDataMutated) onDataMutated();
            }
        } catch {
            alert("Failed to update coupon status.");
        }
    };

    const handleDeleteCoupon = async (coupon) => {
        if (!window.confirm(`Delete coupon "${coupon.code}"?`)) return;
        try {
            const res = await adminApiService.deleteCoupon(coupon._id);
            if (res.ok) {
                await loadCoupons();
                if (onDataMutated) onDataMutated();
            }
        } catch {
            alert("Failed to delete coupon.");
        }
    };

    return (
        <div className="acp-layout-grid">
            <section className="acp-panel-card">
                <div className="acp-panel-head">
                    <div>
                        <h3>
                            <Plus size={18} /> Create & Push Coupon
                        </h3>
                        <span>Generate a promo code and send it straight to Notification Center</span>
                    </div>
                </div>

                {feedbackMsg.text && (
                    <div className={`acp-banner ${feedbackMsg.type}`}>
                        {feedbackMsg.type === "success" ? (
                            <CheckCircle2 size={15} />
                        ) : (
                            <AlertCircle size={15} />
                        )}
                        <span>{feedbackMsg.text}</span>
                    </div>
                )}

                <form onSubmit={handleCreateCoupon} className="acp-form">
                    <div className="acp-duo-row">
                        <div className="acp-field">
                            <label>Coupon Code</label>
                            <input
                                type="text"
                                placeholder="e.g. HARVEST20"
                                value={code}
                                onChange={(e) => setCode(e.target.value.toUpperCase())}
                                disabled={isCreating}
                                required
                            />
                        </div>
                        <div className="acp-field">
                            <label>Discount (%)</label>
                            <input
                                type="number"
                                min="1"
                                max="90"
                                value={discountPercent}
                                onChange={(e) => setDiscountPercent(e.target.value)}
                                disabled={isCreating}
                                required
                            />
                        </div>
                    </div>

                    <div className="acp-field">
                        <label>Notification Card Title</label>
                        <input
                            type="text"
                            placeholder="e.g. Weekend Harvest Special: 20% OFF!"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            disabled={isCreating}
                            required
                        />
                    </div>

                    <div className="acp-field">
                        <label>Offer Description</label>
                        <textarea
                            rows="2"
                            placeholder="e.g. Save 20% on seeds, fertilizers & daily essentials."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            disabled={isCreating}
                            required
                        />
                    </div>

                    <div className="acp-duo-row">
                        <div className="acp-field">
                            <label>Min Order (₹)</label>
                            <input
                                type="number"
                                min="0"
                                value={minOrderAmount}
                                onChange={(e) => setMinOrderAmount(e.target.value)}
                                disabled={isCreating}
                            />
                        </div>
                        <div className="acp-field">
                            <label>Audience</label>
                            <select
                                value={targetType}
                                onChange={(e) => setTargetType(e.target.value)}
                                disabled={isCreating}
                            >
                                <option value="all">All Customers</option>
                                <option value="specific">Specific Customer Email</option>
                            </select>
                        </div>
                    </div>

                    {targetType === "specific" && (
                        <div className="acp-field">
                            <label>Customer Email Address</label>
                            <input
                                type="email"
                                placeholder="customer@example.com"
                                value={targetEmail}
                                onChange={(e) => setTargetEmail(e.target.value)}
                                disabled={isCreating}
                                required
                            />
                        </div>
                    )}

                    <label className="acp-checkbox-row">
                        <input
                            type="checkbox"
                            checked={notifyCustomers}
                            onChange={(e) => setNotifyCustomers(e.target.checked)}
                            disabled={isCreating}
                        />
                        <span>Push coupon card to customers' Notification Center immediately</span>
                    </label>

                    <button type="submit" className="acp-submit-btn" disabled={isCreating}>
                        <Send size={15} />
                        <span>{isCreating ? "Publishing..." : "Create & Send Coupon"}</span>
                    </button>
                </form>
            </section>

            <div className="acp-right-stack">
                <section className="acp-panel-card">
                    <div className="acp-panel-head">
                        <div>
                            <h3>
                                <Ticket size={18} /> All Created Coupons ({coupons.length})
                            </h3>
                            <span>Manage active and paused store promo codes</span>
                        </div>
                    </div>

                    {isLoading ? (
                        <div
                            className="skeleton-box"
                            style={{ height: "140px", borderRadius: "14px" }}
                        />
                    ) : coupons.length === 0 ? (
                        <p className="acp-empty-note">
                            No custom admin coupons created yet. Use the form on the left to publish
                            one!
                        </p>
                    ) : (
                        <div className="acp-coupons-list">
                            {coupons.map((cp) => (
                                <div
                                    key={cp._id}
                                    className={`acp-coupon-ticket ${cp.isActive ? "" : "paused"}`}
                                >
                                    <div className="acp-ticket-main">
                                        <div className="acp-ticket-top">
                                            <strong className="acp-code-badge">{cp.code}</strong>
                                            <span className="acp-off-pill">
                                                {cp.discountPercent}% OFF
                                            </span>
                                            <span
                                                className={`acp-state-pill ${
                                                    cp.isActive ? "active" : "paused"
                                                }`}
                                            >
                                                {cp.isActive ? "Active" : "Paused"}
                                            </span>
                                        </div>
                                        <h4>{cp.title}</h4>
                                        <p>{cp.description}</p>
                                        <small>
                                            {cp.targetType === "specific" ? (
                                                <>
                                                    <User size={11} /> Sent to {cp.targetEmail}
                                                </>
                                            ) : (
                                                <>
                                                    <Users size={11} /> Sent to {cp.sentToCount}{" "}
                                                    customer(s)
                                                </>
                                            )}
                                            {cp.minOrderAmount > 0
                                                ? ` · Min ₹${cp.minOrderAmount}`
                                                : ""}
                                        </small>
                                    </div>

                                    <div className="acp-ticket-actions">
                                        <button
                                            type="button"
                                            className="acp-icon-btn"
                                            onClick={() => handleToggleCoupon(cp._id)}
                                            title={cp.isActive ? "Pause Coupon" : "Activate Coupon"}
                                        >
                                            <Power size={15} />
                                        </button>
                                        <button
                                            type="button"
                                            className="acp-icon-btn danger"
                                            onClick={() => handleDeleteCoupon(cp)}
                                            title="Delete Coupon"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                <section className="acp-panel-card">
                    <div className="acp-panel-head">
                        <div>
                            <h3>
                                <Bell size={18} /> Delivered to Customer Notification Centers
                            </h3>
                            <span>
                                Live log of welcome, milestone (15/25/50 orders) & admin coupons
                                shown to users
                            </span>
                        </div>
                    </div>

                    {couponNotifications.length === 0 ? (
                        <p className="acp-empty-note">No coupon alerts delivered yet.</p>
                    ) : (
                        <div className="acp-notif-feed">
                            {couponNotifications.slice(0, 12).map((notif) => (
                                <div key={notif._id} className="acp-notif-row">
                                    <div className="acp-notif-left">
                                        <strong>
                                            {notif.coupon?.code || "COUPON"} · {notif.title}
                                        </strong>
                                        <small>Recipient: {notif.userEmail}</small>
                                    </div>
                                    <span className="acp-notif-type">
                                        {notif.type === "welcome_coupon"
                                            ? "Signup Gift"
                                            : notif.type === "milestone_coupon"
                                            ? "Milestone"
                                            : "Admin Push"}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}