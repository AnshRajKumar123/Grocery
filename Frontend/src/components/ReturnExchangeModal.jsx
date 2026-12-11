import React, { useState, useMemo, useEffect } from "react";
import {
    X,
    RefreshCw,
    RotateCcw,
    CheckCircle2,
    ShieldAlert,
    Loader2,
    ArrowRight,
    Clock
} from "lucide-react";
import {
    PRODUCTS_CATALOG,
    RETURN_EXCHANGE_REASONS,
    DEFAULT_RETURN_WINDOW_DAYS
} from "../assets/asset";
import { apiService } from "../services/api";
import "../styles/ReturnExchangeModal.css";

const ALL_PRODUCTS_FLAT = Object.values(PRODUCTS_CATALOG).flat();

export function getProductPolicy(item) {
    const found = ALL_PRODUCTS_FLAT.find(
        (p) => p.id === item?.id || p.name?.toLowerCase() === item?.name?.toLowerCase()
    );
    return {
        policy: item?.returnPolicy || found?.returnPolicy || "both",
        windowDays:
            typeof item?.returnWindowDays === "number"
                ? item.returnWindowDays
                : found?.returnWindowDays ?? DEFAULT_RETURN_WINDOW_DAYS
    };
}

export function getOrderReturnWindowStatus(order, now = new Date()) {
    if (!order) {
        return {
            isExpired: true,
            windowDays: DEFAULT_RETURN_WINDOW_DAYS,
            daysLeft: 0,
            deadline: now
        };
    }

    // 1. Determine delivery timestamp
    let deliveredAt;
    if (order.deliveredAt) {
        deliveredAt = new Date(order.deliveredAt);
    } else if (order.deliveryType === "Schedule" && order.scheduledDate && order.scheduledTime) {
        deliveredAt = new Date(`${order.scheduledDate}T${order.scheduledTime}`);
    } else {
        const createdAt = new Date(order.createdAt);
        const totalDurationMins = order.deliveryType === "Fast" ? 25 : 35;
        deliveredAt = new Date(createdAt.getTime() + totalDurationMins * 60000);
    }

    // 2. Order-level admin override takes priority; otherwise product catalog / item setting (7 days)
    let windowDays = DEFAULT_RETURN_WINDOW_DAYS;
    if (typeof order.returnWindowDays === "number" && !isNaN(order.returnWindowDays)) {
        windowDays = order.returnWindowDays;
    } else if (Array.isArray(order.items) && order.items.length > 0) {
        const itemWindows = order.items.map((i) => getProductPolicy(i).windowDays);
        windowDays = Math.max(...itemWindows);
    }

    const deadline = new Date(deliveredAt.getTime() + windowDays * 24 * 60 * 60 * 1000);
    const msRemaining = deadline.getTime() - now.getTime();
    const isExpired = windowDays <= 0 || msRemaining <= 0;
    const daysLeft = isExpired ? 0 : Math.max(1, Math.ceil(msRemaining / (24 * 60 * 60 * 1000)));

    return {
        isExpired,
        windowDays,
        daysLeft,
        deliveredAt,
        deadline
    };
}

export function getOrderReturnCapability(order) {
    const items = order?.items || [];
    let supportsReturn = false;
    let supportsExchange = false;

    for (const item of items) {
        const { policy } = getProductPolicy(item);
        if (policy === "return" || policy === "both") supportsReturn = true;
        if (policy === "exchange" || policy === "both") supportsExchange = true;
    }

    if (supportsReturn && supportsExchange) {
        return { supportsReturn: true, supportsExchange: true, buttonLabel: "Return / Exchange" };
    }
    if (supportsExchange) {
        return { supportsReturn: false, supportsExchange: true, buttonLabel: "Exchange" };
    }
    return { supportsReturn: true, supportsExchange: false, buttonLabel: "Return" };
}

