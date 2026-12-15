import React, { useState, useEffect, useMemo } from "react";
import {
    Search,
    Clock,
    SlidersHorizontal,
    X,
    RotateCcw,
    XCircle,
    AlertTriangle,
    ShoppingBag,
    Truck,
    CheckCircle2,
    PackageCheck,
    CreditCard,
    Calendar,
    Hash
} from "lucide-react";
import { adminApiService } from "../services/adminApi";
import "../adminStyles/AdminOrdersPage.css";

const STATUS_OPTIONS = [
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

const CANCELLABLE_ORDER_STATUSES = ["Processing", "Confirmed", "In Transit"];

const ADMIN_CANCEL_REASONS = [
    "Out of stock at local hub",
    "Delivery address outside service zone",
    "Unable to reach customer on phone",
    "Cancelled by Admin upon customer request"
];

const AMOUNT_SCALES = [
    { threshold: 1e21, suffix: "Sx" },
    { threshold: 1e18, suffix: "Qi" },
    { threshold: 1e15, suffix: "Qa" },
    { threshold: 1e12, suffix: "T" },
    { threshold: 1e9, suffix: "B" },
    { threshold: 1e6, suffix: "M" }
];

function formatCompactOrderAmount(val) {
    const num = Math.max(0, Number(val) || 0);
    for (const scale of AMOUNT_SCALES) {
        if (num >= scale.threshold) {
            const scaled = num / scale.threshold;
            const clean = scaled
                .toFixed(2)
                .replace(/\.00$/, "")
                .replace(/(\.\d)0$/, "$1");
            return `₹${clean}${scale.suffix}`;
        }
    }
    return `₹${Math.round(num).toLocaleString("en-IN")}`;
}

function formatExactOrderAmount(val) {
    return `₹${Math.max(0, Number(val) || 0).toLocaleString("en-IN")}`;
}

export default function AdminOrdersPage({ onUnauthorized, onDataMutated }) {
    const [orders, setOrders] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");

    const [editingOrder, setEditingOrder] = useState(null);
    const [editStatus, setEditStatus] = useState("");
    const [editReturnDays, setEditReturnDays] = useState("7");
    const [editDeliveryEst, setEditDeliveryEst] = useState("");
    const [editAdminNotes, setEditAdminNotes] = useState("");
    const [editCancelReason, setEditCancelReason] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    const fetchOrders = async () => {
        setIsLoading(true);
        try {
            const res = await adminApiService.getOrders();
            if (res.ok) {
                setOrders(res.data.orders || []);
            } else if (res.status === 401 || res.status === 403) {
                onUnauthorized();
            }
        } catch (err) {
            console.error("Failed to fetch admin orders:", err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchOrders();
    }, []);

    const summaryCounts = useMemo(() => {
        let active = 0;
        let delivered = 0;
        let returns = 0;
        let cancelled = 0;

        for (const o of orders) {
            if (o.status === "Cancelled") cancelled += 1;
            else if (CANCELLABLE_ORDER_STATUSES.includes(o.status)) active += 1;
            else if (o.status === "Delivered" || o.status === "Completed") delivered += 1;
            else returns += 1;
        }
        return { total: orders.length, active, delivered, returns, cancelled };
    }, [orders]);

    const filteredOrders = useMemo(() => {
        return orders.filter((o) => {
            if (statusFilter === "active") {
                if (!CANCELLABLE_ORDER_STATUSES.includes(o.status)) return false;
            } else if (statusFilter === "delivered") {
                if (!["Delivered", "Completed"].includes(o.status)) return false;
            } else if (statusFilter === "returns") {
                if (
                    ![
                        "Return Requested",
                        "Exchange Requested",
                        "Pickup Delivery Partner",
                        "Refund Initiated",
                        "Refund Successful",
                        "Replacement Dispatched",
                        "Exchange Completed"
                    ].includes(o.status)
                ) {
                    return false;
                }
            } else if (statusFilter === "cancelled" && o.status !== "Cancelled") {
                return false;
            }

            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase();
            return (
                String(o.orderId || "").toLowerCase().includes(q) ||
                String(o.userEmail || "").toLowerCase().includes(q)
            );
        });
    }, [orders, statusFilter, searchQuery]);

    const openEditModal = (ord, forceCancelMode = false) => {
        const canCancelThisOrder = CANCELLABLE_ORDER_STATUSES.includes(ord.status);
        const shouldCancel = forceCancelMode && canCancelThisOrder;

        setEditingOrder(ord);
        setEditStatus(shouldCancel ? "Cancelled" : ord.status || "Processing");
        setEditReturnDays(
            typeof ord.returnWindowDays === "number" ? String(ord.returnWindowDays) : "7"
        );
        setEditDeliveryEst(ord.deliveryEstimate || "");
        setEditAdminNotes(ord.adminNotes || "");
        setEditCancelReason(
            ord.cancelReason || (shouldCancel ? ADMIN_CANCEL_REASONS[0] : "")
        );
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!editingOrder || isSaving) return;

        if (editStatus === "Cancelled" && !editCancelReason.trim()) {
            alert("Please enter a reason for cancelling this order.");
            return;
        }

        setIsSaving(true);
        try {
            const res = await adminApiService.updateOrderAdmin(editingOrder.orderId, {
                status: editStatus,
                returnWindowDays: editReturnDays === "" ? null : Number(editReturnDays),
                deliveryEstimate: editDeliveryEst,
                adminNotes: editAdminNotes,
                cancelReason: editStatus === "Cancelled" ? editCancelReason.trim() : ""
            });
            if (res.ok) {
                setEditingOrder(null);
                await fetchOrders();
                if (onDataMutated) onDataMutated();
            } else {
                alert(res.data?.message || "Failed to update order.");
            }
        } catch {
            alert("Server error updating order.");
        } finally {
            setIsSaving(false);
        }
    };

    const availableModalStatuses = useMemo(() => {
        if (!editingOrder) return STATUS_OPTIONS;
        if (
            CANCELLABLE_ORDER_STATUSES.includes(editingOrder.status) ||
            editingOrder.status === "Cancelled"
        ) {
            return STATUS_OPTIONS;
        }
        return STATUS_OPTIONS.filter((st) => st !== "Cancelled");
    }, [editingOrder]);

    return (
        <div className="ao-page-stack">
            {/* Top 4-Card Order Overview Strip */}
            <div className="ao-kpi-strip">
                <div className="ao-kpi-tile" onClick={() => setStatusFilter("all")}>
                    <div className="ao-kpi-icon slate">
                        <ShoppingBag size={17} />
                    </div>
                    <div>
                        <span>Total Orders</span>
                        <strong>{summaryCounts.total}</strong>
                    </div>
                </div>

                <div className="ao-kpi-tile" onClick={() => setStatusFilter("active")}>
                    <div className="ao-kpi-icon blue">
                        <Truck size={17} />
                    </div>
                    <div>
                        <span>In Progress</span>
                        <strong>{summaryCounts.active}</strong>
                    </div>
                </div>

                <div className="ao-kpi-tile" onClick={() => setStatusFilter("delivered")}>
                    <div className="ao-kpi-icon emerald">
                        <PackageCheck size={17} />
                    </div>
                    <div>
                        <span>Delivered</span>
                        <strong>{summaryCounts.delivered}</strong>
                    </div>
                </div>

                <div className="ao-kpi-tile" onClick={() => setStatusFilter("returns")}>
                    <div className="ao-kpi-icon amber">
                        <RotateCcw size={17} />
                    </div>
                    <div>
                        <span>Returns & Cancelled</span>
                        <strong>{summaryCounts.returns + summaryCounts.cancelled}</strong>
                    </div>
                </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="ao-toolbar-card">
                <div className="ao-filter-pills">
                    {[
                        { id: "all", label: `All (${summaryCounts.total})` },
                        { id: "active", label: `Active (${summaryCounts.active})` },
                        { id: "delivered", label: `Delivered (${summaryCounts.delivered})` },
                        { id: "returns", label: `Returns (${summaryCounts.returns})` },
                        { id: "cancelled", label: `Cancelled (${summaryCounts.cancelled})` }
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            className={`ao-pill-btn ${statusFilter === tab.id ? "active" : ""}`}
                            onClick={() => setStatusFilter(tab.id)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="ao-search-box">
                    <Search size={15} />
                    <input
                        type="text"
                        placeholder="Search Order ID or customer email..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            {/* Full-Height Order Ledger Card */}
            <div className="ao-ledger-card">
                {isLoading ? (
                    <div
                        className="skeleton-box"
                        style={{ height: "280px", borderRadius: "14px" }}
                    />
                ) : filteredOrders.length === 0 ? (
                    <div className="ao-empty-state">
                        <CheckCircle2 size={36} color="#94a3b8" />
                        <h4>No Orders Found</h4>
                        <p>No orders match your selected status filter or search query.</p>
                    </div>
                ) : (
                    <div className="ao-table-wrap">
                        <table className="ao-table">
                            <thead>
                                <tr>
                                    <th>Order Reference</th>
                                    <th>Customer</th>
                                    <th>Order Summary</th>
                                    <th>Return Window</th>
                                    <th>Status</th>
                                    <th style={{ textAlign: "right" }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredOrders.map((ord) => {
                                    const days =
                                        typeof ord.returnWindowDays === "number"
                                            ? ord.returnWindowDays
                                            : 7;
                                    const isCancelled = ord.status === "Cancelled";
                                    const canCancel = CANCELLABLE_ORDER_STATUSES.includes(
                                        ord.status
                                    );
                                    const numTotal = Number(ord.total || 0);
                                    const isLargeAmount = numTotal >= 1e6;
                                    const exactAmountText = formatExactOrderAmount(numTotal);

                                    return (
                                        <tr key={ord._id}>
                                            <td>
                                                <div className="ao-id-cell">
                                                    <span className="ao-id-badge">
                                                        <Hash size={12} /> {ord.orderId}
                                                    </span>
                                                    <small>
                                                        <Calendar size={11} />{" "}
                                                        {new Date(ord.createdAt).toLocaleDateString(
                                                            "en-IN",
                                                            {
                                                                day: "2-digit",
                                                                month: "short",
                                                                year: "numeric"
                                                            }
                                                        )}
                                                    </small>
                                                </div>
                                            </td>
                                            <td>
                                                <div className="ao-cust-cell">
                                                    <strong>
                                                        {ord.deliveryAddress?.fullName ||
                                                            ord.userEmail?.split("@")[0]}
                                                    </strong>
                                                    <span>{ord.userEmail}</span>
                                                </div>
                                            </td>
                                            <td>
                                                <div className="ao-amount-cell">
                                                    <strong title={exactAmountText}>
                                                        {formatCompactOrderAmount(numTotal)}
                                                    </strong>
                                                    {isLargeAmount && (
                                                        <small
                                                            style={{
                                                                display: "block",
                                                                fontSize: 10.5,
                                                                color: "#64748b",
                                                                fontWeight: 600
                                                            }}
                                                        >
                                                            {exactAmountText}
                                                        </small>
                                                    )}
                                                    <span>
                                                        <CreditCard size={11} />{" "}
                                                        {ord.items?.length || 0} items ·{" "}
                                                        {ord.paymentMethod}
                                                    </span>
                                                    {ord.returnRequest?.reason && (
                                                        <small className="ao-rx-note">
                                                            <RotateCcw size={11} />{" "}
                                                            {ord.returnRequest.reason}
                                                        </small>
                                                    )}
                                                    {isCancelled && ord.cancelReason && (
                                                        <small className="ao-cancel-note">
                                                            Reason: {ord.cancelReason}
                                                        </small>
                                                    )}
                                                </div>
                                            </td>
                                            <td>
                                                <span className="ao-days-badge">
                                                    <Clock size={12} /> {days} days
                                                </span>
                                            </td>
                                            <td>
                                                <span
                                                    className={`ao-status-pill ${ord.status
                                                        .toLowerCase()
                                                        .replace(/\s+/g, "-")}`}
                                                >
                                                    {ord.status}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="ao-row-actions">
                                                    <button
                                                        type="button"
                                                        className="ao-manage-btn"
                                                        onClick={() => openEditModal(ord, false)}
                                                    >
                                                        <SlidersHorizontal size={13} /> Manage
                                                    </button>
                                                    {canCancel && (
                                                        <button
                                                            type="button"
                                                            className="ao-admin-cancel-btn"
                                                            onClick={() => openEditModal(ord, true)}
                                                            title="Cancel Order from Admin"
                                                        >
                                                            <XCircle size={13} /> Cancel
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {editingOrder && (
                <div
                    className="ao-modal-backdrop"
                    onClick={() => !isSaving && setEditingOrder(null)}
                >
                    <div className="ao-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="ao-modal-head">
                            <h3>Manage Order #{editingOrder.orderId}</h3>
                            <button type="button" onClick={() => setEditingOrder(null)}>
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSave} className="ao-modal-form">
                            <div className="ao-field">
                                <label>Order Status</label>
                                <select
                                    value={editStatus}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setEditStatus(val);
                                        if (val === "Cancelled" && !editCancelReason) {
                                            setEditCancelReason(ADMIN_CANCEL_REASONS[0]);
                                        }
                                    }}
                                >
                                    {availableModalStatuses.map((st) => (
                                        <option key={st} value={st}>
                                            {st}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {editStatus === "Cancelled" && (
                                <div className="ao-cancel-reason-box">
                                    <div className="ao-cancel-reason-head">
                                        <AlertTriangle size={14} />
                                        <span>Admin Cancellation Reason (Sent to Customer)</span>
                                    </div>
                                    <div className="ao-reason-chips">
                                        {ADMIN_CANCEL_REASONS.map((r) => (
                                            <button
                                                key={r}
                                                type="button"
                                                className={`ao-reason-chip ${
                                                    editCancelReason === r ? "active" : ""
                                                }`}
                                                onClick={() => setEditCancelReason(r)}
                                            >
                                                {r}
                                            </button>
                                        ))}
                                    </div>
                                    <input
                                        type="text"
                                        placeholder="Enter cancellation reason..."
                                        value={editCancelReason}
                                        onChange={(e) => setEditCancelReason(e.target.value)}
                                        required
                                    />
                                </div>
                            )}

                            <div className="ao-field">
                                <label>Return / Exchange Window (Days)</label>
                                <input
                                    type="number"
                                    min="0"
                                    max="60"
                                    value={editReturnDays}
                                    onChange={(e) => setEditReturnDays(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="ao-field">
                                <label>Delivery Estimate Text</label>
                                <input
                                    type="text"
                                    value={editDeliveryEst}
                                    onChange={(e) => setEditDeliveryEst(e.target.value)}
                                />
                            </div>

                            <div className="ao-field">
                                <label>Admin Note</label>
                                <input
                                    type="text"
                                    placeholder="Optional internal note"
                                    value={editAdminNotes}
                                    onChange={(e) => setEditAdminNotes(e.target.value)}
                                />
                            </div>

                            <div className="ao-modal-actions">
                                <button
                                    type="button"
                                    className="ao-cancel-btn"
                                    onClick={() => setEditingOrder(null)}
                                >
                                    Close
                                </button>
                                <button
                                    type="submit"
                                    className={`ao-save-btn ${
                                        editStatus === "Cancelled" ? "danger" : ""
                                    }`}
                                    disabled={isSaving}
                                >
                                    {isSaving
                                        ? "Saving..."
                                        : editStatus === "Cancelled"
                                        ? "Confirm Admin Cancellation"
                                        : "Save Changes"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}