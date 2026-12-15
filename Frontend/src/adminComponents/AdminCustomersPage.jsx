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
    UserCheck
} from "lucide-react";
import { adminApiService } from "../services/adminApi";
import "../adminStyles/AdminCustomersPage.css";

export default function AdminCustomersPage({ onUnauthorized }) {
    const [customers, setCustomers] = useState([]);
    const [orders, setOrders] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filterType, setFilterType] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [inspectedCustomer, setInspectedCustomer] = useState(null);

    useEffect(() => {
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

                if (custRes.ok) {
                    setCustomers(custRes.data.customers || []);
                }
                if (ordRes.ok) {
                    setOrders(ordRes.data.orders || []);
                }
            } catch (err) {
                console.error("Failed to load customers:", err);
            } finally {
                setIsLoading(false);
            }
        };

        loadData();
    }, []);

    const filteredCustomers = useMemo(() => {
        return customers
            .filter((c) => {
                if (filterType === "udhar" && !c.isUdharUnlocked) return false;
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

    const formatDateLabel = (value) => {
        if (!value) return "Not Available";
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return "Not Available";
        return d.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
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
                        Udhar Unlocked ({customers.filter((c) => c.isUdharUnlocked).length})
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
                        style={{ height: "220px", borderRadius: "14px" }}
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
                                    <th>Total Orders</th>
                                    <th>Total Spend</th>
                                    <th>Udhar Status</th>
                                    <th>Joined Date</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredCustomers.map((cust) => {
                                    const initials = (cust.name || cust.email || "U")
                                        .trim()
                                        .slice(0, 2)
                                        .toUpperCase();

                                    return (
                                        <tr key={cust._id || cust.email}>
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
                                                <span className="ac-orders-badge">
                                                    <ShoppingBag size={12} />
                                                    <span>{cust.validOrders || 0}</span>
                                                </span>
                                            </td>
                                            <td>
                                                <strong className="ac-spend-val">
                                                    ₹
                                                    {Number(cust.totalSpent || 0).toLocaleString(
                                                        "en-IN",
                                                        {
                                                            minimumFractionDigits: 2,
                                                            maximumFractionDigits: 2
                                                        }
                                                    )}
                                                </strong>
                                            </td>
                                            <td>
                                                <span
                                                    className={`ac-udhar-pill ${
                                                        cust.isUdharUnlocked ? "unlocked" : "locked"
                                                    }`}
                                                >
                                                    {cust.isUdharUnlocked ? (
                                                        <>
                                                            <Unlock size={11} /> Udhar Active
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Lock size={11} />{" "}
                                                            {cust.validOrders || 0}/10 Orders
                                                        </>
                                                    )}
                                                </span>
                                            </td>
                                            <td className="ac-date-cell">
                                                {formatDateLabel(cust.createdAt)}
                                            </td>
                                            <td>
                                                <button
                                                    type="button"
                                                    className="ac-inspect-btn"
                                                    onClick={() => setInspectedCustomer(cust)}
                                                >
                                                    <Eye size={14} />
                                                    <span>Inspect Profile</span>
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

            {/* Customer Inspection Modal */}
            {inspectedCustomer && (
                <div
                    className="ac-modal-backdrop"
                    onClick={() => setInspectedCustomer(null)}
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
                                onClick={() => setInspectedCustomer(null)}
                                aria-label="Close inspection modal"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="ac-modal-body">
                            {/* Profile Summary Hero */}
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
                                            {inspectedCustomer.isUdharUnlocked ? (
                                                <>
                                                    <Unlock size={12} /> Udhar Unlocked
                                                </>
                                            ) : (
                                                <>
                                                    <Lock size={12} />{" "}
                                                    {inspectedCustomer.validOrders || 0}/10 Orders
                                                </>
                                            )}
                                        </span>
                                        <span className="ac-meta-chip">
                                            <span>
                                                {inspectedCustomer.gender || "Not specified"}
                                            </span>
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* 4 Metric Cards */}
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
                                    <strong>
                                        ₹
                                        {Number(inspectedCustomer.totalSpent || 0).toLocaleString(
                                            "en-IN",
                                            {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2
                                            }
                                        )}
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
                                    <strong>
                                        {formatDateLabel(
                                            inspectedCustomer.updatedAt ||
                                                inspectedCustomer.createdAt
                                        )}
                                    </strong>
                                </div>
                            </div>

                            {/* Registered Delivery Address */}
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

                            {/* Order History */}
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
                                                    <strong>₹{ord.total}</strong>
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
                                onClick={() => setInspectedCustomer(null)}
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