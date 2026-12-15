import React, { useState, useEffect, useMemo } from "react";
import {
    Search,
    Users,
    Unlock,
    Lock,
    Phone,
    Mail,
    MapPin,
    ShoppingBag,
    IndianRupee,
    Eye,
    X,
    Calendar,
    Clock,
    Package,
    UserCheck,
    Ban,
    ShieldCheck,
    Wallet,
    AlertTriangle
} from "lucide-react";
import { adminApiService } from "../services/adminApi";
import "../adminStyles/AdminCustomersPage.css";

const BAN_REASON_PRESETS = [
    "Repeated fake COD orders / delivery refusals",
    "Unpaid overdue Udhar credit balance",
    "Suspicious or abusive account activity",
    "Violation of Kisan SuperMall store terms"
];

const SPEND_SCALES = [
    { threshold: 1e21, suffix: "Sx" },
    { threshold: 1e18, suffix: "Qi" },
    { threshold: 1e15, suffix: "Qa" },
    { threshold: 1e12, suffix: "T" },
    { threshold: 1e9, suffix: "B" },
    { threshold: 1e6, suffix: "M" }
];

function formatCompactSpend(val) {
    const num = Math.max(0, Number(val) || 0);
    for (const scale of SPEND_SCALES) {
        if (num >= scale.threshold) {
            const scaled = num / scale.threshold;
            const clean = scaled.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
            return `₹${clean}${scale.suffix}`;
        }
    }
    return `₹${num.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function formatExactSpend(val) {
    return `₹${Math.max(0, Number(val) || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

export default function AdminCustomersPage({ onUnauthorized }) {
    const [customers, setCustomers] = useState([]);
    const [orders, setOrders] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filterType, setFilterType] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [inspectedCustomerId, setInspectedCustomerId] = useState(null);

    const [banTargetCustomer, setBanTargetCustomer] = useState(null);
    const [banReasonInput, setBanReasonInput] = useState(BAN_REASON_PRESETS[0]);
    const [isUpdatingAccount, setIsUpdatingAccount] = useState(false);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const [custRes, ordRes] = await Promise.all([
                adminApiService.getCustomers(),
                adminApiService.getOrders()
            ]);

            if (
                custRes.status === 401 ||
                custRes.status === 403 ||
                ordRes.status === 401 ||
                ordRes.status === 403
            ) {
                onUnauthorized();
                return;
            }

            if (custRes.ok) setCustomers(custRes.data.customers || []);
            if (ordRes.ok) setOrders(ordRes.data.orders || []);
        } catch (err) {
            console.error("Failed to load customers:", err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const inspectedCustomer = useMemo(
        () => customers.find((c) => c._id === inspectedCustomerId) || null,
        [customers, inspectedCustomerId]
    );

    const filteredCustomers = useMemo(() => {
        return customers
            .filter((c) => {
                if (filterType === "udhar" && !c.isUdharUnlocked) return false;
                if (filterType === "banned" && !c.isBanned) return false;
                if (!searchQuery.trim()) return true;
                const q = searchQuery.toLowerCase();
                return (
                    String(c.name || "").toLowerCase().includes(q) ||
                    String(c.email || "").toLowerCase().includes(q) ||
                    String(c.phone || "").includes(q)
                );
            })
            .sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0));
    }, [customers, filterType, searchQuery]);

    const inspectedCustomerOrders = useMemo(() => {
        if (!inspectedCustomer?.email) return [];
        const targetEmail = inspectedCustomer.email.toLowerCase();
        return orders.filter(
            (o) => String(o.userEmail || "").toLowerCase() === targetEmail
        );
    }, [inspectedCustomer, orders]);

    const formatDateLabel = (value, emptyFallback = "Not Available") => {
        if (!value) return emptyFallback;
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return emptyFallback;
        return d.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    };

    const formatLastActiveLabel = (cust) => {
        if (!cust?.lastActiveAt) {
            return "No activity since signup";
        }
        const activeDate = new Date(cust.lastActiveAt);
        if (Number.isNaN(activeDate.getTime())) {
            return "No activity since signup";
        }
        return activeDate.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    };

    const handleToggleUdhar = async (cust) => {
        if (isUpdatingAccount) return;
        const nextEnabled = !cust.isUdharUnlocked;
        setIsUpdatingAccount(true);
        try {
            const res = await adminApiService.setCustomerUdhar(cust._id, nextEnabled);
            if (res.ok) {
                await loadData();
            } else {
                alert(res.data?.message || "Failed to update Udhar status.");
            }
        } catch {
            alert("Server error updating Udhar status.");
        } finally {
            setIsUpdatingAccount(false);
        }
    };

    const handleConfirmBanToggle = async (e) => {
        e.preventDefault();
        if (!banTargetCustomer || isUpdatingAccount) return;

        const nextBanned = !banTargetCustomer.isBanned;
        if (nextBanned && !banReasonInput.trim()) {
            alert("Please enter a reason for banning this customer.");
            return;
        }

        setIsUpdatingAccount(true);
        try {
            const res = await adminApiService.setCustomerBan(
                banTargetCustomer._id,
                nextBanned,
                nextBanned ? banReasonInput.trim() : ""
            );
            if (res.ok) {
                setBanTargetCustomer(null);
                await loadData();
            } else {
                alert(res.data?.message || "Failed to update ban status.");
            }
        } catch {
            alert("Server error updating user status.");
        } finally {
            setIsUpdatingAccount(false);
        }
    };

    const primaryAddr = inspectedCustomer?.addresses?.[0] || {};
    const buildingValue =
        primaryAddr.landmark || primaryAddr.houseNo || primaryAddr.building || "Not Provided";
    const streetValue = primaryAddr.street || "Not Provided";
    const cityValue = primaryAddr.city || "Not Provided";
    const pincodeValue = primaryAddr.pincode || "Not Provided";

    return (
        <div className="ac-page-stack">
            {/* Filter & Search Toolbar */}
            <div className="ac-toolbar-card">
                <div className="ac-filter-pills">
                    <button
                        type="button"
                        className={`ac-pill-btn ${filterType === "all" ? "active" : ""}`}
                        onClick={() => setFilterType("all")}
                    >
                        All Customers ({customers.length})
                    </button>
                    <button
                        type="button"
                        className={`ac-pill-btn ${filterType === "udhar" ? "active" : ""}`}
                        onClick={() => setFilterType("udhar")}
                    >
                        Udhar Active ({customers.filter((c) => c.isUdharUnlocked).length})
                    </button>
                    <button
                        type="button"
                        className={`ac-pill-btn ${filterType === "banned" ? "active" : ""}`}
                        onClick={() => setFilterType("banned")}
                    >
                        Banned ({customers.filter((c) => c.isBanned).length})
                    </button>
                </div>

                <div className="ac-search-box">
                    <Search size={15} />
                    <input
                        type="text"
                        placeholder="Search name, email, or mobile..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            {/* Customers Table */}
            <div className="ac-table-card">
                {isLoading ? (
                    <div
                        className="skeleton-box"
                        style={{ height: "240px", borderRadius: "14px" }}
                    />
                ) : filteredCustomers.length === 0 ? (
                    <div className="ac-empty-state">
                        <Users size={36} color="#64748b" />
                        <h4>No Customers Found</h4>
                        <p>No customer accounts match your current filter.</p>
                    </div>
                ) : (
                    <div className="ac-table-wrap">
                        <table className="ac-table">
                            <thead>
                                <tr>
                                    <th>Customer</th>
                                    <th>Email</th>
                                    <th>Orders & Spend</th>
                                    <th>Udhar Credit</th>
                                    <th>Account Status</th>
                                    <th>Joined / Last Active</th>
                                    <th style={{ textAlign: "right" }}>Controls</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredCustomers.map((cust) => {
                                    const initials = (cust.name || cust.email || "U")
                                        .trim()
                                        .slice(0, 2)
                                        .toUpperCase();
                                    const exactSpendText = formatExactSpend(cust.totalSpent);

                                    return (
                                        <tr
                                            key={cust._id || cust.email}
                                            className={cust.isBanned ? "is-banned-row" : ""}
                                        >
                                            <td>
                                                <div className="ac-user-cell">
                                                    <div className="ac-avatar">{initials}</div>
                                                    <div className="ac-user-meta">
                                                        <strong>{cust.name || "Customer"}</strong>
                                                        <span>{cust.phone || "No phone"}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="ac-email-cell">{cust.email}</td>
                                            <td>
                                                <div className="ac-spend-stack">
                                                    <strong title={exactSpendText}>
                                                        {formatCompactSpend(cust.totalSpent)}
                                                    </strong>
                                                    <span>
                                                        <ShoppingBag size={11} />{" "}
                                                        {cust.validOrders || 0} orders
                                                    </span>
                                                </div>
                                            </td>
                                            <td>
                                                <button
                                                    type="button"
                                                    className={`ac-udhar-toggle-btn ${
                                                        cust.isUdharUnlocked ? "enabled" : "disabled"
                                                    }`}
                                                    onClick={() => handleToggleUdhar(cust)}
                                                    disabled={isUpdatingAccount}
                                                    title="Click to enable or disable Udhar credit"
                                                >
                                                    {cust.isUdharUnlocked ? (
                                                        <>
                                                            <Unlock size={12} /> Udhar Enabled
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Lock size={12} /> Enable Udhar
                                                        </>
                                                    )}
                                                </button>
                                            </td>
                                            <td>
                                                {cust.isBanned ? (
                                                    <span className="ac-account-pill banned">
                                                        <Ban size={11} /> Banned
                                                    </span>
                                                ) : (
                                                    <span className="ac-account-pill active">
                                                        <ShieldCheck size={11} /> Active
                                                    </span>
                                                )}
                                            </td>
                                            <td className="ac-date-cell">
                                                <div>Joined: {formatDateLabel(cust.createdAt)}</div>
                                                <small
                                                    style={{
                                                        display: "block",
                                                        fontSize: 11,
                                                        color: "#94a3b8"
                                                    }}
                                                >
                                                    Active: {formatLastActiveLabel(cust)}
                                                </small>
                                            </td>
                                            <td>
                                                <div className="ac-row-actions">
                                                    <button
                                                        type="button"
                                                        className="ac-inspect-btn"
                                                        onClick={() =>
                                                            setInspectedCustomerId(cust._id)
                                                        }
                                                    >
                                                        <Eye size={13} /> Inspect
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className={`ac-ban-btn ${
                                                            cust.isBanned ? "unban" : ""
                                                        }`}
                                                        onClick={() => {
                                                            setBanTargetCustomer(cust);
                                                            setBanReasonInput(
                                                                cust.banReason ||
                                                                    BAN_REASON_PRESETS[0]
                                                            );
                                                        }}
                                                    >
                                                        <Ban size={13} />{" "}
                                                        {cust.isBanned ? "Unban" : "Ban"}
                                                    </button>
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

            {/* Ban / Unban Customer Reason Modal */}
            {banTargetCustomer && (
                <div
                    className="ac-modal-backdrop"
                    onClick={() => !isUpdatingAccount && setBanTargetCustomer(null)}
                >
                    <div
                        className="ac-ban-modal-card"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="ac-modal-header">
                            <div className="ac-modal-title">
                                <AlertTriangle
                                    size={18}
                                    color={banTargetCustomer.isBanned ? "#065f46" : "#dc2626"}
                                />
                                <h3>
                                    {banTargetCustomer.isBanned
                                        ? `Restore Account: ${banTargetCustomer.name}`
                                        : `Ban Customer: ${banTargetCustomer.name}`}
                                </h3>
                            </div>
                            <button
                                type="button"
                                className="ac-modal-close"
                                onClick={() => setBanTargetCustomer(null)}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleConfirmBanToggle} className="ac-ban-form">
                            {!banTargetCustomer.isBanned ? (
                                <>
                                    <p className="ac-ban-warning">
                                        Banning blocks <strong>{banTargetCustomer.email}</strong>{" "}
                                        from adding items to cart or placing orders, and sends{" "}
                                        <strong>"Your ID got banned by Admin"</strong> to their
                                        Notification Center.
                                    </p>

                                    <div className="ac-reason-chips">
                                        {BAN_REASON_PRESETS.map((preset) => (
                                            <button
                                                key={preset}
                                                type="button"
                                                className={`ac-reason-chip ${
                                                    banReasonInput === preset ? "active" : ""
                                                }`}
                                                onClick={() => setBanReasonInput(preset)}
                                            >
                                                {preset}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="ac-ban-field">
                                        <label>Ban Reason (Shown in Notification Center)</label>
                                        <input
                                            type="text"
                                            placeholder="Enter reason why this user is banned..."
                                            value={banReasonInput}
                                            onChange={(e) => setBanReasonInput(e.target.value)}
                                            required
                                        />
                                    </div>
                                </>
                            ) : (
                                <p className="ac-ban-warning restore">
                                    Restore ordering and cart access for{" "}
                                    <strong>{banTargetCustomer.email}</strong>?
                                </p>
                            )}

                            <div className="ac-ban-actions">
                                <button
                                    type="button"
                                    className="ac-btn-neutral"
                                    onClick={() => setBanTargetCustomer(null)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className={`ac-btn-confirm-ban ${
                                        banTargetCustomer.isBanned ? "restore" : ""
                                    }`}
                                    disabled={isUpdatingAccount}
                                >
                                    {isUpdatingAccount
                                        ? "Updating..."
                                        : banTargetCustomer.isBanned
                                        ? "Confirm Unban"
                                        : "Ban User & Notify"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Customer Inspection Modal */}
            {inspectedCustomer && (
                <div
                    className="ac-modal-backdrop"
                    onClick={() => setInspectedCustomerId(null)}
                >
                    <div
                        className="ac-modal-card"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-label="Customer Inspection Profile"
                    >
                        <div className="ac-modal-header">
                            <div className="ac-modal-title">
                                <UserCheck size={18} />
                                <h3>Customer Inspection Profile</h3>
                            </div>
                            <button
                                type="button"
                                className="ac-modal-close"
                                onClick={() => setInspectedCustomerId(null)}
                                aria-label="Close inspection modal"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="ac-modal-body">
                            <div className="ac-profile-hero">
                                <div className="ac-hero-avatar">
                                    {(inspectedCustomer.name || inspectedCustomer.email || "U")
                                        .trim()
                                        .slice(0, 2)
                                        .toUpperCase()}
                                </div>
                                <div className="ac-hero-details">
                                    <h4>{inspectedCustomer.name || "Customer"}</h4>
                                    <div className="ac-hero-email">
                                        <Mail size={13} />
                                        <span>{inspectedCustomer.email}</span>
                                    </div>
                                    <div className="ac-hero-tags">
                                        <span className="ac-meta-chip">
                                            <Phone size={12} />
                                            <span>{inspectedCustomer.phone || "Not Provided"}</span>
                                        </span>
                                        <span className="ac-meta-chip">
                                            <span>
                                                {inspectedCustomer.gender || "Not specified"}
                                            </span>
                                        </span>
                                        <span
                                            className={`ac-meta-chip ${
                                                inspectedCustomer.isBanned ? "banned" : ""
                                            }`}
                                        >
                                            {inspectedCustomer.isBanned
                                                ? `Banned: ${inspectedCustomer.banReason}`
                                                : "Account Active"}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="ac-modal-quick-controls">
                                <button
                                    type="button"
                                    className={`ac-udhar-toggle-btn ${
                                        inspectedCustomer.isUdharUnlocked ? "enabled" : "disabled"
                                    }`}
                                    onClick={() => handleToggleUdhar(inspectedCustomer)}
                                    disabled={isUpdatingAccount}
                                >
                                    <Wallet size={14} />
                                    <span>
                                        {inspectedCustomer.isUdharUnlocked
                                            ? "Disable Udhar Credit"
                                            : "Enable Udhar Credit"}
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    className={`ac-ban-btn ${
                                        inspectedCustomer.isBanned ? "unban" : ""
                                    }`}
                                    onClick={() => {
                                        setBanTargetCustomer(inspectedCustomer);
                                        setBanReasonInput(
                                            inspectedCustomer.banReason || BAN_REASON_PRESETS[0]
                                        );
                                    }}
                                >
                                    <Ban size={14} />
                                    <span>
                                        {inspectedCustomer.isBanned
                                            ? "Unban User Account"
                                            : "Ban User Account"}
                                    </span>
                                </button>
                            </div>

                            <div className="ac-stat-cards-grid">
                                <div className="ac-stat-box">
                                    <div className="ac-stat-icon emerald">
                                        <Package size={16} />
                                    </div>
                                    <span>Total Orders</span>
                                    <strong>{inspectedCustomer.validOrders || 0}</strong>
                                </div>

                                <div className="ac-stat-box">
                                    <div className="ac-stat-icon teal">
                                        <IndianRupee size={16} />
                                    </div>
                                    <span>Total Expenditure</span>
                                    <strong title={formatExactSpend(inspectedCustomer.totalSpent)}>
                                        {formatCompactSpend(inspectedCustomer.totalSpent)}
                                    </strong>
                                </div>

                                <div className="ac-stat-box">
                                    <div className="ac-stat-icon amber">
                                        <Calendar size={16} />
                                    </div>
                                    <span>Registration Date</span>
                                    <strong>{formatDateLabel(inspectedCustomer.createdAt)}</strong>
                                </div>

                                <div className="ac-stat-box">
                                    <div className="ac-stat-icon slate">
                                        <Clock size={16} />
                                    </div>
                                    <span>Last Profile Activity</span>
                                    <strong>{formatLastActiveLabel(inspectedCustomer)}</strong>
                                </div>
                            </div>

                            <div className="ac-sub-section">
                                <h5>
                                    <MapPin size={15} /> Registered Delivery Address
                                </h5>
                                <div className="ac-addr-grid">
                                    <div className="ac-addr-field">
                                        <small>BUILDING / HOUSE / LANDMARK</small>
                                        <strong>{buildingValue}</strong>
                                    </div>
                                    <div className="ac-addr-field">
                                        <small>PINCODE</small>
                                        <strong>{pincodeValue}</strong>
                                    </div>
                                    <div className="ac-addr-field wide">
                                        <small>STREET ADDRESS</small>
                                        <strong>{streetValue}</strong>
                                    </div>
                                    <div className="ac-addr-field">
                                        <small>CITY</small>
                                        <strong>{cityValue}</strong>
                                    </div>
                                    <div className="ac-addr-field">
                                        <small>GENDER</small>
                                        <strong>{inspectedCustomer.gender || "Not Specified"}</strong>
                                    </div>
                                </div>
                            </div>

                            <div className="ac-sub-section">
                                <h5>
                                    <ShoppingBag size={15} /> Order History (
                                    {inspectedCustomerOrders.length})
                                </h5>

                                {inspectedCustomerOrders.length === 0 ? (
                                    <div className="ac-no-orders-box">
                                        <Package size={24} />
                                        <span>This user has not placed any orders yet.</span>
                                    </div>
                                ) : (
                                    <div className="ac-order-history-list">
                                        {inspectedCustomerOrders.map((ord) => (
                                            <div key={ord._id} className="ac-order-row-item">
                                                <div>
                                                    <strong>#{ord.orderId}</strong>
                                                    <small>
                                                        {formatDateLabel(ord.createdAt)} ·{" "}
                                                        {ord.items?.length || 0} item(s)
                                                    </small>
                                                </div>
                                                <div className="ac-order-row-right">
                                                    <strong title={formatExactSpend(ord.total)}>
                                                        {formatCompactSpend(ord.total)}
                                                    </strong>
                                                    <span className="ac-order-status-tag">
                                                        {ord.status}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="ac-modal-footer">
                            <button
                                type="button"
                                className="ac-close-inspection-btn"
                                onClick={() => setInspectedCustomerId(null)}
                            >
                                Close Inspection
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}