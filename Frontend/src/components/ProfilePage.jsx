import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/Profile.css";
import { apiService } from "../services/api";
import ReturnExchangeModal, {
    getOrderReturnCapability,
    getOrderReturnWindowStatus
} from "./ReturnExchangeModal";
import {
    User,
    Mail,
    Phone,
    MapPin,
    Navigation,
    Wallet,
    Plus,
    X,
    Check,
    ArrowLeft,
    ChevronLeft,
    LogOut,
    Save,
    Home,
    Tag,
    ClipboardList,
    Bell,
    Trash2,
    Package,
    Truck,
    ArrowRight,
    XCircle,
    AlertTriangle,
    FileText,
    RotateCcw,
    RefreshCw,
    Clock,
    ShieldAlert
} from "lucide-react";
import ProfileUdharSection from "./ProfileUdharSection";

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
    if (
        reqType === "return" ||
        ["Return Requested", "Refund Initiated", "Refund Successful"].includes(order.status)
    ) {
        if (order.status === "Refund Successful") return "Refund Successful";
        const requestedAt = order.returnRequest?.requestedAt
            ? new Date(order.returnRequest.requestedAt)
            : now;
        const mins = (now - requestedAt) / 60000;
        if (mins >= 25) return "Refund Successful";
        if (mins >= 15) return "Refund Initiated";
        if (mins >= 5) return "Pickup Delivery Partner";
        return "Return Requested";
    }

    if (
        reqType === "exchange" ||
        ["Exchange Requested", "Replacement Dispatched", "Exchange Completed"].includes(order.status)
    ) {
        if (order.status === "Exchange Completed") return "Exchange Completed";
        const requestedAt = order.returnRequest?.requestedAt
            ? new Date(order.returnRequest.requestedAt)
            : now;
        const mins = (now - requestedAt) / 60000;
        if (mins >= 25) return "Exchange Completed";
        if (mins >= 15) return "Replacement Dispatched";
        if (mins >= 5) return "Pickup Delivery Partner";
        return "Exchange Requested";
    }

    if (order.status === "Pickup Delivery Partner") {
        const requestedAt = order.returnRequest?.requestedAt
            ? new Date(order.returnRequest.requestedAt)
            : now;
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

    let totalDuration = 35;
    if (order.deliveryType === "Fast") totalDuration = 25;

    if (order.deliveryType === "Schedule" && order.scheduledDate && order.scheduledTime) {
        const scheduledTarget = new Date(`${order.scheduledDate}T${order.scheduledTime}`);
        const minsToTarget = (scheduledTarget - now) / 60000;

        if (minsToTarget > 60) return "Processing";
        if (minsToTarget > 0) return "In Transit";
        return "Delivered";
    }

    if (elapsedMins >= totalDuration) return "Delivered";
    if (elapsedMins >= 5) return "In Transit";
    return "Processing";
}