export default function ReturnExchangeModal({ order, onClose, onSuccess }) {
    if (!order) return null;

    const capability = useMemo(() => getOrderReturnCapability(order), [order]);
    const windowStatus = useMemo(() => getOrderReturnWindowStatus(order), [order]);

    const initialMode =
        capability.supportsExchange && !capability.supportsReturn ? "exchange" : "return";

    const [mode, setMode] = useState(initialMode);
    const [selectedItemIds, setSelectedItemIds] = useState([]);
    const [selectedReason, setSelectedReason] = useState("");
    const [extraNote, setExtraNote] = useState("");
    const [errorMsg, setErrorMsg] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const itemsWithPolicy = useMemo(() => {
        return (order.items || []).map((item) => {
            const { policy } = getProductPolicy(item);
            const effectiveDays =
                typeof order.returnWindowDays === "number"
                    ? order.returnWindowDays
                    : getProductPolicy(item).windowDays;

            const isEligible =
                !windowStatus.isExpired &&
                (mode === "return"
                    ? policy === "return" || policy === "both"
                    : policy === "exchange" || policy === "both");
            return { ...item, policy, windowDays: effectiveDays, isEligible };
        });
    }, [order.items, order.returnWindowDays, mode, windowStatus.isExpired]);

    useEffect(() => {
        const eligibleIds = itemsWithPolicy.filter((i) => i.isEligible).map((i) => i.id);
        setSelectedItemIds(eligibleIds);
        const reasonsList = RETURN_EXCHANGE_REASONS[mode] || [];
        setSelectedReason(reasonsList[0] || "");
        setErrorMsg("");
    }, [mode, itemsWithPolicy]);

    const toggleItemSelection = (itemId, isEligible) => {
        if (!isEligible || isSubmitting || windowStatus.isExpired) return;
        setSelectedItemIds((prev) =>
            prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
        );
    };

    const estimatedRefund = useMemo(() => {
        return itemsWithPolicy
            .filter((i) => selectedItemIds.includes(i.id))
            .reduce((sum, i) => sum + i.price * i.quantity, 0);
    }, [itemsWithPolicy, selectedItemIds]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        setErrorMsg("");

        if (windowStatus.isExpired) {
            setErrorMsg(
                `The ${windowStatus.windowDays}-day return/exchange window has expired for this order.`
            );
            return;
        }
        if (selectedItemIds.length === 0) {
            setErrorMsg(`Please select at least one eligible item to ${mode}.`);
            return;
        }
        if (!selectedReason) {
            setErrorMsg("Please select a reason below.");
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await apiService.requestReturnOrExchange(order.orderId, {
                type: mode,
                reason: selectedReason,
                note: extraNote,
                itemIds: selectedItemIds
            });

            if (res.ok) {
                onSuccess(res.data.order, mode);
            } else {
                setErrorMsg(res.data.message || `Failed to submit ${mode} request.`);
            }
        } catch (err) {
            setErrorMsg("Server error submitting request. Please try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const reasonsList = RETURN_EXCHANGE_REASONS[mode] || [];

    return (
        <div className="rx-modal-backdrop" onClick={onClose}>
            <div className="rx-modal-sheet" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="rx-modal-header">
                    <div>
                        <span className="rx-order-kicker">
                            Order #{order.orderId} ·{" "}
                            {windowStatus.isExpired
                                ? "Window Closed"
                                : `${windowStatus.daysLeft} ${
                                      windowStatus.daysLeft === 1 ? "day" : "days"
                                  } left`}
                        </span>
                        <h3>{capability.buttonLabel} Order</h3>
                    </div>
                    <button
                        type="button"
                        className="rx-close-btn"
                        onClick={onClose}
                        disabled={isSubmitting}
                        aria-label="Close modal"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Mode Switcher */}
                <div className="rx-mode-switcher">
                    <button
                        type="button"
                        className={`rx-mode-tab ${mode === "return" ? "active" : ""} ${
                            !capability.supportsReturn || windowStatus.isExpired ? "disabled" : ""
                        }`}
                        disabled={
                            !capability.supportsReturn || windowStatus.isExpired || isSubmitting
                        }
                        onClick={() => setMode("return")}
                    >
                        <RotateCcw size={16} />
                        <span>Return & Refund</span>
                        {!capability.supportsReturn && <small>Not eligible</small>}
                    </button>

                    <button
                        type="button"
                        className={`rx-mode-tab ${mode === "exchange" ? "active" : ""} ${
                            !capability.supportsExchange || windowStatus.isExpired ? "disabled" : ""
                        }`}
                        disabled={
                            !capability.supportsExchange || windowStatus.isExpired || isSubmitting
                        }
                        onClick={() => setMode("exchange")}
                    >
                        <RefreshCw size={16} />
                        <span>Exchange Item</span>
                        {!capability.supportsExchange && <small>Not eligible</small>}
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="rx-modal-body">
                    {windowStatus.isExpired && (
                        <div className="rx-error-alert">
                            <Clock size={16} />
                            <span>
                                The {windowStatus.windowDays}-day return/exchange window ended on{" "}
                                {windowStatus.deadline.toLocaleDateString("en-IN", {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric"
                                })}
                                .
                            </span>
                        </div>
                    )}

                    {errorMsg && (
                        <div className="rx-error-alert">
                            <ShieldAlert size={16} />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {/* Step 1: Select Eligible Products */}
                    <div className="rx-section">
                        <label className="rx-section-label">
                            Select Products ({selectedItemIds.length} selected)
                        </label>
                        <div className="rx-items-list">
                            {itemsWithPolicy.map((item) => {
                                const checked = selectedItemIds.includes(item.id);
                                const policyTag =
                                    item.policy === "exchange"
                                        ? "Exchange Only"
                                        : item.policy === "return"
                                        ? "Return Only"
                                        : "Return & Exchange";

                                return (
                                    <div
                                        key={item.id}
                                        className={`rx-item-card ${checked ? "selected" : ""} ${
                                            !item.isEligible ? "ineligible" : ""
                                        }`}
                                        onClick={() =>
                                            toggleItemSelection(item.id, item.isEligible)
                                        }
                                    >
                                        <div className="rx-checkbox">
                                            {checked && <CheckCircle2 size={18} color="#065f46" />}
                                        </div>
                                        <img
                                            src={item.image}
                                            alt={item.name}
                                            className="rx-item-thumb"
                                        />
                                        <div className="rx-item-meta">
                                            <h5>{item.name}</h5>
                                            <span>
                                                Qty: {item.quantity} · ₹{item.price * item.quantity}
                                            </span>
                                            <small
                                                className={`rx-policy-chip policy-${item.policy}`}
                                            >
                                                {policyTag} ({item.windowDays}d)
                                            </small>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Step 2: Select Reason */}
                    <div className="rx-section">
                        <label className="rx-section-label">
                            Why are you {mode === "return" ? "returning" : "exchanging"} this?
                        </label>
                        <div className="rx-reasons-grid">
                            {reasonsList.map((reason) => (
                                <label
                                    key={reason}
                                    className={`rx-reason-pill ${
                                        selectedReason === reason ? "selected" : ""
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="rxReason"
                                        value={reason}
                                        checked={selectedReason === reason}
                                        disabled={isSubmitting || windowStatus.isExpired}
                                        onChange={() => setSelectedReason(reason)}
                                    />
                                    <span>{reason}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Optional Note */}
                    <div className="rx-section">
                        <label className="rx-section-label">Additional Details (Optional)</label>
                        <input
                            type="text"
                            className="rx-note-input"
                            placeholder={
                                mode === "return"
                                    ? "e.g. Outer seal broken when delivered..."
                                    : "e.g. Need undamaged replacement pack..."
                            }
                            value={extraNote}
                            disabled={isSubmitting || windowStatus.isExpired}
                            onChange={(e) => setExtraNote(e.target.value)}
                        />
                    </div>

                    {/* Summary Banner */}
                    <div className="rx-summary-banner">
                        {mode === "return" ? (
                            <>
                                <span>Estimated Refund (after pickup verification)</span>
                                <strong>₹{estimatedRefund}</strong>
                            </>
                        ) : (
                            <>
                                <span>Doorstep Pickup & Fresh Replacement</span>
                                <strong>FREE</strong>
                            </>
                        )}
                    </div>

                    {/* Submit CTA */}
                    <button
                        type="submit"
                        className="rx-submit-btn"
                        disabled={
                            isSubmitting ||
                            windowStatus.isExpired ||
                            selectedItemIds.length === 0
                        }
                    >
                        {windowStatus.isExpired ? (
                            "Return / Exchange Window Closed"
                        ) : isSubmitting ? (
                            <>
                                <Loader2 size={17} className="spin-icon" /> Submitting Request...
                            </>
                        ) : mode === "return" ? (
                            <>
                                Confirm Return & Track <ArrowRight size={16} />
                            </>
                        ) : (
                            <>
                                Confirm Exchange & Track <ArrowRight size={16} />
                            </>
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}