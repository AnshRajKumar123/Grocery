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
    Clock,
    ChevronDown,
    ChevronUp
} from "lucide-react";
import { apiService } from "../services/api";
import "../styles/OrderHistoryPage.css";

export default function OrderHistoryPage({ onBack, user, onAddToCart, onViewReceipt }) {
    const navigate = useNavigate();

    const [orders, setOrders] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    const [cancelOrderId, setCancelOrderId] = useState(null);
    const [cancelReason, setCancelReason] = useState("Changed my mind");

    // Mobile-only UI state
    const [mobileFilter, setMobileFilter] = useState("all");
    const [expandedOrders, setExpandedOrders] = useState({});

    useEffect(() => {
        if (user) fetchRealOrders();
        else setIsLoading(false);
    }, [user]);

    const fetchRealOrders = async () => {
        try {
            const response = await apiService.getOrders(user.email);
            if (response.ok) setOrders(response.data.orders);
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
                fetchRealOrders();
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

    const handleViewInvoiceClick = (order) => {
        const date = new Date(order.createdAt);
        const dateFormatted = `${date.getDate()} ${date.toLocaleString("default", { month: "short" })} ${date.getFullYear()} · ${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;

        onViewReceipt({
            id: order.orderId,
            totalAmount: order.total,
            dateFormatted,
            status: order.status,
            customerName: user?.name || "Customer",
            paymentMethod: order.paymentMethod || "Card / UPI (Fast Dispatch)",
            paymentLast4: order.paymentMethod === "Cash on Delivery" ? "" : "8237"
        });
    };

    const toggleExpandOrder = (id) => {
        setExpandedOrders((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const filteredMobileOrders = useMemo(() => {
        if (mobileFilter === "all") return orders;
        if (mobileFilter === "active") {
            return orders.filter(
                (o) => o.status === "Processing" || o.status === "In Transit" || o.status === "Confirmed"
            );
        }
        if (mobileFilter === "delivered") {
            return orders.filter((o) => o.status === "Completed" || o.status === "Delivered");
        }
        if (mobileFilter === "cancelled") {
            return orders.filter((o) => o.status === "Cancelled");
        }
        return orders;
    }, [orders, mobileFilter]);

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
                DESKTOP VIEW (100% UNTOUCHED)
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
                ) : orders.length === 0 ? (
                    <div className="orders-empty-state">
                        <Package size={48} color="#94a3b8" style={{ marginBottom: 16 }} />
                        <h3>No Orders Found</h3>
                        <p>You haven't placed any orders yet. Start shopping!</p>
                    </div>
                ) : (
                    <div className="orders-content-grid">
                        <div className="order-list-container">
                            {orders.map((order) => (
                                <div key={order._id} className="order-history-card">
                                    <div className="order-card-header">
                                        <div className="order-meta">
                                            <strong>Order #{order.orderId}</strong>
                                            <span className="order-date">
                                                {new Date(order.createdAt).toLocaleDateString()}
                                            </span>
                                        </div>
                                        <span
                                            className={`order-status-badge ${order.status
                                                .toLowerCase()
                                                .replace(" ", "-")}`}
                                        >
                                            {order.status}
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
                                                                "https://images.unsplash.com/photo-1542838132-92c53300491e?w=100"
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
                                                Est. Delivery: {order.deliveryEstimate || "Processing"}
                                            </p>
                                            <strong>Total Paid: ₹{order.total}</strong>
                                        </div>
                                    </div>

                                    <div className="order-card-footer">
                                        <button
                                            className="btn-view-receipt"
                                            onClick={() => handleViewInvoiceClick(order)}
                                        >
                                            View Invoice
                                        </button>

                                        {order.status === "Processing" || order.status === "In Transit" ? (
                                            <div
                                                style={{
                                                    display: "flex",
                                                    gap: "10px",
                                                    marginLeft: "auto"
                                                }}
                                            >
                                                <button
                                                    className="btn-cancel-order"
                                                    onClick={() => setCancelOrderId(order.orderId)}
                                                >
                                                    <XCircle size={16} /> Cancel Order
                                                </button>

                                                <button
                                                    className="btn-track-package"
                                                    onClick={() => navigate(`/track/${order.orderId}`)}
                                                >
                                                    <Truck size={16} /> Track Package
                                                </button>
                                            </div>
                                        ) : order.status === "Completed" ||
                                          order.status === "Delivered" ? (
                                            <button
                                                className="btn-reorder"
                                                onClick={() => handleReorder(order.items)}
                                            >
                                                Reorder Items <ArrowRight size={14} />
                                            </button>
                                        ) : null}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* ============================================================
                MOBILE VIEW (ONLY <= 768px)
               ============================================================ */}
            <div className="mobile-orders-view">
                {/* Mobile Header */}
                <div className="mo-topbar">
                    <button type="button" onClick={onBack} className="mo-back-btn">
                        <ChevronLeft size={22} strokeWidth={2.4} />
                        <span>My Orders</span>
                    </button>
                    {user && !isLoading && (
                        <span className="mo-count-pill">
                            {orders.length} {orders.length === 1 ? "Order" : "Orders"}
                        </span>
                    )}
                </div>

                {/* Filter Pills */}
                {user && orders.length > 0 && (
                    <div className="mo-filter-tabs" role="tablist">
                        {[
                            { id: "all", label: "All" },
                            { id: "active", label: "Active" },
                            { id: "delivered", label: "Delivered" },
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
                            {orders.length === 0
                                ? "No Orders Yet"
                                : `No ${mobileFilter} orders`}
                        </h3>
                        <p>
                            {orders.length === 0
                                ? "Your placed orders and live delivery status will appear here."
                                : "Try switching to another filter tab above."}
                        </p>
                    </div>
                ) : (
                    <div className="mo-cards-stack">
                        {filteredMobileOrders.map((order) => {
                            const isActiveOrder =
                                order.status === "Processing" ||
                                order.status === "In Transit" ||
                                order.status === "Confirmed";
                            const isCompletedOrder =
                                order.status === "Completed" || order.status === "Delivered";
                            const statusClass = order.status.toLowerCase().replace(/\s+/g, "-");

                            const isExpanded = !!expandedOrders[order._id];
                            const hasMoreItems = order.items.length > 3;
                            const visibleItems =
                                hasMoreItems && !isExpanded
                                    ? order.items.slice(0, 3)
                                    : order.items;

                            return (
                                <article key={order._id} className="mo-order-card">
                                    {/* Top Meta Row */}
                                    <div className="mo-card-top">
                                        <div className="mo-order-id-block">
                                            <strong>#{order.orderId}</strong>
                                            <span>{formatMobileDate(order.createdAt)}</span>
                                        </div>
                                        <span className={`mo-status-pill ${statusClass}`}>
                                            {order.status}
                                        </span>
                                    </div>

                                    {/* Compact Item Rows */}
                                    <div className="mo-items-list">
                                        {visibleItems.map((item, idx) => (
                                            <div key={idx} className="mo-item-row">
                                                <img
                                                    src={
                                                        item.image ||
                                                        "https://images.unsplash.com/photo-1542838132-92c53300491e?w=100"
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

                                    {/* Delivery & Total Strip */}
                                    <div className="mo-summary-strip">
                                        <div className="mo-delivery-info">
                                            <Clock size={13} />
                                            <span>{order.deliveryEstimate || "Processing"}</span>
                                        </div>
                                        <div className="mo-total-paid">
                                            <small>Total</small>
                                            <strong>₹{order.total}</strong>
                                        </div>
                                    </div>

                                    {/* Compact Single-Row Action Bar */}
                                    <div className="mo-actions-row">
                                        <button
                                            type="button"
                                            className="mo-btn mo-btn-invoice"
                                            onClick={() => handleViewInvoiceClick(order)}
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

                                        {isCompletedOrder && (
                                            <button
                                                type="button"
                                                className="mo-btn mo-btn-reorder"
                                                onClick={() => handleReorder(order.items)}
                                            >
                                                <RotateCcw size={14} />
                                                <span>Reorder</span>
                                            </button>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Cancellation Popup Modal (Shared, Styled as Bottom Sheet on Mobile) */}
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