export default function ProfilePage({
    user,
    onUpdateUser,
    onLogout,
    onBackToStore,
    onAddToCart,
    onViewReceipt
}) {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState("profile");

    const [name, setName] = useState(user?.name || "");
    const [email] = useState(user?.email || "");
    const [phone, setPhone] = useState(user?.phone || "");
    const [gender, setGender] = useState(user?.gender || "Male");

    const [street, setStreet] = useState(user?.addresses?.[0]?.street || "");
    const [landmark, setLandmark] = useState(user?.landmark || "");
    const [city, setCity] = useState(user?.addresses?.[0]?.city || "");
    const [pincode, setPincode] = useState(user?.addresses?.[0]?.pincode || "");

    const [showAddExtra, setShowAddExtra] = useState(false);
    const [extraTag, setExtraTag] = useState("");
    const [extraStreet, setExtraStreet] = useState("");
    const [extraLandmark, setExtraLandmark] = useState("");
    const [extraCity, setExtraCity] = useState("");
    const [extraPincode, setExtraPincode] = useState("");

    const [orders, setOrders] = useState([]);
    const [orderFilter, setOrderFilter] = useState("Processing");
    const [isLoadingOrders, setIsLoadingOrders] = useState(true);
    const [currentTime, setCurrentTime] = useState(new Date());

    const [cancelOrderId, setCancelOrderId] = useState(null);
    const [cancelReason, setCancelReason] = useState("Changed my mind");
    const [returnExchangeOrder, setReturnExchangeOrder] = useState(null);

    useEffect(() => {
        if (activeTab === "orders" || activeTab === "udhar") {
            setCurrentTime(new Date());
            fetchOrders(false);
        }
    }, [activeTab]);

    useEffect(() => {
        if (activeTab !== "orders") return;
        const timer = setInterval(() => setCurrentTime(new Date()), 15000);
        return () => clearInterval(timer);
    }, [activeTab]);

    const fetchOrders = async (forceRefresh = false) => {
        setIsLoadingOrders(true);
        try {
            const res = await apiService.getOrders(user.email, {
                forceRefresh,
                onBackgroundUpdate: (freshRes) => {
                    if (freshRes?.ok && Array.isArray(freshRes.data?.orders)) {
                        setOrders(freshRes.data.orders);
                    }
                }
            });
            if (res.ok) setOrders(res.data.orders || []);
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoadingOrders(false);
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
                fetchOrders(true);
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

    const handleViewInvoiceClick = (order, liveStatus) => {
        const date = new Date(order.createdAt);
        const dateFormatted = `${date.getDate()} ${date.toLocaleString("default", {
            month: "short"
        })} ${date.getFullYear()} · ${date.getHours()}:${String(date.getMinutes()).padStart(
            2,
            "0"
        )}`;

        onViewReceipt({
            id: order.orderId,
            totalAmount: order.total,
            dateFormatted,
            status: liveStatus,
            customerName: name || user.name || "Customer",
            paymentMethod: order.paymentMethod || "Card / UPI (Fast Dispatch)",
            paymentLast4: order.paymentMethod === "Cash on Delivery" ? "" : "8237"
        });
    };

    const handleDetectCurrentLocation = () => {
        if (!navigator.geolocation) {
            alert("Geolocation not supported.");
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const { latitude, longitude } = position.coords;
                setCity("Chandigarh, Punjab");
                setPincode("160017");
                setLandmark(`GPS Detected (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`);
                alert("Location coordinates detected! Pincode updated.");
            },
            (error) => alert("Unable to fetch location: " + error.message)
        );
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        const updatedAddresses = [...(user?.addresses || [])];
        if (updatedAddresses.length > 0) {
            updatedAddresses[0] = {
                ...updatedAddresses[0],
                fullName: name,
                phone,
                street,
                landmark,
                city,
                pincode
            };
        } else if (street && city && pincode) {
            updatedAddresses.push({
                id: "addr-primary",
                tag: "Home",
                fullName: name,
                phone,
                street,
                landmark,
                city,
                pincode,
                isDefault: true
            });
        }
        const updatedUser = {
            ...user,
            name,
            email,
            phone,
            gender,
            landmark,
            addresses: updatedAddresses
        };

        try {
            const response = await apiService.updateProfile(updatedUser);
            if (response.ok) {
                onUpdateUser(response.data.user);
                alert("Profile details saved securely!");
            } else {
                alert(response.data.message || "Failed to update profile.");
            }
        } catch (error) {
            alert("Server error while saving profile.");
        }
    };

    const handleAddExtraAddress = async (e) => {
        e.preventDefault();
        if (!extraStreet.trim()) {
            alert("Please enter street details.");
            return;
        }
        const newAddr = {
            id: "addr-" + Date.now(),
            tag: extraTag || "Other",
            fullName: name,
            phone,
            street: extraStreet,
            landmark: extraLandmark,
            city: extraCity,
            pincode: extraPincode,
            isDefault: false
        };
        const updatedUser = { ...user, addresses: [...(user?.addresses || []), newAddr] };

        try {
            const response = await apiService.updateProfile(updatedUser);
            if (response.ok) {
                onUpdateUser(response.data.user);
                setShowAddExtra(false);
                setExtraStreet("");
                setExtraLandmark("");
                setExtraTag("");
                setExtraCity("");
                setExtraPincode("");
                alert("New address added!");
            }
        } catch (error) {
            alert("Failed to add address.");
        }
    };

    const handleDeleteAccount = async () => {
        const confirmed = window.confirm(
            "Are you absolutely sure you want to delete your account? This permanently erases all data, addresses, and order history."
        );
        if (confirmed) {
            try {
                const response = await apiService.deleteAccount(user.email);
                if (response.ok) {
                    alert("Account and data permanently deleted.");
                    onLogout();
                } else {
                    alert(response.data.message || "Failed to delete account.");
                }
            } catch (error) {
                alert("Server error during account deletion.");
            }
        }
    };

    const ordersWithLiveStatus = orders.map((order) => ({
        ...order,
        liveStatus: getLiveOrderStatus(order, currentTime)
    }));

    const filteredOrders = ordersWithLiveStatus.filter((o) => {
        if (orderFilter === "Completed") {
            return (
                o.liveStatus === "Completed" ||
                o.liveStatus === "Delivered" ||
                RETURN_EXCHANGE_STATUSES.includes(o.liveStatus)
            );
        }
        if (orderFilter === "Processing") {
            return (
                o.liveStatus === "Processing" ||
                o.liveStatus === "In Transit" ||
                o.liveStatus === "Confirmed"
            );
        }
        return o.liveStatus === orderFilter;
    });

    const cancelReasonOptions = [
        "Changed my mind",
        "Found a better price",
        "Ordered by mistake",
        "Delivery time too long"
    ];

    const userInitials = name
        ? name
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()
        : "U";

    return (
        <div className="profile-page-canvas">
            {/* ============================================================
                DESKTOP VIEW
               ============================================================ */}
            <div className="desktop-profile-view">
                <button
                    type="button"
                    className="btn-back-catalog"
                    onClick={onBackToStore}
                    style={{ marginBottom: 20 }}
                >
                    <ArrowLeft size={16} /> Back to Store
                </button>

                <div className="profile-dashboard-layout">
                    <aside className="profile-sidebar">
                        <div className="sidebar-user-summary">
                            <div className="sidebar-avatar">
                                {name ? name.charAt(0).toUpperCase() : "U"}
                            </div>
                            <div className="sidebar-meta">
                                <h4>{name || "User"}</h4>
                                <span>{email}</span>
                            </div>
                        </div>

                        <nav className="sidebar-menu">
                            <button
                                className={`sidebar-menu-btn ${
                                    activeTab === "profile" ? "active" : ""
                                }`}
                                onClick={() => setActiveTab("profile")}
                            >
                                <User size={18} /> Personal Info & Addresses
                            </button>
                            <button
                                className={`sidebar-menu-btn ${
                                    activeTab === "orders" ? "active" : ""
                                }`}
                                onClick={() => setActiveTab("orders")}
                            >
                                <ClipboardList size={18} /> Order History & Tracking
                            </button>
                            <button
                                className={`sidebar-menu-btn ${
                                    activeTab === "udhar" ? "active" : ""
                                }`}
                                onClick={() => setActiveTab("udhar")}
                            >
                                <Wallet size={18} /> Udhar (Pay Later)
                            </button>
                            <button
                                className={`sidebar-menu-btn ${
                                    activeTab === "notifications" ? "active" : ""
                                }`}
                                onClick={() => setActiveTab("notifications")}
                            >
                                <Bell size={18} /> Notifications Hub
                            </button>
                            <div className="sidebar-divider"></div>
                            <button className="sidebar-menu-btn text-danger" onClick={onLogout}>
                                <LogOut size={18} /> Log Out securely
                            </button>
                            <button
                                className="sidebar-menu-btn delete-account-btn"
                                onClick={handleDeleteAccount}
                            >
                                <Trash2 size={18} /> Delete My Account
                            </button>
                        </nav>
                    </aside>

                    <main className="profile-content-area">
                        {activeTab === "profile" && (
                            <div className="profile-sections-stack">
                                <form onSubmit={handleSaveProfile} className="profile-panel-card">
                                    <div className="panel-card-heading">
                                        <h3>
                                            <User size={18} /> Edit Personal Details
                                        </h3>
                                    </div>
                                    <div className="auth-form-cluster">
                                        <div className="input-field-group">
                                            <label>Full Name</label>
                                            <div className="input-wrapper">
                                                <User size={16} className="field-icon" />
                                                <input
                                                    type="text"
                                                    value={name}
                                                    onChange={(e) => setName(e.target.value)}
                                                    required
                                                />
                                            </div>
                                        </div>
                                        <div className="form-two-col">
                                            <div className="input-field-group">
                                                <label>Email Address</label>
                                                <div className="input-wrapper">
                                                    <Mail size={16} className="field-icon" />
                                                    <input
                                                        type="email"
                                                        value={email}
                                                        disabled
                                                        style={{
                                                            backgroundColor: "#f1f5f9",
                                                            cursor: "not-allowed"
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                            <div className="input-field-group">
                                                <label>Mobile Number</label>
                                                <div className="input-wrapper">
                                                    <Phone size={16} className="field-icon" />
                                                    <input
                                                        type="tel"
                                                        value={phone}
                                                        onChange={(e) => setPhone(e.target.value)}
                                                        required
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="input-field-group">
                                            <label>Gender</label>
                                            <div className="gender-selector-row">
                                                {["Male", "Female", "Other"].map((g) => (
                                                    <label
                                                        key={g}
                                                        className={`gender-pill-label ${
                                                            gender === g ? "selected" : ""
                                                        }`}
                                                    >
                                                        <input
                                                            type="radio"
                                                            name="gender"
                                                            value={g}
                                                            checked={gender === g}
                                                            onChange={(e) =>
                                                                setGender(e.target.value)
                                                            }
                                                        />
                                                        {g}
                                                    </label>
                                                ))}
                                            </div>
                                        </div>

                                        <div
                                            className="panel-card-heading"
                                            style={{ marginTop: 20 }}
                                        >
                                            <h3>
                                                <MapPin size={18} /> Primary Delivery Address
                                            </h3>
                                            <button
                                                type="button"
                                                className="btn-location-gps"
                                                onClick={handleDetectCurrentLocation}
                                            >
                                                <Navigation size={13} /> Fetch GPS Location
                                            </button>
                                        </div>
                                        <div className="input-field-group">
                                            <label>House Name / Flat No. / Landmark</label>
                                            <div className="input-wrapper">
                                                <Home size={16} className="field-icon" />
                                                <input
                                                    type="text"
                                                    value={landmark}
                                                    onChange={(e) => setLandmark(e.target.value)}
                                                    placeholder="Near Market Water Tank"
                                                />
                                            </div>
                                        </div>
                                        <div className="input-field-group">
                                            <label>Complete Street Address / Locality</label>
                                            <div className="input-wrapper">
                                                <MapPin size={16} className="field-icon" />
                                                <input
                                                    type="text"
                                                    value={street}
                                                    onChange={(e) => setStreet(e.target.value)}
                                                    required
                                                />
                                            </div>
                                        </div>
                                        <div className="form-two-col">
                                            <div className="input-field-group">
                                                <label>City & State</label>
                                                <input
                                                    type="text"
                                                    className="styled-address-input"
                                                    value={city}
                                                    onChange={(e) => setCity(e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div className="input-field-group">
                                                <label>Pincode</label>
                                                <input
                                                    type="text"
                                                    className="styled-address-input"
                                                    value={pincode}
                                                    onChange={(e) => setPincode(e.target.value)}
                                                    required
                                                />
                                            </div>
                                        </div>
                                        <button
                                            type="submit"
                                            className="btn-auth-submit"
                                            style={{ marginTop: 12 }}
                                        >
                                            <Save size={16} /> Save Changes
                                        </button>
                                    </div>
                                </form>

                                <div className="profile-panel-card">
                                    <div className="panel-card-heading">
                                        <h3>
                                            <MapPin size={18} /> Saved Delivery Addresses
                                        </h3>
                                        <button
                                            type="button"
                                            className="btn-location-gps"
                                            onClick={() => setShowAddExtra(!showAddExtra)}
                                        >
                                            {showAddExtra ? <X size={13} /> : <Plus size={13} />}{" "}
                                            {showAddExtra ? "Cancel" : "Add New"}
                                        </button>
                                    </div>

                                    {showAddExtra && (
                                        <form
                                            onSubmit={handleAddExtraAddress}
                                            className="add-address-card-drawer"
                                        >
                                            <div className="add-address-title">
                                                <Tag size={14} /> Add New Location
                                            </div>
                                            <div className="form-two-col">
                                                <input
                                                    type="text"
                                                    className="styled-address-input"
                                                    placeholder="Tag (e.g. Farm, Shop)"
                                                    value={extraTag}
                                                    onChange={(e) => setExtraTag(e.target.value)}
                                                    required
                                                />
                                                <input
                                                    type="text"
                                                    className="styled-address-input"
                                                    placeholder="Landmark"
                                                    value={extraLandmark}
                                                    onChange={(e) =>
                                                        setExtraLandmark(e.target.value)
                                                    }
                                                />
                                            </div>
                                            <input
                                                type="text"
                                                className="styled-address-input"
                                                placeholder="Street Address"
                                                value={extraStreet}
                                                onChange={(e) => setExtraStreet(e.target.value)}
                                                required
                                            />
                                            <div className="form-two-col">
                                                <input
                                                    type="text"
                                                    className="styled-address-input"
                                                    placeholder="City, State"
                                                    value={extraCity}
                                                    onChange={(e) => setExtraCity(e.target.value)}
                                                    required
                                                />
                                                <input
                                                    type="text"
                                                    className="styled-address-input"
                                                    placeholder="Pincode"
                                                    value={extraPincode}
                                                    onChange={(e) =>
                                                        setExtraPincode(e.target.value)
                                                    }
                                                    required
                                                />
                                            </div>
                                            <div className="address-form-actions">
                                                <button
                                                    type="submit"
                                                    className="btn-save-address-submit"
                                                >
                                                    <Check size={14} /> Save Address
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    <div className="saved-addresses-stack">
                                        {(user?.addresses || []).map((addr, idx) => (
                                            <div
                                                key={addr.id || idx}
                                                className={`profile-address-tile ${
                                                    idx === 0 ? "default-addr" : ""
                                                }`}
                                            >
                                                <div className="address-content-wrap">
                                                    <span className="address-tag-pill">
                                                        {addr.tag || "Address"}
                                                    </span>
                                                    <h5>{addr.fullName || name}</h5>
                                                    <p>{addr.street}</p>
                                                    {addr.landmark && (
                                                        <span className="address-landmark-tag">
                                                            Landmark: {addr.landmark}
                                                        </span>
                                                    )}
                                                    <p>
                                                        {addr.city} - {addr.pincode}
                                                    </p>
                                                    <small>Phone: {addr.phone || phone}</small>
                                                </div>
                                                {idx === 0 && (
                                                    <span className="default-badge">Primary</span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === "orders" && (
                            <div
                                className="profile-panel-card"
                                style={{ padding: 0, overflow: "hidden" }}
                            >
                                <div
                                    style={{
                                        display: "flex",
                                        borderBottom: "1px solid #e2e8f0",
                                        background: "#f8fafc"
                                    }}
                                >
                                    {["Processing", "Completed", "Cancelled"].map((status) => (
                                        <button
                                            key={status}
                                            onClick={() => setOrderFilter(status)}
                                            style={{
                                                flex: 1,
                                                padding: "16px",
                                                border: "none",
                                                background: "transparent",
                                                borderBottom:
                                                    orderFilter === status
                                                        ? "3px solid #0f172a"
                                                        : "3px solid transparent",
                                                fontWeight: orderFilter === status ? 800 : 600,
                                                color:
                                                    orderFilter === status ? "#0f172a" : "#64748b",
                                                cursor: "pointer"
                                            }}
                                        >
                                            {status}
                                        </button>
                                    ))}
                                </div>

                                <div style={{ padding: 24 }}>
                                    {isLoadingOrders ? (
                                        <div style={{ textAlign: "center", padding: "40px 0" }}>
                                            <div
                                                style={{
                                                    width: 30,
                                                    height: 30,
                                                    border: "3px solid #e2e8f0",
                                                    borderTop: "3px solid #16a34a",
                                                    borderRadius: "50%",
                                                    animation: "spin 1s linear infinite",
                                                    margin: "0 auto"
                                                }}
                                            ></div>
                                        </div>
                                    ) : filteredOrders.length === 0 ? (
                                        <div
                                            style={{
                                                textAlign: "center",
                                                padding: "40px 0",
                                                color: "#64748b"
                                            }}
                                        >
                                            <Package
                                                size={40}
                                                style={{ opacity: 0.3, margin: "0 auto 12px" }}
                                            />
                                            <h4>No {orderFilter} Orders</h4>
                                            <p style={{ fontSize: 13 }}>
                                                You don't have any {orderFilter.toLowerCase()}{" "}
                                                orders currently.
                                            </p>
                                        </div>
                                    ) : (
                                        <div
                                            style={{
                                                display: "flex",
                                                flexDirection: "column",
                                                gap: 16
                                            }}
                                        >
                                            {filteredOrders.map((order) => {
                                                const statusText = order.liveStatus;
                                                const isDelivered =
                                                    statusText === "Delivered" ||
                                                    statusText === "Completed";
                                                const isInReturnFlow =
                                                    RETURN_EXCHANGE_STATUSES.includes(statusText);
                                                const capability = getOrderReturnCapability(order);
                                                const windowStatus = getOrderReturnWindowStatus(
                                                    order,
                                                    currentTime
                                                );

                                                return (
                                                    <div key={order._id} className="order-history-card">
                                                        <div className="order-card-header">
                                                            <div className="order-meta">
                                                                <strong>Order #{order.orderId}</strong>
                                                                <span className="order-date">
                                                                    {new Date(
                                                                        order.createdAt
                                                                    ).toLocaleDateString()}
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
                                                                    <div
                                                                        key={i}
                                                                        className="order-item-row"
                                                                    >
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
                                                                                Qty: {item.quantity} × ₹
                                                                                {item.price}
                                                                            </span>
                                                                        </div>
                                                                        <strong className="order-item-total">
                                                                            ₹
                                                                            {item.price *
                                                                                item.quantity}
                                                                        </strong>
                                                                    </div>
                                                                ))}
                                                            </div>

                                                            <div className="order-summary-totals">
                                                                <p className="delivery-est">
                                                                    {isInReturnFlow
                                                                        ? `${statusText} · ${order.returnRequest?.reason || ""}`
                                                                        : isDelivered
                                                                        ? windowStatus.isExpired
                                                                            ? `Delivered · ${windowStatus.windowDays}-day return window closed`
                                                                            : `Delivered · ${capability.buttonLabel} open (${windowStatus.daysLeft}d left)`
                                                                        : `Est. Delivery: ${
                                                                              order.deliveryEstimate ||
                                                                              "Processing"
                                                                          }`}
                                                                </p>
                                                                <strong>
                                                                    Total Paid: ₹{order.total}
                                                                </strong>
                                                            </div>
                                                        </div>

                                                        <div className="order-card-footer">
                                                            <button
                                                                className="btn-view-receipt"
                                                                onClick={() =>
                                                                    handleViewInvoiceClick(
                                                                        order,
                                                                        statusText
                                                                    )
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
                                                                            setCancelOrderId(
                                                                                order.orderId
                                                                            )
                                                                        }
                                                                    >
                                                                        <XCircle size={16} /> Cancel
                                                                        Order
                                                                    </button>

                                                                    <button
                                                                        className="btn-track-package"
                                                                        onClick={() =>
                                                                            navigate(
                                                                                `/track/${order.orderId}`
                                                                            )
                                                                        }
                                                                    >
                                                                        <Truck size={16} /> Track
                                                                        Package
                                                                    </button>
                                                                </div>
                                                            ) : isInReturnFlow ? (
                                                                <button
                                                                    className="btn-track-package"
                                                                    style={{ marginLeft: "auto" }}
                                                                    onClick={() =>
                                                                        navigate(
                                                                            `/track/${order.orderId}`
                                                                        )
                                                                    }
                                                                >
                                                                    <Truck size={16} /> Track{" "}
                                                                    {order.returnRequest?.type ===
                                                                    "exchange"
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
                                                                                setReturnExchangeOrder(
                                                                                    order
                                                                                )
                                                                            }
                                                                        >
                                                                            <RefreshCw size={15} />{" "}
                                                                            {capability.buttonLabel}{" "}
                                                                            ({windowStatus.daysLeft}
                                                                            d left)
                                                                        </button>
                                                                    ) : (
                                                                        <span
                                                                            style={{
                                                                                display:
                                                                                    "inline-flex",
                                                                                alignItems:
                                                                                    "center",
                                                                                padding: "8px 12px",
                                                                                borderRadius: 8,
                                                                                background:
                                                                                    "#f1f5f9",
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
                                                                        onClick={() =>
                                                                            handleReorder(
                                                                                order.items
                                                                            )
                                                                        }
                                                                    >
                                                                        Reorder Items{" "}
                                                                        <ArrowRight size={14} />
                                                                    </button>
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {activeTab === "udhar" && (
                            <ProfileUdharSection
                                user={user}
                                orders={orders}
                                isLoadingOrders={isLoadingOrders}
                                onRefreshOrders={fetchOrders}
                            />
                        )}

                        {activeTab === "notifications" && (
                            <div className="profile-panel-card">
                                <div className="panel-card-heading">
                                    <h3>
                                        <Bell size={18} /> Notifications Center
                                    </h3>
                                </div>
                                <div
                                    style={{
                                        textAlign: "center",
                                        padding: "40px 20px",
                                        color: "#64748b"
                                    }}
                                >
                                    <Bell
                                        size={40}
                                        style={{ opacity: 0.3, margin: "0 auto 12px" }}
                                    />
                                    <h4>No New Notifications</h4>
                                    <p>
                                        We'll alert you here when your orders are dispatched or
                                        delivered.
                                    </p>
                                </div>
                            </div>
                        )}
                    </main>
                </div>
            </div>

            {/* ============================================================
                MOBILE VIEW (ONLY <= 768px)
               ============================================================ */}
            <div className="mobile-profile-view">
                <div className="mp-topbar">
                    <button type="button" className="mp-back-btn" onClick={onBackToStore}>
                        <ChevronLeft size={22} strokeWidth={2.4} />
                        <span>My Profile</span>
                    </button>

                    <button type="button" className="mp-logout-pill" onClick={onLogout}>
                        <LogOut size={14} />
                        <span>Logout</span>
                    </button>
                </div>

                <div className="mp-user-hero-card">
                    <div className="mp-avatar-circle">{userInitials}</div>
                    <div className="mp-user-info">
                        <h3>{name || "Kisan Member"}</h3>
                        <p>{email}</p>
                        {phone && <span className="mp-phone-badge">{phone}</span>}
                    </div>
                </div>

                <div className="mp-segmented-tabs" role="tablist">
                    <button
                        type="button"
                        className={`mp-seg-tab ${activeTab === "profile" ? "active" : ""}`}
                        onClick={() => setActiveTab("profile")}
                    >
                        <User size={14} />
                        <span>Account</span>
                    </button>
                    <button
                        type="button"
                        className={`mp-seg-tab ${activeTab === "orders" ? "active" : ""}`}
                        onClick={() => setActiveTab("orders")}
                    >
                        <ClipboardList size={14} />
                        <span>Orders</span>
                    </button>
                    <button
                        type="button"
                        className={`mp-seg-tab ${activeTab === "udhar" ? "active" : ""}`}
                        onClick={() => setActiveTab("udhar")}
                    >
                        <Wallet size={14} />
                        <span>Udhar</span>
                    </button>
                    <button
                        type="button"
                        className={`mp-seg-tab ${activeTab === "notifications" ? "active" : ""}`}
                        onClick={() => setActiveTab("notifications")}
                    >
                        <Bell size={14} />
                        <span>Alerts</span>
                    </button>
                </div>

                {activeTab === "profile" && (
                    <div className="mp-tab-stack">
                        <form onSubmit={handleSaveProfile} className="mp-card">
                            <div className="mp-card-header">
                                <h4>Personal Details</h4>
                            </div>

                            <div className="mp-form-stack">
                                <div className="mp-field">
                                    <label>Full Name</label>
                                    <div className="mp-input-box">
                                        <User size={15} />
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="mp-field">
                                    <label>Email Address</label>
                                    <div className="mp-input-box disabled">
                                        <Mail size={15} />
                                        <input type="email" value={email} disabled />
                                    </div>
                                </div>

                                <div className="mp-field">
                                    <label>Mobile Number</label>
                                    <div className="mp-input-box">
                                        <Phone size={15} />
                                        <input
                                            type="tel"
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="mp-field">
                                    <label>Gender</label>
                                    <div className="mp-gender-segmented">
                                        {["Male", "Female", "Other"].map((g) => (
                                            <button
                                                key={g}
                                                type="button"
                                                className={`mp-gender-btn ${
                                                    gender === g ? "selected" : ""
                                                }`}
                                                onClick={() => setGender(g)}
                                            >
                                                {g}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="mp-sub-divider"></div>

                                <div className="mp-card-header" style={{ marginBottom: 4 }}>
                                    <h4>Primary Delivery Address</h4>
                                    <button
                                        type="button"
                                        className="mp-gps-pill"
                                        onClick={handleDetectCurrentLocation}
                                    >
                                        <Navigation size={12} />
                                        <span>Use GPS</span>
                                    </button>
                                </div>

                                <div className="mp-field">
                                    <label>House / Flat / Landmark</label>
                                    <div className="mp-input-box">
                                        <Home size={15} />
                                        <input
                                            type="text"
                                            value={landmark}
                                            onChange={(e) => setLandmark(e.target.value)}
                                            placeholder="Near Market Water Tank"
                                        />
                                    </div>
                                </div>

                                <div className="mp-field">
                                    <label>Street Address / Locality</label>
                                    <div className="mp-input-box">
                                        <MapPin size={15} />
                                        <input
                                            type="text"
                                            value={street}
                                            onChange={(e) => setStreet(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="mp-field-duo">
                                    <div className="mp-field">
                                        <label>City & State</label>
                                        <input
                                            type="text"
                                            className="mp-plain-input"
                                            value={city}
                                            onChange={(e) => setCity(e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="mp-field">
                                        <label>Pincode</label>
                                        <input
                                            type="text"
                                            className="mp-plain-input"
                                            value={pincode}
                                            onChange={(e) => setPincode(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>

                                <button type="submit" className="mp-primary-save-btn">
                                    <Save size={16} />
                                    <span>Save Profile Changes</span>
                                </button>
                            </div>
                        </form>

                        <div className="mp-card">
                            <div className="mp-card-header">
                                <h4>Saved Addresses ({(user?.addresses || []).length})</h4>
                                <button
                                    type="button"
                                    className="mp-gps-pill"
                                    onClick={() => setShowAddExtra(!showAddExtra)}
                                >
                                    {showAddExtra ? <X size={13} /> : <Plus size={13} />}
                                    <span>{showAddExtra ? "Close" : "Add New"}</span>
                                </button>
                            </div>

                            {showAddExtra && (
                                <form onSubmit={handleAddExtraAddress} className="mp-new-addr-box">
                                    <div className="mp-field-duo">
                                        <input
                                            type="text"
                                            className="mp-plain-input"
                                            placeholder="Label (Home / Farm)"
                                            value={extraTag}
                                            onChange={(e) => setExtraTag(e.target.value)}
                                            required
                                        />
                                        <input
                                            type="text"
                                            className="mp-plain-input"
                                            placeholder="Landmark"
                                            value={extraLandmark}
                                            onChange={(e) => setExtraLandmark(e.target.value)}
                                        />
                                    </div>
                                    <input
                                        type="text"
                                        className="mp-plain-input"
                                        placeholder="Street / Locality"
                                        value={extraStreet}
                                        onChange={(e) => setExtraStreet(e.target.value)}
                                        required
                                    />
                                    <div className="mp-field-duo">
                                        <input
                                            type="text"
                                            className="mp-plain-input"
                                            placeholder="City, State"
                                            value={extraCity}
                                            onChange={(e) => setExtraCity(e.target.value)}
                                            required
                                        />
                                        <input
                                            type="text"
                                            className="mp-plain-input"
                                            placeholder="Pincode"
                                            value={extraPincode}
                                            onChange={(e) => setExtraPincode(e.target.value)}
                                            required
                                        />
                                    </div>
                                    <button type="submit" className="mp-secondary-save-btn">
                                        <Check size={15} /> Save Address
                                    </button>
                                </form>
                            )}

                            <div className="mp-addr-list">
                                {(user?.addresses || []).length === 0 ? (
                                    <p className="mp-empty-hint">
                                        No saved addresses yet. Add one above for faster checkout.
                                    </p>
                                ) : (
                                    (user?.addresses || []).map((addr, idx) => (
                                        <div
                                            key={addr.id || idx}
                                            className={`mp-addr-tile ${
                                                idx === 0 ? "primary" : ""
                                            }`}
                                        >
                                            <div className="mp-addr-tile-top">
                                                <span className="mp-addr-tag">
                                                    {addr.tag || "Address"}
                                                </span>
                                                {idx === 0 && (
                                                    <span className="mp-primary-badge">
                                                        Primary
                                                    </span>
                                                )}
                                            </div>
                                            <strong>{addr.fullName || name}</strong>
                                            <p>{addr.street}</p>
                                            {addr.landmark && (
                                                <small className="mp-landmark-note">
                                                    Landmark: {addr.landmark}
                                                </small>
                                            )}
                                            <p>
                                                {addr.city} - {addr.pincode}
                                            </p>
                                            <small>Phone: {addr.phone || phone}</small>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        <div className="mp-card mp-danger-card">
                            <div className="mp-card-header" style={{ marginBottom: 10 }}>
                                <h4>
                                    <ShieldAlert size={16} /> Account Actions
                                </h4>
                            </div>
                            <div className="mp-account-actions">
                                <button
                                    type="button"
                                    className="mp-action-btn logout"
                                    onClick={onLogout}
                                >
                                    <LogOut size={16} />
                                    <span>Log Out Securely</span>
                                </button>
                                <button
                                    type="button"
                                    className="mp-action-btn delete"
                                    onClick={handleDeleteAccount}
                                >
                                    <Trash2 size={16} />
                                    <span>Delete My Account</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === "orders" && (
                    <div className="mp-tab-stack">
                        <div className="mp-order-status-tabs">
                            {["Processing", "Completed", "Cancelled"].map((status) => (
                                <button
                                    key={status}
                                    type="button"
                                    className={`mp-status-tab ${
                                        orderFilter === status ? "active" : ""
                                    }`}
                                    onClick={() => setOrderFilter(status)}
                                >
                                    {status}
                                </button>
                            ))}
                        </div>

                        {isLoadingOrders ? (
                            <div className="mp-tab-stack">
                                {[1, 2].map((n) => (
                                    <div
                                        key={n}
                                        className="skeleton-box"
                                        style={{
                                            width: "100%",
                                            height: "180px",
                                            borderRadius: "18px"
                                        }}
                                    ></div>
                                ))}
                            </div>
                        ) : filteredOrders.length === 0 ? (
                            <div className="mp-card mp-empty-state">
                                <div className="mp-empty-circle">
                                    <Package size={28} color="#065f46" />
                                </div>
                                <h4>No {orderFilter} Orders</h4>
                                <p>
                                    You don't have any {orderFilter.toLowerCase()} orders right now.
                                </p>
                            </div>
                        ) : (
                            filteredOrders.map((order) => {
                                const statusText = order.liveStatus;
                                const isActiveOrder =
                                    statusText === "Processing" ||
                                    statusText === "In Transit" ||
                                    statusText === "Confirmed";
                                const isCompletedOrder =
                                    statusText === "Completed" || statusText === "Delivered";
                                const isInReturnFlow =
                                    RETURN_EXCHANGE_STATUSES.includes(statusText);
                                const statusSlug = statusText
                                    .toLowerCase()
                                    .replace(/\s+/g, "-");
                                const capability = getOrderReturnCapability(order);
                                const windowStatus = getOrderReturnWindowStatus(
                                    order,
                                    currentTime
                                );

                                return (
                                    <div key={order._id} className="mp-card mp-order-card">
                                        <div className="mp-order-head">
                                            <div>
                                                <strong>#{order.orderId}</strong>
                                                <span>
                                                    {new Date(order.createdAt).toLocaleDateString(
                                                        "en-IN",
                                                        {
                                                            day: "2-digit",
                                                            month: "short",
                                                            year: "numeric"
                                                        }
                                                    )}
                                                </span>
                                            </div>
                                            <span className={`mp-status-pill ${statusSlug}`}>
                                                {statusText}
                                            </span>
                                        </div>

                                        <div className="mp-order-items">
                                            {order.items.map((item, i) => (
                                                <div key={i} className="mp-order-item-row">
                                                    <img
                                                        src={
                                                            item.image ||
                                                            "[https://images.unsplash.com/photo-1542838132-92c53300491e?w=100](https://images.unsplash.com/photo-1542838132-92c53300491e?w=100)"
                                                        }
                                                        alt={item.name}
                                                    />
                                                    <div className="mp-order-item-meta">
                                                        <h5>{item.name}</h5>
                                                        <span>
                                                            Qty: {item.quantity} × ₹{item.price}
                                                        </span>
                                                    </div>
                                                    <strong>₹{item.price * item.quantity}</strong>
                                                </div>
                                            ))}
                                        </div>

                                        <div className="mp-order-summary-bar">
                                            <div className="mp-est-time">
                                                <Clock size={12} />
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
                                            <div className="mp-paid-amount">
                                                <small>Total</small>
                                                <strong>₹{order.total}</strong>
                                            </div>
                                        </div>

                                        <div className="mp-order-actions">
                                            <button
                                                type="button"
                                                className="mp-ord-btn invoice"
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
                                                        className="mp-ord-btn cancel"
                                                        onClick={() =>
                                                            setCancelOrderId(order.orderId)
                                                        }
                                                    >
                                                        <XCircle size={14} />
                                                        <span>Cancel</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="mp-ord-btn track"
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
                                                    className="mp-ord-btn track"
                                                    onClick={() =>
                                                        navigate(`/track/${order.orderId}`)
                                                    }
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
                                                            className="mp-ord-btn return"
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
                                                        className="mp-ord-btn reorder"
                                                        onClick={() => handleReorder(order.items)}
                                                    >
                                                        <RotateCcw size={13} />
                                                        <span>Reorder</span>
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}

                {activeTab === "udhar" && (
                    <ProfileUdharSection
                        user={user}
                        orders={orders}
                        isLoadingOrders={isLoadingOrders}
                        onRefreshOrders={fetchOrders}
                    />
                )}

                {activeTab === "notifications" && (
                    <div className="mp-card mp-empty-state">
                        <div className="mp-empty-circle">
                            <Bell size={28} color="#065f46" />
                        </div>
                        <h4>No New Notifications</h4>
                        <p>We'll alert you here when your orders are dispatched or delivered.</p>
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
                        fetchOrders(true);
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