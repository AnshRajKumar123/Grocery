import React, { useState, useEffect, useRef } from "react";
import "../styles/CheckoutPage.css";
import { apiService } from "../services/api";
import {
    ArrowLeft,
    ChevronLeft,
    MapPin,
    Plus,
    ShoppingBag,
    CheckCircle2,
    Clock,
    Zap,
    AlertCircle,
    Loader2,
    ShieldCheck,
    CreditCard,
    Banknote,
    FileText,
    Lock,
    Tag,
    ChevronDown,
    Truck,
    AlertTriangle
} from "lucide-react";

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

export default function CheckoutPage({
    cartItems,
    user,
    onBackToCart,
    onUpdateQuantity,
    onOrderPlaced,
    onPromptLogin
}) {
    const [addresses, setAddresses] = useState(user?.addresses || []);
    const [selectedAddressId, setSelectedAddressId] = useState(user?.addresses?.[0]?.id || "");
    const [paymentMethod, setPaymentMethod] = useState("Razorpay");
    const [couponCode, setCouponCode] = useState("");
    const [appliedDiscount, setAppliedDiscount] = useState(0);
    const [appliedCouponName, setAppliedCouponName] = useState("");
    const [adminCouponsMap, setAdminCouponsMap] = useState({});

    const [deliveryType, setDeliveryType] = useState("Standard");
    const [scheduledDate, setScheduledDate] = useState("");
    const [scheduledTime, setScheduledTime] = useState("");

    const [isAddingNewAddr, setIsAddingNewAddr] = useState(!(user?.addresses?.length > 0));
    const [inlineTag, setInlineTag] = useState("Home");
    const [inlineStreet, setInlineStreet] = useState("");
    const [inlineCity, setInlineCity] = useState("");
    const [inlinePincode, setInlinePincode] = useState("");
    const [inlinePhone, setInlinePhone] = useState(user?.phone || "");

    // Mobile UI panels
    const [showMobileAddressPanel, setShowMobileAddressPanel] = useState(!(user?.addresses?.length > 0));
    const [showMobileCouponPanel, setShowMobileCouponPanel] = useState(false);
    const [showMobileDeliveryPanel, setShowMobileDeliveryPanel] = useState(false);

    // Order count for Udhar (> 10 orders) & milestone coupons
    const [completedOrdersCount, setCompletedOrdersCount] = useState(
        Array.isArray(user?.orders) ? user.orders.length : 0
    );

    const [formError, setFormError] = useState("");
    const [isSavingAddress, setIsSavingAddress] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);

    const paymentLockRef = useRef(false);

    useEffect(() => {
        const userAddrs = user?.addresses || [];
        setAddresses(userAddrs);
        if (userAddrs.length > 0 && !selectedAddressId) {
            setSelectedAddressId(userAddrs[0].id);
            setIsAddingNewAddr(false);
            setShowMobileAddressPanel(false);
        }
    }, [user]);

    useEffect(() => {
        const fetchOrderHistoryCount = async () => {
            if (!user?.email) return;
            try {
                const res = await apiService.getOrders(user.email);
                if (res.ok) {
                    const ordersList = Array.isArray(res.data)
                        ? res.data
                        : res.data?.orders || [];
                    const validCount = ordersList.filter((o) => o.status !== "Cancelled").length;
                    setCompletedOrdersCount(validCount);
                }
            } catch (err) {
                console.error("Could not fetch order count");
            }
        };
        fetchOrderHistoryCount();
    }, [user?.email]);

    // Fetch admin-created coupons assigned to this user's Notification Center
    useEffect(() => {
        const fetchAdminCoupons = async () => {
            if (!user?.email) return;
            try {
                const res = await apiService.getNotifications(user.email);
                if (res.ok && Array.isArray(res.data?.notifications)) {
                    const nextMap = {};
                    for (const notif of res.data.notifications) {
                        if (notif.type === "admin_coupon" && notif.coupon?.code) {
                            const cleanCode = String(notif.coupon.code).trim().toUpperCase();
                            nextMap[cleanCode] = {
                                code: cleanCode,
                                discountPercent: Number(notif.coupon.discountPercent) || 10,
                                minOrderAmount: Number(notif.coupon.minOrderAmount) || 0
                            };
                        }
                    }
                    setAdminCouponsMap(nextMap);
                }
            } catch (err) {
                console.error("Could not load admin coupons");
            }
        };
        fetchAdminCoupons();
    }, [user?.email]);

    const isUdharEligible = completedOrdersCount > 10;

    useEffect(() => {
        if (!isUdharEligible && paymentMethod === "Udhar") {
            setPaymentMethod("Razorpay");
        }
    }, [isUdharEligible, paymentMethod]);

    const totalItemsQty = cartItems.reduce((acc, item) => acc + item.quantity, 0);
    const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
    const deliveryFee = deliveryType === "Fast" ? 25 : 0;
    const grandTotal = Math.max(0, subtotal - appliedDiscount + deliveryFee);

    const estimatedGst = +(grandTotal - grandTotal / 1.05).toFixed(2);
    const halfGst = +(estimatedGst / 2).toFixed(2);

    const selectedAddress = addresses.find((a) => a.id === selectedAddressId);

    const releasePaymentLock = () => {
        paymentLockRef.current = false;
        setIsProcessing(false);
    };

    const applyPromoCodeValue = (rawCode) => {
        const code = rawCode.trim().toUpperCase();
        if (!code) {
            setFormError("Please enter a coupon code.");
            return;
        }
        setFormError("");
        setCouponCode(code);

        if (code === "WELCOME15") {
            if (completedOrdersCount > 0) {
                setAppliedDiscount(0);
                setAppliedCouponName("");
                setFormError("WELCOME15 is valid only on your first order.");
                return;
            }
            setAppliedDiscount(Math.round(subtotal * 0.15));
            setAppliedCouponName("WELCOME15 applied (-15%)");
        } else if (code === "KISAN15") {
            if (completedOrdersCount < 15) {
                setAppliedDiscount(0);
                setAppliedCouponName("");
                setFormError(`Unlocks at 15 orders (${completedOrdersCount}/15 completed).`);
                return;
            }
            setAppliedDiscount(Math.round(subtotal * 0.15));
            setAppliedCouponName("KISAN15 applied (-15%)");
        } else if (code === "SUPER25") {
            if (completedOrdersCount < 25) {
                setAppliedDiscount(0);
                setAppliedCouponName("");
                setFormError(`Unlocks at 25 orders (${completedOrdersCount}/25 completed).`);
                return;
            }
            setAppliedDiscount(Math.round(subtotal * 0.25));
            setAppliedCouponName("SUPER25 applied (-25%)");
        } else if (code === "VIP50") {
            if (completedOrdersCount < 50) {
                setAppliedDiscount(0);
                setAppliedCouponName("");
                setFormError(`Unlocks at 50 orders (${completedOrdersCount}/50 completed).`);
                return;
            }
            setAppliedDiscount(Math.round(subtotal * 0.3));
            setAppliedCouponName("VIP50 applied (-30%)");
        } else if (adminCouponsMap[code]) {
            const adminCp = adminCouponsMap[code];
            if (adminCp.minOrderAmount > 0 && subtotal < adminCp.minOrderAmount) {
                setAppliedDiscount(0);
                setAppliedCouponName("");
                setFormError(`${code} requires a minimum order of ₹${adminCp.minOrderAmount}.`);
                return;
            }
            setAppliedDiscount(Math.round((subtotal * adminCp.discountPercent) / 100));
            setAppliedCouponName(`${code} applied (-${adminCp.discountPercent}%)`);
        } else {
            setAppliedDiscount(0);
            setAppliedCouponName("");
            setFormError("Invalid or expired coupon code!");
        }
    };

    const handleApplyCoupon = (e) => {
        if (e) e.preventDefault();
        if (isProcessing) return;
        applyPromoCodeValue(couponCode);
    };

    const handleCreateInlineAddress = async (e) => {
        e.preventDefault();
        setFormError("");

        if (!inlineTag.trim() || !inlineStreet.trim() || !inlineCity.trim()) {
            setFormError("Please fill in Address Label, Street, and City.");
            return;
        }
        if (!/^\d{6}$/.test(inlinePincode.trim())) {
            setFormError("Please enter a valid 6-digit Pincode.");
            return;
        }
        if (!/^\d{10}$/.test(inlinePhone.trim())) {
            setFormError("Please enter a valid 10-digit Mobile Number.");
            return;
        }

        const created = {
            id: "addr-" + Date.now(),
            tag: inlineTag.trim(),
            fullName: user?.name || "Customer",
            phone: inlinePhone.trim(),
            street: inlineStreet.trim(),
            city: inlineCity.trim(),
            pincode: inlinePincode.trim()
        };

        const updatedAddresses = [...addresses, created];
        setIsSavingAddress(true);

        try {
            if (user?.email) {
                await apiService.updateProfile({
                    email: user.email,
                    addresses: updatedAddresses
                });
            }
            setAddresses(updatedAddresses);
            if (user) user.addresses = updatedAddresses;
            setSelectedAddressId(created.id);
            setIsAddingNewAddr(false);
            setShowMobileAddressPanel(false);
            setInlineStreet("");
            setInlineCity("");
            setInlinePincode("");
        } catch (err) {
            setFormError("Failed to save address. Please try again.");
        } finally {
            setIsSavingAddress(false);
        }
    };

    const getDeliveryEstimateText = () => {
        if (deliveryType === "Fast") return "Today (20-25 mins)";
        if (deliveryType === "Schedule" && scheduledDate && scheduledTime) {
            return `${scheduledDate} at ${scheduledTime}`;
        }
        return "Today (30-35 mins)";
    };

    const today = new Date();
    const maxDate = new Date(today);
    maxDate.setDate(maxDate.getDate() + 3);
    const todayStr = today.toISOString().split("T")[0];
    const maxDateStr = maxDate.toISOString().split("T")[0];

    const finalizeOrderInDatabase = async (paymentId = "") => {
        const generatedOrderId = "0" + Math.floor(100000000000 + Math.random() * 900000000000);

        const resolvedPaymentLabel =
            paymentMethod === "Razorpay"
                ? `Razorpay (${paymentId})`
                : paymentMethod === "Udhar"
                ? "Udhar (Pay Later - 15 Days)"
                : "Cash on Delivery";

        const dbOrderData = {
            userEmail: user.email,
            orderId: generatedOrderId,
            items: cartItems.map((item) => ({
                id: item.id,
                name: item.name,
                quantity: item.quantity,
                price: item.price,
                image: item.image,
                returnPolicy: item.returnPolicy || "both",
                returnWindowDays: item.returnWindowDays ?? 7
            })),
            total: grandTotal,
            deliveryEstimate: getDeliveryEstimateText(),
            deliveryType,
            deliveryFee,
            scheduledDate,
            scheduledTime,
            deliveryAddress: selectedAddress,
            paymentMethod: resolvedPaymentLabel,
            razorpayPaymentId: paymentId,
            codConfirmed: true
        };

        const response = await apiService.createOrder(dbOrderData);

        if (response.ok) {
            const now = new Date();
            const dateFormatted = `${now.getDate()} ${now.toLocaleString("default", { month: "short" })} ${now.getFullYear()} · ${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;

            onOrderPlaced({
                id: generatedOrderId,
                totalAmount: grandTotal,
                dateFormatted,
                status: "Confirmed",
                customerName: user.name || "Customer",
                paymentMethod:
                    paymentMethod === "Razorpay"
                        ? "Razorpay Online"
                        : paymentMethod === "Udhar"
                        ? "Udhar (15-Day Credit)"
                        : "Cash on Delivery",
                paymentLast4: paymentId ? paymentId.slice(-4) : ""
            });
        } else {
            setFormError(response.data.message || "Failed to save order.");
            releasePaymentLock();
        }
    };

    const handlePlaceOrderSubmit = async () => {
        if (paymentLockRef.current || isProcessing) return;

        setFormError("");

        if (!user) {
            onPromptLogin();
            return;
        }
        if (cartItems.length === 0) {
            setFormError("Your cart is empty!");
            return;
        }
        if (!selectedAddress) {
            setFormError("Please add and select a delivery address before placing your order.");
            setIsAddingNewAddr(true);
            setShowMobileAddressPanel(true);
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }
        if (deliveryType === "Schedule" && (!scheduledDate || !scheduledTime)) {
            setFormError("Please select both a delivery date and time for Scheduled Delivery.");
            setShowMobileDeliveryPanel(true);
            return;
        }
        if (paymentMethod === "Udhar" && !isUdharEligible) {
            setFormError("Udhar is unlocked only after completing more than 10 orders.");
            return;
        }

        paymentLockRef.current = true;
        setIsProcessing(true);

        try {
            if (paymentMethod === "Cash on Delivery" || paymentMethod === "Udhar") {
                await finalizeOrderInDatabase();
                return;
            }

            const scriptLoaded = await loadRazorpayScript();
            if (!scriptLoaded) {
                setFormError("Failed to load Razorpay SDK. Check your internet connection.");
                releasePaymentLock();
                return;
            }

            const rzpRes = await apiService.createRazorpayOrder(grandTotal);
            if (!rzpRes.ok) {
                setFormError(rzpRes.data.message || "Could not initiate Razorpay payment.");
                releasePaymentLock();
                return;
            }

            const { orderId, amount, currency, keyId } = rzpRes.data;

            const options = {
                key: keyId,
                amount,
                currency,
                name: "Kisan SuperMall",
                description: `Order Payment (${cartItems.length} items)`,
                order_id: orderId,
                prefill: {
                    name: user.name || "",
                    email: user.email || "",
                    contact: selectedAddress.phone || user.phone || ""
                },
                theme: {
                    color: "#065f46"
                },
                handler: async function (response) {
                    try {
                        const verifyRes = await apiService.verifyRazorpayPayment({
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature
                        });

                        if (verifyRes.ok && verifyRes.data.verified) {
                            await finalizeOrderInDatabase(response.razorpay_payment_id);
                        } else {
                            setFormError("Payment verification failed. Please contact support.");
                            releasePaymentLock();
                        }
                    } catch (err) {
                        setFormError("Error verifying payment.");
                        releasePaymentLock();
                    }
                },
                modal: {
                    ondismiss: function () {
                        releasePaymentLock();
                    }
                }
            };

            const rzp = new window.Razorpay(options);
            rzp.on("payment.failed", function (response) {
                setFormError(response.error.description || "Payment failed. Please try again.");
                releasePaymentLock();
            });
            rzp.open();
        } catch (error) {
            setFormError("Server error placing order. Please try again.");
            releasePaymentLock();
        }
    };

    const userInitials = user?.name
        ? user.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()
        : "KS";

    return (
        <div className="checkout-page-canvas">
            {/* ============================================================
                DESKTOP VIEW (100% UNTOUCHED EXCEPT CLEAN COUPON INPUT)
               ============================================================ */}
            <div className="desktop-checkout-view">
                <button type="button" className="btn-back-catalog" onClick={onBackToCart} disabled={isProcessing}>
                    <ArrowLeft size={16} /> Back to Bag
                </button>

                {formError && (
                    <div className="checkout-error-banner">
                        <AlertCircle size={18} />
                        <span>{formError}</span>
                    </div>
                )}

                <div className="checkout-grid-layout">
                    <div className="checkout-left-flow">
                        <div className="checkout-card-box">
                            <div className="checkout-card-title">
                                <h3><ShoppingBag size={18} /> Review Selected Products ({cartItems.length})</h3>
                            </div>
                            <div className="checkout-items-list">
                                {cartItems.map((item) => (
                                    <div key={item.id} className="checkout-product-row">
                                        <img src={item.image} alt={item.name} className="checkout-thumb" />
                                        <div className="checkout-prod-info">
                                            <h4>{item.name}</h4>
                                            <small>Qty: <strong>{item.quantity}</strong> · {item.unit}</small>
                                        </div>
                                        <strong className="checkout-prod-price">₹{item.price * item.quantity}</strong>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="checkout-card-box">
                            <div className="checkout-card-title">
                                <h3><MapPin size={18} /> Delivery Address</h3>
                                <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => setIsAddingNewAddr(!isAddingNewAddr)}
                                    style={{
                                        fontSize: 12,
                                        fontWeight: 700,
                                        color: "#0f172a",
                                        background: "#f1f5f9",
                                        padding: "6px 12px",
                                        borderRadius: 8,
                                        border: "none",
                                        cursor: isProcessing ? "not-allowed" : "pointer"
                                    }}
                                >
                                    <Plus size={12} style={{ verticalAlign: "middle" }} /> {isAddingNewAddr ? "Close Form" : "Add Address"}
                                </button>
                            </div>

                            {addresses.length === 0 && !isAddingNewAddr && (
                                <div className="empty-address-notice">
                                    No delivery address saved yet. Click <strong>+ Add Address</strong> to continue.
                                </div>
                            )}

                            {isAddingNewAddr && (
                                <form onSubmit={handleCreateInlineAddress} className="new-address-form">
                                    <div className="form-row-duo">
                                        <input
                                            type="text"
                                            className="form-input-control"
                                            placeholder="Label (e.g. Home / Farm)"
                                            value={inlineTag}
                                            onChange={(e) => setInlineTag(e.target.value)}
                                            disabled={isProcessing}
                                            required
                                        />
                                        <input
                                            type="tel"
                                            className="form-input-control"
                                            placeholder="10-digit Mobile Number"
                                            maxLength="10"
                                            value={inlinePhone}
                                            onChange={(e) => setInlinePhone(e.target.value.replace(/\D/g, ""))}
                                            disabled={isProcessing}
                                            required
                                        />
                                    </div>
                                    <input
                                        type="text"
                                        className="form-input-control"
                                        placeholder="Street / Locality / Village Road"
                                        value={inlineStreet}
                                        onChange={(e) => setInlineStreet(e.target.value)}
                                        disabled={isProcessing}
                                        required
                                    />
                                    <div className="form-row-duo">
                                        <input
                                            type="text"
                                            className="form-input-control"
                                            placeholder="City, State"
                                            value={inlineCity}
                                            onChange={(e) => setInlineCity(e.target.value)}
                                            disabled={isProcessing}
                                            required
                                        />
                                        <input
                                            type="text"
                                            className="form-input-control"
                                            placeholder="6-digit Pincode"
                                            maxLength="6"
                                            value={inlinePincode}
                                            onChange={(e) => setInlinePincode(e.target.value.replace(/\D/g, ""))}
                                            disabled={isProcessing}
                                            required
                                        />
                                    </div>
                                    <button type="submit" className="btn-apply-coupon" disabled={isSavingAddress || isProcessing}>
                                        {isSavingAddress ? "Saving..." : "Save & Select Address"}
                                    </button>
                                </form>
                            )}

                            {addresses.length > 0 && (
                                <div className="address-selector-grid">
                                    {addresses.map((addr) => (
                                        <div
                                            key={addr.id}
                                            className={`address-option-card ${selectedAddressId === addr.id ? "selected" : ""}`}
                                            onClick={() => {
                                                if (isProcessing) return;
                                                setSelectedAddressId(addr.id);
                                                setFormError("");
                                            }}
                                        >
                                            <span className="address-tag-pill">{addr.tag}</span>
                                            <h5>{addr.fullName}</h5>
                                            <p>{addr.street}</p>
                                            <p>{addr.city} - {addr.pincode}</p>
                                            <small>Phone: {addr.phone}</small>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="checkout-right-summary">
                        <div className="order-summary-box">
                            <h3>Delivery Options</h3>
                            <div className="delivery-type-options">
                                <label className={`dlv-type-card ${deliveryType === "Standard" ? "selected" : ""}`}>
                                    <input
                                        type="radio"
                                        name="delivery"
                                        checked={deliveryType === "Standard"}
                                        disabled={isProcessing}
                                        onChange={() => setDeliveryType("Standard")}
                                    />
                                    <div className="dlv-meta">
                                        <strong>Standard Delivery</strong>
                                        <span>30 - 35 mins</span>
                                    </div>
                                    <span className="dlv-fee free">FREE</span>
                                </label>

                                <label className={`dlv-type-card ${deliveryType === "Fast" ? "selected" : ""}`}>
                                    <input
                                        type="radio"
                                        name="delivery"
                                        checked={deliveryType === "Fast"}
                                        disabled={isProcessing}
                                        onChange={() => setDeliveryType("Fast")}
                                    />
                                    <div className="dlv-meta">
                                        <strong>
                                            Fast Track{" "}
                                            <Zap size={12} color="#f59e0b" fill="#f59e0b" style={{ display: "inline", verticalAlign: "middle" }} />
                                        </strong>
                                        <span>20 - 25 mins</span>
                                    </div>
                                    <span className="dlv-fee">₹25</span>
                                </label>

                                <label className={`dlv-type-card ${deliveryType === "Schedule" ? "selected" : ""}`}>
                                    <input
                                        type="radio"
                                        name="delivery"
                                        checked={deliveryType === "Schedule"}
                                        disabled={isProcessing}
                                        onChange={() => setDeliveryType("Schedule")}
                                    />
                                    <div className="dlv-meta">
                                        <strong>
                                            Choose Time <Clock size={12} style={{ display: "inline", verticalAlign: "middle" }} />
                                        </strong>
                                        <span>Schedule ahead (up to 3 days)</span>
                                    </div>
                                </label>

                                {deliveryType === "Schedule" && (
                                    <div className="schedule-inputs animate-slide-down">
                                        <input
                                            type="date"
                                            className="form-input-control"
                                            min={todayStr}
                                            max={maxDateStr}
                                            value={scheduledDate}
                                            disabled={isProcessing}
                                            onChange={(e) => setScheduledDate(e.target.value)}
                                            required
                                        />
                                        <input
                                            type="time"
                                            className="form-input-control"
                                            value={scheduledTime}
                                            disabled={isProcessing}
                                            onChange={(e) => setScheduledTime(e.target.value)}
                                            required
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="order-summary-box">
                            <h3>Order Summary</h3>

                            <div className="payment-methods-grid" style={{ marginBottom: 14 }}>
                                <label
                                    className={`payment-method-row ${paymentMethod === "Razorpay" ? "selected" : ""}`}
                                    style={{ padding: "12px 14px" }}
                                >
                                    <input
                                        type="radio"
                                        name="payment"
                                        value="Razorpay"
                                        checked={paymentMethod === "Razorpay"}
                                        disabled={isProcessing}
                                        onChange={(e) => setPaymentMethod(e.target.value)}
                                    />
                                    <span style={{ fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                                        UPI / Card / NetBanking (Razorpay) <ShieldCheck size={14} color="#16a34a" />
                                    </span>
                                </label>

                                <label
                                    className={`payment-method-row ${paymentMethod === "Cash on Delivery" ? "selected" : ""}`}
                                    style={{ padding: "12px 14px" }}
                                >
                                    <input
                                        type="radio"
                                        name="payment"
                                        value="Cash on Delivery"
                                        checked={paymentMethod === "Cash on Delivery"}
                                        disabled={isProcessing}
                                        onChange={(e) => setPaymentMethod(e.target.value)}
                                    />
                                    <span style={{ fontSize: 13, fontWeight: 700 }}>Cash on Delivery</span>
                                </label>
                            </div>

                            <div>
                                <div className="coupon-input-group">
                                    <input
                                        type="text"
                                        placeholder="Enter coupon code"
                                        className="form-input-control"
                                        value={couponCode}
                                        disabled={isProcessing}
                                        onChange={(e) => setCouponCode(e.target.value)}
                                    />
                                    <button type="button" className="btn-apply-coupon" onClick={handleApplyCoupon} disabled={isProcessing}>
                                        Apply
                                    </button>
                                </div>
                                {appliedDiscount > 0 && (
                                    <span className="coupon-active-badge">
                                        <CheckCircle2 size={13} /> {appliedCouponName}
                                    </span>
                                )}
                            </div>

                            <div className="summary-calc-row" style={{ marginTop: 12 }}>
                                <span>Items Subtotal</span>
                                <strong>₹{subtotal}</strong>
                            </div>
                            {appliedDiscount > 0 && (
                                <div className="summary-calc-row discount">
                                    <span>Promotional Discount</span>
                                    <strong>-₹{appliedDiscount}</strong>
                                </div>
                            )}
                            <div className="summary-calc-row">
                                <span>Delivery Fee</span>
                                <strong style={{ color: deliveryFee === 0 ? "#16a34a" : "#0f172a" }}>
                                    {deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`}
                                </strong>
                            </div>
                            <div className="summary-calc-row final-total">
                                <span>Total Payable</span>
                                <span>₹{grandTotal}</span>
                            </div>

                            <button
                                type="button"
                                className="btn-place-order-submit"
                                onClick={handlePlaceOrderSubmit}
                                disabled={isProcessing}
                            >
                                {isProcessing ? (
                                    <>
                                        <Loader2 size={16} className="spin-icon" />{" "}
                                        {paymentMethod === "Razorpay" ? "Opening Payment..." : "Placing Order..."}
                                    </>
                                ) : paymentMethod === "Razorpay" ? (
                                    `Pay ₹${grandTotal} with Razorpay`
                                ) : (
                                    `Place COD Order (₹${grandTotal})`
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* ============================================================
                MOBILE BILL-STYLE CHECKOUT VIEW (ONLY <= 768px)
               ============================================================ */}
            <div className="mobile-bill-checkout-view">
                {/* 1. Compact Bill Top Header */}
                <div className="mb-bill-topbar">
                    <button
                        type="button"
                        className="mb-bill-back-btn"
                        onClick={onBackToCart}
                        disabled={isProcessing}
                    >
                        <ChevronLeft size={22} strokeWidth={2.4} />
                        <span>Bill</span>
                    </button>

                    <span className="mb-bill-items-pill">
                        {totalItemsQty} {totalItemsQty === 1 ? "Item" : "Items"}
                    </span>
                </div>

                {formError && (
                    <div className="mb-bill-error-alert">
                        <AlertCircle size={16} />
                        <span>{formError}</span>
                    </div>
                )}

                {/* 2. Customer & Delivery Address Card */}
                <div className="mb-bill-card mb-customer-card">
                    <div className="mb-customer-summary-row">
                        <div className="mb-customer-avatar">{userInitials}</div>
                        <div className="mb-customer-meta">
                            <strong>{user?.name || "Customer"}</strong>
                            <span>
                                {selectedAddress
                                    ? `${selectedAddress.phone} · ${selectedAddress.tag} (${selectedAddress.city})`
                                    : "Add delivery address to continue"}
                            </span>
                        </div>
                        <button
                            type="button"
                            className="mb-change-link-btn"
                            onClick={() => setShowMobileAddressPanel(!showMobileAddressPanel)}
                        >
                            {showMobileAddressPanel ? "Done" : "Change"}
                        </button>
                    </div>

                    {showMobileAddressPanel && (
                        <div className="mb-address-drawer">
                            {addresses.length > 0 && (
                                <div className="mb-saved-addr-list">
                                    {addresses.map((addr) => (
                                        <div
                                            key={addr.id}
                                            className={`mb-addr-pill-item ${selectedAddressId === addr.id ? "selected" : ""}`}
                                            onClick={() => {
                                                setSelectedAddressId(addr.id);
                                                setShowMobileAddressPanel(false);
                                                setFormError("");
                                            }}
                                        >
                                            <div>
                                                <strong>{addr.tag}</strong> · <span>{addr.phone}</span>
                                                <p>{addr.street}, {addr.city} - {addr.pincode}</p>
                                            </div>
                                            {selectedAddressId === addr.id && (
                                                <CheckCircle2 size={16} color="#065f46" />
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}

                            <button
                                type="button"
                                className="mb-add-new-addr-toggle"
                                onClick={() => setIsAddingNewAddr(!isAddingNewAddr)}
                            >
                                <Plus size={14} /> {isAddingNewAddr ? "Cancel New Address" : "Add New Address"}
                            </button>

                            {isAddingNewAddr && (
                                <form onSubmit={handleCreateInlineAddress} className="mb-inline-addr-form">
                                    <div className="mb-form-duo">
                                        <input
                                            type="text"
                                            placeholder="Label (Home/Farm)"
                                            value={inlineTag}
                                            onChange={(e) => setInlineTag(e.target.value)}
                                            required
                                        />
                                        <input
                                            type="tel"
                                            placeholder="10-digit Mobile"
                                            maxLength="10"
                                            value={inlinePhone}
                                            onChange={(e) => setInlinePhone(e.target.value.replace(/\D/g, ""))}
                                            required
                                        />
                                    </div>
                                    <input
                                        type="text"
                                        placeholder="Street / Locality / Village"
                                        value={inlineStreet}
                                        onChange={(e) => setInlineStreet(e.target.value)}
                                        required
                                    />
                                    <div className="mb-form-duo">
                                        <input
                                            type="text"
                                            placeholder="City, State"
                                            value={inlineCity}
                                            onChange={(e) => setInlineCity(e.target.value)}
                                            required
                                        />
                                        <input
                                            type="text"
                                            placeholder="6-digit Pincode"
                                            maxLength="6"
                                            value={inlinePincode}
                                            onChange={(e) => setInlinePincode(e.target.value.replace(/\D/g, ""))}
                                            required
                                        />
                                    </div>
                                    <button type="submit" className="mb-save-addr-btn" disabled={isSavingAddress}>
                                        {isSavingAddress ? "Saving..." : "Save & Use Address"}
                                    </button>
                                </form>
                            )}
                        </div>
                    )}
                </div>

                {/* 3. Compact Itemized Bill Card */}
                <div className="mb-bill-card mb-items-card">
                    <div className="mb-compact-items-list">
                        {cartItems.map((item) => (
                            <div key={item.id} className="mb-compact-item-row">
                                <img
                                    src={item.image}
                                    alt={item.name}
                                    className="mb-compact-thumb"
                                />
                                <div className="mb-compact-item-info">
                                    <h4>{item.name}</h4>
                                    <span>₹{item.price} each · {item.unit}</span>
                                </div>

                                {onUpdateQuantity ? (
                                    <div className="mb-compact-stepper">
                                        <button
                                            type="button"
                                            onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
                                            disabled={isProcessing}
                                        >
                                            −
                                        </button>
                                        <span>{item.quantity}</span>
                                        <button
                                            type="button"
                                            onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                                            disabled={isProcessing}
                                        >
                                            +
                                        </button>
                                    </div>
                                ) : (
                                    <span className="mb-compact-qty-badge">×{item.quantity}</span>
                                )}

                                <strong className="mb-compact-line-total">
                                    ₹{item.price * item.quantity}
                                </strong>
                            </div>
                        ))}
                    </div>

                    <div className="mb-bill-breakdown">
                        <div className="mb-breakdown-row">
                            <span>Items ({totalItemsQty})</span>
                            <strong>₹{subtotal.toFixed(2)}</strong>
                        </div>
                        <div className="mb-breakdown-row">
                            <span>Delivery ({deliveryType})</span>
                            <strong style={{ color: deliveryFee === 0 ? "#065f46" : "#0f172a" }}>
                                {deliveryFee === 0 ? "FREE" : `₹${deliveryFee.toFixed(2)}`}
                            </strong>
                        </div>
                        {appliedDiscount > 0 && (
                            <div className="mb-breakdown-row discount">
                                <span>Coupon ({couponCode})</span>
                                <strong>−₹{appliedDiscount.toFixed(2)}</strong>
                            </div>
                        )}
                        <div className="mb-breakdown-row muted">
                            <span>GST incl. · CGST ₹{halfGst} + SGST ₹{halfGst}</span>
                            <span>₹{estimatedGst}</span>
                        </div>
                    </div>
                </div>

                {/* 4. Action Buttons Below Product Details: Apply Coupon & Delivery Options */}
                <div className="mb-quick-actions-strip">
                    <button
                        type="button"
                        className={`mb-quick-action-btn ${appliedDiscount > 0 ? "has-active" : ""}`}
                        onClick={() => {
                            setShowMobileCouponPanel(!showMobileCouponPanel);
                            setShowMobileDeliveryPanel(false);
                        }}
                    >
                        <Tag size={15} />
                        <span>{appliedDiscount > 0 ? appliedCouponName : "Apply Coupon"}</span>
                        <ChevronDown size={14} className={showMobileCouponPanel ? "rotated" : ""} />
                    </button>

                    <button
                        type="button"
                        className="mb-quick-action-btn"
                        onClick={() => {
                            setShowMobileDeliveryPanel(!showMobileDeliveryPanel);
                            setShowMobileCouponPanel(false);
                        }}
                    >
                        <Truck size={15} />
                        <span>{deliveryType} Delivery</span>
                        <ChevronDown size={14} className={showMobileDeliveryPanel ? "rotated" : ""} />
                    </button>
                </div>

                {/* Expandable Coupon Drawer (No Pre-Written Codes) */}
                {showMobileCouponPanel && (
                    <div className="mb-bill-card mb-expandable-box">
                        <div className="mb-coupon-input-row">
                            <input
                                type="text"
                                placeholder="Enter coupon code"
                                value={couponCode}
                                onChange={(e) => setCouponCode(e.target.value)}
                            />
                            <button type="button" onClick={handleApplyCoupon}>
                                Apply
                            </button>
                        </div>
                    </div>
                )}

                {/* Expandable Delivery Option Drawer */}
                {showMobileDeliveryPanel && (
                    <div className="mb-bill-card mb-expandable-box">
                        <div className="mb-dlv-pills">
                            <button
                                type="button"
                                className={deliveryType === "Standard" ? "active" : ""}
                                onClick={() => setDeliveryType("Standard")}
                            >
                                <strong>Standard</strong>
                                <small>30-35m · FREE</small>
                            </button>
                            <button
                                type="button"
                                className={deliveryType === "Fast" ? "active" : ""}
                                onClick={() => setDeliveryType("Fast")}
                            >
                                <strong>Fast Track</strong>
                                <small>20-25m · ₹25</small>
                            </button>
                            <button
                                type="button"
                                className={deliveryType === "Schedule" ? "active" : ""}
                                onClick={() => setDeliveryType("Schedule")}
                            >
                                <strong>Schedule</strong>
                                <small>Pick slot</small>
                            </button>
                        </div>

                        {deliveryType === "Schedule" && (
                            <div className="mb-form-duo" style={{ marginTop: 10 }}>
                                <input
                                    type="date"
                                    min={todayStr}
                                    max={maxDateStr}
                                    value={scheduledDate}
                                    onChange={(e) => setScheduledDate(e.target.value)}
                                />
                                <input
                                    type="time"
                                    value={scheduledTime}
                                    onChange={(e) => setScheduledTime(e.target.value)}
                                />
                            </div>
                        )}
                    </div>
                )}

                {/* 5. Fixed Bottom Payment Dock */}
                <div className="mb-bottom-payment-dock">
                    <div className="mb-dock-total-row">
                        <span className="mb-dock-label">To pay</span>
                        <strong className="mb-dock-amount">₹{grandTotal}</strong>
                    </div>

                    <div className="mb-payment-tiles-grid">
                        <button
                            type="button"
                            className={`mb-pay-tile ${paymentMethod === "Razorpay" ? "selected" : ""}`}
                            onClick={() => setPaymentMethod("Razorpay")}
                            disabled={isProcessing}
                        >
                            <CreditCard size={20} />
                            <span className="mb-pay-tile-title">Razorpay</span>
                            <small className="mb-pay-tile-sub">UPI / Card</small>
                        </button>

                        <button
                            type="button"
                            className={`mb-pay-tile ${paymentMethod === "Cash on Delivery" ? "selected" : ""}`}
                            onClick={() => setPaymentMethod("Cash on Delivery")}
                            disabled={isProcessing}
                        >
                            <Banknote size={20} />
                            <span className="mb-pay-tile-title">Cash</span>
                            <small className="mb-pay-tile-sub">On Delivery</small>
                        </button>

                        <button
                            type="button"
                            className={`mb-pay-tile ${paymentMethod === "Udhar" ? "selected" : ""} ${!isUdharEligible ? "locked" : ""}`}
                            onClick={() => {
                                if (isUdharEligible) {
                                    setPaymentMethod("Udhar");
                                }
                            }}
                            disabled={!isUdharEligible || isProcessing}
                            title={
                                isUdharEligible
                                    ? "Pay within 15 days"
                                    : `Requires >10 orders (${completedOrdersCount}/10 completed)`
                            }
                        >
                            {isUdharEligible ? <FileText size={20} /> : <Lock size={18} />}
                            <span className="mb-pay-tile-title">Udhar</span>
                            <small className="mb-pay-tile-sub">
                                {isUdharEligible ? "15 Days" : `${completedOrdersCount}/10 Orders`}
                            </small>
                        </button>
                    </div>

                    {paymentMethod === "Udhar" && isUdharEligible && (
                        <div className="mb-udhar-terms-notice">
                            <AlertTriangle size={16} />
                            <p>
                                <strong>15-Day Udhar Terms:</strong> You must pay{" "}
                                <strong>₹{grandTotal}</strong> within <strong>15 days</strong> of
                                placing this order. If unpaid after 15 days, your account and Udhar
                                facility will be placed <strong>on hold</strong> until cleared.
                            </p>
                        </div>
                    )}

                    <button
                        type="button"
                        className="mb-dock-submit-btn"
                        onClick={handlePlaceOrderSubmit}
                        disabled={isProcessing}
                    >
                        {isProcessing ? (
                            <>
                                <Loader2 size={18} className="spin-icon" />
                                <span>
                                    {paymentMethod === "Razorpay"
                                        ? "Opening Razorpay..."
                                        : "Confirming Order..."}
                                </span>
                            </>
                        ) : paymentMethod === "Razorpay" ? (
                            `Pay ₹${grandTotal} by Razorpay`
                        ) : paymentMethod === "Udhar" ? (
                            `Confirm ₹${grandTotal} on Udhar`
                        ) : (
                            `Place COD Order · ₹${grandTotal}`
                        )}
                    </button>

                    <div className="mb-dock-footer-links">
                        <button
                            type="button"
                            onClick={() => {
                                setShowMobileCouponPanel(true);
                                window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
                            }}
                        >
                            Apply coupon
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setShowMobileDeliveryPanel(true);
                                window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
                            }}
                        >
                            Home delivery
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setShowMobileAddressPanel(true);
                                window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                        >
                            Change address
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}