import React, { useState, useEffect, useMemo } from "react";
import {
    Search,
    Clock,
    SlidersHorizontal,
    X,
    RotateCcw,
    XCircle,
    AlertTriangle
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
            <div className="ao-toolbar-card">
                <div className="ao-filter-pills">
                    {[
                        { id: "all", label: `All (${orders.length})` },
                        { id: "active", label: "Active" },
                        { id: "delivered", label: "Delivered" },
                        { id: "returns", label: "Returns & Exchange" },
                        { id: "cancelled", label: "Cancelled" }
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

            <div className="ao-table-card">
                {isLoading ? (
                    <div className="skeleton-box" style={{ height: "220px", borderRadius: "14px" }} />
                ) : filteredOrders.length === 0 ? (
                    <p className="ao-empty">No orders found for this filter.</p>
                ) : (
                    <div className="ao-table-wrap">
                        <table className="ao-table">
                            <thead>
                                <tr>
                                    <th>Order ID</th>
                                    <th>Customer</th>
                                    <th>Items & Amount</th>
                                    <th>Return Window</th>
                                    <th>Status</th>
                                    <th>Manage</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredOrders.map((ord) => {
                                    const days =
                                        typeof ord.returnWindowDays === "number"
                                            ? ord.returnWindowDays
                                            : 7;
                                    const isCancelled = ord.status === "Cancelled";
                                    const canCancel = CANCELLABLE_ORDER_STATUSES.includes(ord.status);

                                    return (
                                        <tr key={ord._id}>
                                            <td>
                                                <strong>#{ord.orderId}</strong>
                                                <small>
                                                    {new Date(ord.createdAt).toLocaleDateString(
                                                        "en-IN",
                                                        { day: "2-digit", month: "short" }
                                                    )}
                                                </small>
                                            </td>
                                            <td>{ord.userEmail}</td>
                                            <td>
                                                <strong>₹{ord.total}</strong>
                                                <small>
                                                    {ord.items?.length || 0} items ·{" "}
                                                    {ord.paymentMethod}
                                                </small>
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
                                                        <SlidersHorizontal size={13} /> Edit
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
                            <h3>Update Order #{editingOrder.orderId}</h3>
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