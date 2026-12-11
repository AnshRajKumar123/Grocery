import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
    ChevronLeft,
    Package,
    Truck,
    Box,
    ArrowRight,
    XCircle,
    AlertTriangle,
    FileText,
    RotateCcw,
    RefreshCw,
    Clock,
    ChevronDown,
    ChevronUp
} from "lucide-react";
import { apiService } from "../services/api";
import ReturnExchangeModal, {
    getOrderReturnCapability,
    getOrderReturnWindowStatus
} from "./ReturnExchangeModal";
import "../styles/OrderHistoryPage.css";

const RETURN_EXCHANGE_STATUSES = [
    "Return Requested",
    "Exchange Requested",
    "Pickup Delivery Partner",
    "Refund Initiated",
    "Refund Successful",
    "Replacement Dispatched",
    "Exchange Completed"
];

function getLiveOrderStatus(order, now = new Date()) {
    if (!order || order.status === "Cancelled") return "Cancelled";

    const reqType = order.returnRequest?.type;
    if (reqType === "return" || ["Return Requested", "Refund Initiated", "Refund Successful"].includes(order.status)) {
        if (order.status === "Refund Successful") return "Refund Successful";
        const requestedAt = order.returnRequest?.requestedAt ? new Date(order.returnRequest.requestedAt) : now;
        const mins = (now - requestedAt) / 60000;
        if (mins >= 25) return "Refund Successful";
        if (mins >= 15) return "Refund Initiated";
        if (mins >= 5) return "Pickup Delivery Partner";
        return "Return Requested";
    }

    if (reqType === "exchange" || ["Exchange Requested", "Replacement Dispatched", "Exchange Completed"].includes(order.status)) {
        if (order.status === "Exchange Completed") return "Exchange Completed";
        const requestedAt = order.returnRequest?.requestedAt ? new Date(order.returnRequest.requestedAt) : now;
        const mins = (now - requestedAt) / 60000;
        if (mins >= 25) return "Exchange Completed";
        if (mins >= 15) return "Replacement Dispatched";
        if (mins >= 5) return "Pickup Delivery Partner";
        return "Exchange Requested";
    }

    if (order.status === "Pickup Delivery Partner") {
        const requestedAt = order.returnRequest?.requestedAt ? new Date(order.returnRequest.requestedAt) : now;
        const mins = (now - requestedAt) / 60000;
        if (mins >= 25) return reqType === "exchange" ? "Exchange Completed" : "Refund Successful";
        if (mins >= 15) return reqType === "exchange" ? "Replacement Dispatched" : "Refund Initiated";
        return "Pickup Delivery Partner";
    }

    if (order.status === "Completed" || order.status === "Delivered") {
        return order.status;
    }

    const createdAt = new Date(order.createdAt);
    const elapsedMins = (now - createdAt) / 60000;

    if (order.deliveryType === "Schedule" && order.scheduledDate && order.scheduledTime) {
        const scheduledTarget = new Date(`${order.scheduledDate}T${order.scheduledTime}`);
        if (!isNaN(scheduledTarget.getTime())) {
            const minsToTarget = (scheduledTarget - now) / 60000;
            if (minsToTarget <= 0) return "Delivered";
            if (minsToTarget <= 60) return "In Transit";
            return "Processing";
        }
    }

    const totalDuration = order.deliveryType === "Fast" ? 25 : 35;
    if (elapsedMins >= totalDuration) return "Delivered";
    if (elapsedMins >= 5) return "In Transit";
    return "Processing";
}

