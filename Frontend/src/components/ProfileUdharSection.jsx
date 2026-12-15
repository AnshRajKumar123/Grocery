import React, { useState, useMemo } from "react";
import {
    Wallet,
    Clock,
    AlertTriangle,
    CheckCircle2,
    Calendar,
    CreditCard,
    Loader2,
    ShieldAlert,
    Lock
} from "lucide-react";
import { apiService } from "../services/api";
import "../styles/ProfileUdhar.css";

const UDHAR_CREDIT_DAYS = 15;
const DAILY_LATE_FINE = 15; // ₹15 per overdue day

const loadRazorpayScript = () => {
    return new Promise((resolve) => {
        if (window.Razorpay) return resolve(true);
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
};

function computeUdharBreakdown(order, now = new Date()) {
    const createdAt = new Date(order.createdAt);
    const dueDate = new Date(
        createdAt.getTime() + UDHAR_CREDIT_DAYS * 24 * 60 * 60 * 1000
    );
    const isSettled = Boolean(order.udharSettled);
    const principal = Number(order.total) || 0;

    if (isSettled) {
        const finePaid = Number(order.udharFinePaid) || 0;
        return {
            createdAt,
            dueDate,
            isSettled: true,
            isOverdue: false,
            daysLeft: 0,
            hoursLeft: 0,
            overdueDays: 0,
            principal,
            fine: finePaid,
            payableTotal: principal + finePaid
        };
    }

    const diffMs = dueDate.getTime() - now.getTime();

    if (diffMs >= 0) {
        const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
        const daysLeft = Math.floor(totalHours / 24);
        const hoursLeft = totalHours % 24;
        return {
            createdAt,
            dueDate,
            isSettled: false,
            isOverdue: false,
            daysLeft,
            hoursLeft,
            overdueDays: 0,
            principal,
            fine: 0,
            payableTotal: principal
        };
    }

    const overdueMs = Math.abs(diffMs);
    const overdueDays = Math.max(1, Math.ceil(overdueMs / (24 * 60 * 60 * 1000)));
    const fine = overdueDays * DAILY_LATE_FINE;

    return {
        createdAt,
        dueDate,
        isSettled: false,
        isOverdue: true,
        daysLeft: 0,
        hoursLeft: 0,
        overdueDays,
        principal,
        fine,
        payableTotal: principal + fine
    };
}

export default function ProfileUdharSection({
    user,
    orders = [],
    isLoadingOrders = false,
    onRefreshOrders
}) {
    const [payingOrderId, setPayingOrderId] = useState("");
    const [statusMessage, setStatusMessage] = useState({ type: "", text: "" });

    const validOrdersCount = useMemo(
        () => orders.filter((o) => o.status !== "Cancelled").length,
        [orders]
    );

    const isUdharUnlocked = validOrdersCount > 10;

    const udharOrders = useMemo(() => {
        const now = new Date();
        return orders
            .filter(
                (o) =>
                    o.status !== "Cancelled" &&
                    /udhar/i.test(String(o.paymentMethod || ""))
            )
            .map((ord) => ({
                ...ord,
                udharMeta: computeUdharBreakdown(ord, now)
            }))
            .sort((a, b) => {
                if (a.udharMeta.isSettled !== b.udharMeta.isSettled) {
                    return a.udharMeta.isSettled ? 1 : -1;
                }
                return a.udharMeta.dueDate - b.udharMeta.dueDate;
            });
    }, [orders]);

    const summary = useMemo(() => {
        let pendingPrincipal = 0;
        let pendingFine = 0;
        let overdueCount = 0;
        let activeCount = 0;

        for (const item of udharOrders) {
            if (!item.udharMeta.isSettled) {
                activeCount += 1;
                pendingPrincipal += item.udharMeta.principal;
                pendingFine += item.udharMeta.fine;
                if (item.udharMeta.isOverdue) overdueCount += 1;
            }
        }

        return {
            pendingPrincipal,
            pendingFine,
            totalPayable: pendingPrincipal + pendingFine,
            overdueCount,
            activeCount
        };
    }, [udharOrders]);

    const handlePayUdharOrder = async (ord) => {
        if (payingOrderId) return;
        setStatusMessage({ type: "", text: "" });

        const { payableTotal, fine } = ord.udharMeta;
        setPayingOrderId(ord.orderId);

        try {
            const scriptLoaded = await loadRazorpayScript();
            if (!scriptLoaded) {
                setStatusMessage({
                    type: "error",
                    text: "Unable to load Razorpay checkout. Please check your connection."
                });
                setPayingOrderId("");
                return;
            }

            const rzpRes = await apiService.createRazorpayOrder(payableTotal);
            if (!rzpRes.ok) {
                setStatusMessage({
                    type: "error",
                    text: rzpRes.data?.message || "Could not initiate Udhar repayment."
                });
                setPayingOrderId("");
                return;
            }

            const { orderId: rzpOrderId, amount, currency, keyId } = rzpRes.data;

            const options = {
                key: keyId,
                amount,
                currency,
                name: "Kisan SuperMall",
                description: `Udhar Repayment · Order #${ord.orderId}`,
                order_id: rzpOrderId,
                prefill: {
                    name: user?.name || "",
                    email: user?.email || "",
                    contact: user?.phone || ""
                },
                theme: { color: "#065f46" },
                handler: async function (response) {
                    try {
                        const verifyRes = await apiService.verifyRazorpayPayment({
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature
                        });

                        if (!verifyRes.ok || !verifyRes.data?.verified) {
                            setStatusMessage({
                                type: "error",
                                text: "Payment verification failed. Contact support."
                            });
                            setPayingOrderId("");
                            return;
                        }

                        const settleRes = await apiService.payUdharOrder(ord.orderId, {
                            paymentId: response.razorpay_payment_id,
                            finePaid: fine
                        });

                        if (settleRes.ok) {
                            setStatusMessage({
                                type: "success",
                                text: `Udhar for Order #${ord.orderId} (₹${payableTotal}) paid successfully!`
                            });
                            if (onRefreshOrders) await onRefreshOrders(true);
                        } else {
                            setStatusMessage({
                                type: "error",
                                text: settleRes.data?.message || "Failed to record Udhar payment."
                            });
                        }
                    } catch {
                        setStatusMessage({
                            type: "error",
                            text: "Error completing Udhar settlement."
                        });
                    } finally {
                        setPayingOrderId("");
                    }
                },
                modal: {
                    ondismiss: function () {
                        setPayingOrderId("");
                    }
                }
            };

            const rzp = new window.Razorpay(options);
            rzp.on("payment.failed", function (resp) {
                setStatusMessage({
                    type: "error",
                    text: resp.error?.description || "Udhar payment failed."
                });
                setPayingOrderId("");
            });
            rzp.open();
        } catch {
            setStatusMessage({
                type: "error",
                text: "Server error initiating payment."
            });
            setPayingOrderId("");
        }
    };

    const formatDate = (d) =>
        new Date(d).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });

    return (
        <div className="udh-section-stack">
            {/* Top Udhar Summary Banner */}
            <div className="udh-hero-card">
                <div className="udh-hero-top">
                    <div className="udh-hero-title">
                        <div className="udh-hero-icon">
                            <Wallet size={20} />
                        </div>
                        <div>
                            <h3>Udhar Credit Ledger (15-Day Pay Later)</h3>
                            <span>
                                {isUdharUnlocked
                                    ? "Unlocked · Pay each order within 15 days to avoid ₹15/day late fine"
                                    : `Complete more than 10 orders to unlock Udhar (${validOrdersCount}/10 completed)`}
                            </span>
                        </div>
                    </div>

                    <span className={`udh-status-badge ${isUdharUnlocked ? "unlocked" : "locked"}`}>
                        {isUdharUnlocked ? "Udhar Active" : <><Lock size={12} /> Locked</>}
                    </span>
                </div>

                <div className="udh-summary-trio">
                    <div className="udh-stat-tile">
                        <small>Total Payable Due</small>
                        <strong>₹{summary.totalPayable.toLocaleString("en-IN")}</strong>
                        <span>
                            {summary.activeCount} unpaid {summary.activeCount === 1 ? "order" : "orders"}
                        </span>
                    </div>

                    <div className="udh-stat-tile">
                        <small>Principal Amount</small>
                        <strong>₹{summary.pendingPrincipal.toLocaleString("en-IN")}</strong>
                        <span>Original order total</span>
                    </div>

                    <div className={`udh-stat-tile ${summary.pendingFine > 0 ? "danger" : ""}`}>
                        <small>Overdue Late Fine</small>
                        <strong>₹{summary.pendingFine.toLocaleString("en-IN")}</strong>
                        <span>
                            {summary.overdueCount > 0
                                ? `${summary.overdueCount} overdue · ₹15/day`
                                : "₹0 fine · On schedule"}
                        </span>
                    </div>
                </div>
            </div>

            {statusMessage.text && (
                <div className={`udh-alert-banner ${statusMessage.type}`}>
                    {statusMessage.type === "success" ? (
                        <CheckCircle2 size={16} />
                    ) : (
                        <ShieldAlert size={16} />
                    )}
                    <span>{statusMessage.text}</span>
                </div>
            )}

            {/* Udhar Orders List */}
            {isLoadingOrders ? (
                <div className="udh-cards-list">
                    {[1, 2].map((n) => (
                        <div
                            key={n}
                            className="skeleton-box"
                            style={{ height: "175px", borderRadius: "18px" }}
                        />
                    ))}
                </div>
            ) : udharOrders.length === 0 ? (
                <div className="udh-empty-card">
                    <Wallet size={36} color="#94a3b8" />
                    <h4>No Udhar Orders Yet</h4>
                    <p>
                        Orders placed using the <strong>Udhar (15-Day Pay Later)</strong> option at
                        checkout will appear here with live due-date tracking and instant repayment.
                    </p>
                </div>
            ) : (
                <div className="udh-cards-list">
                    {udharOrders.map((ord) => {
                        const meta = ord.udharMeta;
                        const isPayingThis = payingOrderId === ord.orderId;

                        return (
                            <article
                                key={ord._id}
                                className={`udh-order-card ${
                                    meta.isSettled
                                        ? "settled"
                                        : meta.isOverdue
                                        ? "overdue"
                                        : "active"
                                }`}
                            >
                                <div className="udh-order-head">
                                    <div>
                                        <strong>Order #{ord.orderId}</strong>
                                        <span>
                                            Placed on {formatDate(meta.createdAt)} ·{" "}
                                            {ord.items?.length || 0} item(s)
                                        </span>
                                    </div>

                                    {meta.isSettled ? (
                                        <span className="udh-pill settled">
                                            <CheckCircle2 size={13} /> Paid & Settled
                                        </span>
                                    ) : meta.isOverdue ? (
                                        <span className="udh-pill overdue">
                                            <AlertTriangle size={13} /> Overdue by {meta.overdueDays}{" "}
                                            {meta.overdueDays === 1 ? "day" : "days"}
                                        </span>
                                    ) : (
                                        <span className="udh-pill active">
                                            <Clock size={13} /> {meta.daysLeft}d {meta.hoursLeft}h
                                            left
                                        </span>
                                    )}
                                </div>

                                <div className="udh-dates-bar">
                                    <span>
                                        <Calendar size={13} /> Due Date:{" "}
                                        <strong>{formatDate(meta.dueDate)}</strong>
                                    </span>
                                    <span>
                                        Order Status: <strong>{ord.status}</strong>
                                    </span>
                                </div>

                                <div className="udh-amount-breakdown">
                                    <div className="udh-amt-col">
                                        <small>Order Amount</small>
                                        <strong>₹{meta.principal}</strong>
                                    </div>
                                    <div className="udh-amt-col">
                                        <small>Late Fine (₹15/day)</small>
                                        <strong className={meta.fine > 0 ? "text-danger" : ""}>
                                            {meta.fine > 0 ? `+₹${meta.fine}` : "₹0"}
                                        </strong>
                                    </div>
                                    <div className="udh-amt-col total">
                                        <small>{meta.isSettled ? "Total Paid" : "Total Payable"}</small>
                                        <strong>₹{meta.payableTotal}</strong>
                                    </div>
                                </div>

                                {meta.isSettled ? (
                                    <div className="udh-settled-footer">
                                        <span>
                                            Settled on{" "}
                                            {ord.udharPaidAt
                                                ? formatDate(ord.udharPaidAt)
                                                : "Completed"}
                                            {ord.udharPaymentId
                                                ? ` · Ref: ${ord.udharPaymentId}`
                                                : ""}
                                        </span>
                                    </div>
                                ) : (
                                    <div className="udh-pay-footer">
                                        {meta.isOverdue && (
                                            <p className="udh-fine-note">
                                                15-day credit window expired. Late fine of ₹15/day (
                                                {meta.overdueDays}d = ₹{meta.fine}) has been added.
                                            </p>
                                        )}
                                        <button
                                            type="button"
                                            className={`udh-pay-btn ${
                                                meta.isOverdue ? "urgent" : ""
                                            }`}
                                            onClick={() => handlePayUdharOrder(ord)}
                                            disabled={Boolean(payingOrderId)}
                                        >
                                            {isPayingThis ? (
                                                <>
                                                    <Loader2 size={15} className="udh-spin" />{" "}
                                                    Opening Razorpay...
                                                </>
                                            ) : (
                                                <>
                                                    <CreditCard size={15} /> Pay Udhar · ₹
                                                    {meta.payableTotal}
                                                </>
                                            )}
                                        </button>
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}