import React, { useState, useEffect, useMemo } from "react";
import {
    Search,
    Clock,
    SlidersHorizontal,
    X,
    RotateCcw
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
                if (!["Processing", "Confirmed", "In Transit"].includes(o.status)) return false;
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

    const openEditModal = (ord) => {
        setEditingOrder(ord);
        setEditStatus(ord.status || "Processing");
        setEditReturnDays(
            typeof ord.returnWindowDays === "number" ? String(ord.returnWindowDays) : "7"
        );
        setEditDeliveryEst(ord.deliveryEstimate || "");
        setEditAdminNotes(ord.adminNotes || "");
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!editingOrder || isSaving) return;

        setIsSaving(true);
        try {
            const res = await adminApiService.updateOrderAdmin(editingOrder.orderId, {
                status: editStatus,
                returnWindowDays: editReturnDays === "" ? null : Number(editReturnDays),
                deliveryEstimate: editDeliveryEst,
                adminNotes: editAdminNotes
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
                                                <button
                                                    type="button"
                                                    className="ao-manage-btn"
                                                    onClick={() => openEditModal(ord)}
                                                >
                                                    <SlidersHorizontal size={13} /> Edit
                                                </button>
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
                                    onChange={(e) => setEditStatus(e.target.value)}
                                >
                                    {STATUS_OPTIONS.map((st) => (
                                        <option key={st} value={st}>
                                            {st}
                                        </option>
                                    ))}
                                </select>
                            </div>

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
                                    Cancel
                                </button>
                                <button type="submit" className="ao-save-btn" disabled={isSaving}>
                                    {isSaving ? "Saving..." : "Save Changes"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}