export default function OrderHistoryPage({ onBack, user, onAddToCart, onViewReceipt }) {
    const navigate = useNavigate();

    const [orders, setOrders] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    const [cancelOrderId, setCancelOrderId] = useState(null);
    const [cancelReason, setCancelReason] = useState("Changed my mind");
    const [returnExchangeOrder, setReturnExchangeOrder] = useState(null);

    // Mobile-only UI state
    const [mobileFilter, setMobileFilter] = useState("all");
    const [expandedOrders, setExpandedOrders] = useState({});

    useEffect(() => {
        if (user?.email) fetchRealOrders(false);
        else setIsLoading(false);
    }, [user?.email]);

    const fetchRealOrders = async (forceRefresh = false) => {
        try {
            const response = await apiService.getOrders(user.email, {
                forceRefresh,
                onBackgroundUpdate: (freshRes) => {
                    if (freshRes?.ok && Array.isArray(freshRes.data?.orders)) {
                        setOrders(freshRes.data.orders);
                    }
                }
            });
            if (response.ok) {
                setOrders(response.data.orders || []);
            }
        } catch (error) {
            console.error("Failed to fetch orders");
        } finally {
            setIsLoading(false);
        }
    };

    const handleCancelOrder = async () => {
        if (!cancelReason) {
            alert("Please select a reason for cancellation.");
            return;
        }

        try {
            const response = await apiService.cancelOrder(cancelOrderId, cancelReason);
            if (response.ok) {
                alert("Order cancelled successfully.");
                setCancelOrderId(null);
                fetchRealOrders(true);
            } else {
                alert(response.data.message || "Failed to cancel order.");
            }
        } catch (error) {
            alert("Server error cancelling order.");
        }
    };

    const handleReorder = (orderItems) => {
        orderItems.forEach((item) => {
            onAddToCart(item, item.quantity);
        });
        alert("Items added to your cart for reorder!");
    };

    const handleViewInvoiceClick = (order, displayStatus) => {
        const date = new Date(order.createdAt);
        const dateFormatted = `${date.getDate()} ${date.toLocaleString("default", { month: "short" })} ${date.getFullYear()} · ${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;

        onViewReceipt({
            id: order.orderId,
            totalAmount: order.total,
            dateFormatted,
            status: displayStatus,
            customerName: user?.name || "Customer",
            paymentMethod: order.paymentMethod || "Card / UPI (Fast Dispatch)",
            paymentLast4: order.paymentMethod === "Cash on Delivery" ? "" : "8237"
        });
    };

    const toggleExpandOrder = (id) => {
        setExpandedOrders((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const ordersWithSyncedStatus = useMemo(() => {
        const now = new Date();
        return orders.map((order) => ({
            ...order,
            displayStatus: getLiveOrderStatus(order, now)
        }));
    }, [orders]);

    const filteredMobileOrders = useMemo(() => {
        if (mobileFilter === "all") return ordersWithSyncedStatus;
        if (mobileFilter === "active") {
            return ordersWithSyncedStatus.filter(
                (o) =>
                    o.displayStatus === "Processing" ||
                    o.displayStatus === "In Transit" ||
                    o.displayStatus === "Confirmed"
            );
        }
        if (mobileFilter === "delivered") {
            return ordersWithSyncedStatus.filter(
                (o) => o.displayStatus === "Completed" || o.displayStatus === "Delivered"
            );
        }
        if (mobileFilter === "returns") {
            return ordersWithSyncedStatus.filter((o) =>
                RETURN_EXCHANGE_STATUSES.includes(o.displayStatus)
            );
        }
        if (mobileFilter === "cancelled") {
            return ordersWithSyncedStatus.filter((o) => o.displayStatus === "Cancelled");
        }
        return ordersWithSyncedStatus;
    }, [ordersWithSyncedStatus, mobileFilter]);

    const cancelReasonOptions = [
        "Changed my mind",
        "Found a better price",
        "Ordered by mistake",
        "Delivery time too long"
    ];

    const formatMobileDate = (dateStr) => {
        const d = new Date(dateStr);
        return d.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    };

    return (
        <div className="orders-page-container">
            {/* ============================================================
                DESKTOP VIEW (100% UNTOUCHED + 7-DAY RETURN/EXCHANGE WINDOW)
               ============================================================ */}
            <div className="desktop-orders-view">
                <div className="orders-header-row">
                    <button onClick={onBack} className="orders-back-btn">
                        <ChevronLeft size={20} />
                    </button>
                    <div>
                        <h2>My Orders & Tracking</h2>
                        <p>View your past purchases and track active deliveries.</p>
                    </div>
                </div>

                {!user ? (
                    <div className="orders-empty-state">
                        <Box size={48} color="#94a3b8" style={{ marginBottom: 16 }} />
                        <h3>Please Login to View Orders</h3>
                    </div>
                ) : isLoading ? (
                    <div className="orders-content-grid">
                        {[1, 2, 3].map((n) => (
                            <div
                                key={n}
                                className="skeleton-box"
                                style={{ width: "100%", height: "260px", borderRadius: "16px" }}
                            ></div>
                        ))}
                    </div>
                ) : ordersWithSyncedStatus.length === 0 ? (
                    <div className="orders-empty-state">
                        <Package size={48} color="#94a3b8" style={{ marginBottom: 16 }} />
                        <h3>No Orders Found</h3>
                        <p>You haven't placed any orders yet. Start shopping!</p>
                    </div>
                ) : (
                    <div className="orders-content-grid">
                        <div className="order-list-container">
                            {ordersWithSyncedStatus.map((order) => {
                                const statusText = order.displayStatus;
                                const isDelivered =
                                    statusText === "Completed" || statusText === "Delivered";
                                const isInReturnFlow = RETURN_EXCHANGE_STATUSES.includes(statusText);
                                const capability = getOrderReturnCapability(order);
                                const windowStatus = getOrderReturnWindowStatus(order);

                                return (
                                    <div key={order._id} className="order-history-card">
                                        <div className="order-card-header">
                                            <div className="order-meta">
                                                <strong>Order #{order.orderId}</strong>
                                                <span className="order-date">
                                                    {new Date(order.createdAt).toLocaleDateString()}
                                                </span>
                                            </div>
                                            <span
                                                className={`order-status-badge ${statusText
                                                    .toLowerCase()
                                                    .replace(/\s+/g, "-")}`}
                                            >
                                                {statusText}
                                            </span>
                                        </div>

                                        <div className="order-card-body">
                                            <div className="order-itemized-list">
                                                {order.items.map((item, i) => (
                                                    <div key={i} className="order-item-row">
                                                        <div className="order-item-img-box">
                                                            <img
                                                                src={
                                                                    item.image ||
                                                                    "[https://images.unsplash.com/photo-1542838132-92c53300491e?w=100](https://images.unsplash.com/photo-1542838132-92c53300491e?w=100)"
                                                                }
                                                                alt={item.name}
                                                            />
                                                        </div>
                                                        <div className="order-item-details">
                                                            <h5>{item.name}</h5>
                                                            <span>
                                                                Qty: {item.quantity} × ₹{item.price}
                                                            </span>
                                                        </div>
                                                        <strong className="order-item-total">
                                                            ₹{item.price * item.quantity}
                                                        </strong>
                                                    </div>
                                                ))}
                                            </div>

                                            <div className="order-summary-totals">
                                                <p className="delivery-est">
                                                    {isInReturnFlow
                                                        ? `${statusText} · Reason: ${order.returnRequest?.reason || "Requested"}`
                                                        : isDelivered
                                                        ? windowStatus.isExpired
                                                            ? `Delivered · ${windowStatus.windowDays}-day return window closed`
                                                            : `Delivered · ${capability.buttonLabel} open (${windowStatus.daysLeft}d left)`
                                                        : `Est. Delivery: ${
                                                              order.deliveryEstimate || "Processing"
                                                          }`}
                                                </p>
                                                <strong>Total Paid: ₹{order.total}</strong>
                                            </div>
                                        </div>

                                        <div className="order-card-footer">
                                            <button
                                                className="btn-view-receipt"
                                                onClick={() =>
                                                    handleViewInvoiceClick(order, statusText)
                                                }
                                            >
                                                View Invoice
                                            </button>

                                            {statusText === "Processing" ||
                                            statusText === "In Transit" ||
                                            statusText === "Confirmed" ? (
                                                <div
                                                    style={{
                                                        display: "flex",
                                                        gap: "10px",
                                                        marginLeft: "auto"
                                                    }}
                                                >
                                                    <button
                                                        className="btn-cancel-order"
                                                        onClick={() =>
                                                            setCancelOrderId(order.orderId)
                                                        }
                                                    >
                                                        <XCircle size={16} /> Cancel Order
                                                    </button>

                                                    <button
                                                        className="btn-track-package"
                                                        onClick={() =>
                                                            navigate(`/track/${order.orderId}`)
                                                        }
                                                    >
                                                        <Truck size={16} /> Track Package
                                                    </button>
                                                </div>
                                            ) : isInReturnFlow ? (
                                                <button
                                                    className="btn-track-package"
                                                    style={{ marginLeft: "auto" }}
                                                    onClick={() =>
                                                        navigate(`/track/${order.orderId}`)
                                                    }
                                                >
                                                    <Truck size={16} /> Track{" "}
                                                    {order.returnRequest?.type === "exchange"
                                                        ? "Exchange"
                                                        : "Return"}
                                                </button>
                                            ) : isDelivered ? (
                                                <div
                                                    style={{
                                                        display: "flex",
                                                        gap: "10px",
                                                        marginLeft: "auto"
                                                    }}
                                                >
                                                    {!windowStatus.isExpired ? (
                                                        <button
                                                            className="btn-return-exchange"
                                                            onClick={() =>
                                                                setReturnExchangeOrder(order)
                                                            }
                                                        >
                                                            <RefreshCw size={15} />{" "}
                                                            {capability.buttonLabel} (
                                                            {windowStatus.daysLeft}d left)
                                                        </button>
                                                    ) : (
                                                        <span
                                                            style={{
                                                                display: "inline-flex",
                                                                alignItems: "center",
                                                                padding: "8px 12px",
                                                                borderRadius: 8,
                                                                background: "#f1f5f9",
                                                                color: "#64748b",
                                                                fontSize: 12,
                                                                fontWeight: 700
                                                            }}
                                                        >
                                                            Return Window Closed
                                                        </span>
                                                    )}

                                                    <button
                                                        className="btn-reorder"
                                                        style={{ marginLeft: 0 }}
                                                        onClick={() => handleReorder(order.items)}
                                                    >
                                                        Reorder Items <ArrowRight size={14} />
                                                    </button>
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* ============================================================
                MOBILE VIEW (ONLY <= 768px)
               ============================================================ */}
            <div className="mobile-orders-view">
                <div className="mo-topbar">
                    <button type="button" onClick={onBack} className="mo-back-btn">
                        <ChevronLeft size={22} strokeWidth={2.4} />
                        <span>My Orders</span>
                    </button>
                    {user && !isLoading && (
                        <span className="mo-count-pill">
                            {ordersWithSyncedStatus.length}{" "}
                            {ordersWithSyncedStatus.length === 1 ? "Order" : "Orders"}
                        </span>
                    )}
                </div>

                {user && ordersWithSyncedStatus.length > 0 && (
                    <div className="mo-filter-tabs" role="tablist">
                        {[
                            { id: "all", label: "All" },
                            { id: "active", label: "Active" },
                            { id: "delivered", label: "Delivered" },
                            { id: "returns", label: "Returns" },
                            { id: "cancelled", label: "Cancelled" }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                className={`mo-filter-chip ${mobileFilter === tab.id ? "active" : ""}`}
                                onClick={() => setMobileFilter(tab.id)}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                )}

                {!user ? (
                    <div className="mo-empty-card">
                        <div className="mo-empty-icon">
                            <Box size={32} color="#065f46" />
                        </div>
                        <h3>Please Login to View Orders</h3>
                        <p>Sign in to track active deliveries and view past invoices.</p>
                    </div>
                ) : isLoading ? (
                    <div className="mo-cards-stack">
                        {[1, 2, 3].map((n) => (
                            <div
                                key={n}
                                className="skeleton-box"
                                style={{ width: "100%", height: "190px", borderRadius: "18px" }}
                            ></div>
                        ))}
                    </div>
                ) : filteredMobileOrders.length === 0 ? (
                    <div className="mo-empty-card">
                        <div className="mo-empty-icon">
                            <Package size={32} color="#065f46" />
                        </div>
                        <h3>
                            {ordersWithSyncedStatus.length === 0
                                ? "No Orders Yet"
                                : `No ${mobileFilter} orders`}
                        </h3>
                        <p>
                            {ordersWithSyncedStatus.length === 0
                                ? "Your placed orders and live delivery status will appear here."
                                : "Try switching to another filter tab above."}
                        </p>
                    </div>
                ) : (
                    <div className="mo-cards-stack">
                        {filteredMobileOrders.map((order) => {
                            const statusText = order.displayStatus;
                            const isActiveOrder =
                                statusText === "Processing" ||
                                statusText === "In Transit" ||
                                statusText === "Confirmed";
                            const isCompletedOrder =
                                statusText === "Completed" || statusText === "Delivered";
                            const isInReturnFlow = RETURN_EXCHANGE_STATUSES.includes(statusText);
                            const statusClass = statusText.toLowerCase().replace(/\s+/g, "-");
                            const capability = getOrderReturnCapability(order);
                            const windowStatus = getOrderReturnWindowStatus(order);

                            const isExpanded = !!expandedOrders[order._id];
                            const hasMoreItems = order.items.length > 3;
                            const visibleItems =
                                hasMoreItems && !isExpanded
                                    ? order.items.slice(0, 3)
                                    : order.items;

                            return (
                                <article key={order._id} className="mo-order-card">
                                    <div className="mo-card-top">
                                        <div className="mo-order-id-block">
                                            <strong>#{order.orderId}</strong>
                                            <span>{formatMobileDate(order.createdAt)}</span>
                                        </div>
                                        <span className={`mo-status-pill ${statusClass}`}>
                                            {statusText}
                                        </span>
                                    </div>

                                    <div className="mo-items-list">
                                        {visibleItems.map((item, idx) => (
                                            <div key={idx} className="mo-item-row">
                                                <img
                                                    src={
                                                        item.image ||
                                                        "[https://images.unsplash.com/photo-1542838132-92c53300491e?w=100](https://images.unsplash.com/photo-1542838132-92c53300491e?w=100)"
                                                    }
                                                    alt={item.name}
                                                    className="mo-item-thumb"
                                                />
                                                <div className="mo-item-info">
                                                    <h5>{item.name}</h5>
                                                    <span>
                                                        Qty: {item.quantity} × ₹{item.price}
                                                    </span>
                                                </div>
                                                <strong className="mo-item-price">
                                                    ₹{item.price * item.quantity}
                                                </strong>
                                            </div>
                                        ))}

                                        {hasMoreItems && (
                                            <button
                                                type="button"
                                                className="mo-expand-items-btn"
                                                onClick={() => toggleExpandOrder(order._id)}
                                            >
                                                {isExpanded ? (
                                                    <>
                                                        Show less <ChevronUp size={14} />
                                                    </>
                                                ) : (
                                                    <>
                                                        +{order.items.length - 3} more{" "}
                                                        {order.items.length - 3 === 1
                                                            ? "item"
                                                            : "items"}{" "}
                                                        <ChevronDown size={14} />
                                                    </>
                                                )}
                                            </button>
                                        )}
                                    </div>

                                    <div className="mo-summary-strip">
                                        <div className="mo-delivery-info">
                                            <Clock size={13} />
                                            <span>
                                                {isInReturnFlow
                                                    ? statusText
                                                    : isCompletedOrder
                                                    ? windowStatus.isExpired
                                                        ? "Return window closed"
                                                        : `${windowStatus.daysLeft}d left to return/exchange`
                                                    : order.deliveryEstimate || "Processing"}
                                            </span>
                                        </div>
                                        <div className="mo-total-paid">
                                            <small>Total</small>
                                            <strong>₹{order.total}</strong>
                                        </div>
                                    </div>

                                    {/* Single-Row Action Bar */}
                                    <div className="mo-actions-row">
                                        <button
                                            type="button"
                                            className="mo-btn mo-btn-invoice"
                                            onClick={() =>
                                                handleViewInvoiceClick(order, statusText)
                                            }
                                        >
                                            <FileText size={14} />
                                            <span>Invoice</span>
                                        </button>

                                        {isActiveOrder && (
                                            <>
                                                <button
                                                    type="button"
                                                    className="mo-btn mo-btn-cancel"
                                                    onClick={() => setCancelOrderId(order.orderId)}
                                                >
                                                    <XCircle size={14} />
                                                    <span>Cancel</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    className="mo-btn mo-btn-track"
                                                    onClick={() =>
                                                        navigate(`/track/${order.orderId}`)
                                                    }
                                                >
                                                    <Truck size={14} />
                                                    <span>Track</span>
                                                </button>
                                            </>
                                        )}

                                        {isInReturnFlow && (
                                            <button
                                                type="button"
                                                className="mo-btn mo-btn-track"
                                                onClick={() => navigate(`/track/${order.orderId}`)}
                                            >
                                                <Truck size={14} />
                                                <span>
                                                    Track{" "}
                                                    {order.returnRequest?.type === "exchange"
                                                        ? "Exchange"
                                                        : "Return"}
                                                </span>
                                            </button>
                                        )}

                                        {isCompletedOrder && (
                                            <>
                                                {!windowStatus.isExpired && (
                                                    <button
                                                        type="button"
                                                        className="mo-btn mo-btn-return"
                                                        onClick={() =>
                                                            setReturnExchangeOrder(order)
                                                        }
                                                    >
                                                        <RefreshCw size={13} />
                                                        <span>{capability.buttonLabel}</span>
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    className="mo-btn mo-btn-reorder"
                                                    onClick={() => handleReorder(order.items)}
                                                >
                                                    <RotateCcw size={13} />
                                                    <span>Reorder</span>
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Return / Exchange Popup Modal */}
            {returnExchangeOrder && (
                <ReturnExchangeModal
                    order={returnExchangeOrder}
                    onClose={() => setReturnExchangeOrder(null)}
                    onSuccess={(updatedOrder) => {
                        const targetId = updatedOrder?.orderId || returnExchangeOrder.orderId;
                        setReturnExchangeOrder(null);
                        fetchRealOrders(true);
                        navigate(`/track/${targetId}`);
                    }}
                />
            )}

            {/* Cancellation Popup Modal */}
            {cancelOrderId && (
                <div className="cancel-modal-backdrop" onClick={() => setCancelOrderId(null)}>
                    <div className="cancel-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="cancel-icon-head">
                            <AlertTriangle size={32} color="#ef4444" />
                        </div>
                        <h3>Cancel Order #{cancelOrderId}</h3>
                        <p>
                            Are you sure you want to cancel this order? Please select a reason below.
                        </p>

                        <div className="cancel-reason-radio-group">
                            {cancelReasonOptions.map((reason) => (
                                <label
                                    key={reason}
                                    className={`cancel-radio-label ${
                                        cancelReason === reason ? "selected" : ""
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="cancelReason"
                                        value={reason}
                                        checked={cancelReason === reason}
                                        onChange={(e) => setCancelReason(e.target.value)}
                                    />
                                    {reason}
                                </label>
                            ))}
                        </div>

                        <div className="cancel-actions">
                            <button
                                className="btn-abort-cancel"
                                onClick={() => setCancelOrderId(null)}
                            >
                                Keep Order
                            </button>
                            <button className="btn-confirm-cancel" onClick={handleCancelOrder}>
                                Confirm Cancellation
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}