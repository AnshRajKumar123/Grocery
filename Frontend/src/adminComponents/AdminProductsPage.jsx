import React, { useState, useEffect, useMemo } from "react";
import {
    Plus,
    Search,
    Image as ImageIcon,
    Upload,
    X,
    Edit3,
    Trash2,
    CheckCircle2,
    AlertCircle,
    Loader2,
    RefreshCw
} from "lucide-react";
import { adminApiService } from "../services/adminApi";
import { apiService } from "../services/api";
import { PRODUCTS_CATALOG } from "../assets/asset";
import "../adminStyles/AdminProductsPage.css";

const EMPTY_FORM = {
    section: "fertilizer",
    category: "",
    name: "",
    price: "",
    mrp: "",
    stock: "50",
    unit: "",
    rating: "4.8",
    returnPolicy: "both",
    returnWindowDays: "7",
    description: "",
    images: []
};

export default function AdminProductsPage({ onUnauthorized, onDataMutated }) {
    const [dbProducts, setDbProducts] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [sectionFilter, setSectionFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [deletingId, setDeletingId] = useState("");

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingProductId, setEditingProductId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [urlInput, setUrlInput] = useState("");
    const [isUploadingImg, setIsUploadingImg] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [formError, setFormError] = useState("");

    const fetchProducts = async () => {
        setIsLoading(true);
        try {
            const res = await adminApiService.getProducts();
            if (res.ok) {
                setDbProducts(res.data.products || []);
            } else if (res.status === 401 || res.status === 403) {
                onUnauthorized();
            }
        } catch (err) {
            console.error("Failed to fetch admin products:", err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchProducts();
    }, []);

    const combinedProducts = useMemo(() => {
        const dbById = new Map(dbProducts.map((p) => [p.id, { ...p, source: "MongoDB" }]));
        const merged = [];

        for (const [secKey, list] of Object.entries(PRODUCTS_CATALOG)) {
            for (const item of list) {
                if (dbById.has(item.id)) {
                    const dbItem = dbById.get(item.id);
                    dbById.delete(item.id);
                    if (dbItem.isDeleted) continue;
                    merged.push(dbItem);
                } else {
                    merged.push({
                        ...item,
                        section: secKey,
                        images: item.images || [item.image, item.image, item.image],
                        source: "Catalog"
                    });
                }
            }
        }

        for (const extraProd of dbById.values()) {
            if (!extraProd.isDeleted) {
                merged.unshift(extraProd);
            }
        }

        return merged;
    }, [dbProducts]);

    const filteredProducts = useMemo(() => {
        return combinedProducts.filter((p) => {
            if (sectionFilter !== "all" && p.section !== sectionFilter) return false;
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase();
            return (
                p.name?.toLowerCase().includes(q) ||
                p.category?.toLowerCase().includes(q)
            );
        });
    }, [combinedProducts, sectionFilter, searchQuery]);

    const openCreateModal = () => {
        setEditingProductId(null);
        setForm(EMPTY_FORM);
        setUrlInput("");
        setFormError("");
        setIsFormOpen(true);
    };

    const openEditModal = (prod) => {
        const imgs =
            Array.isArray(prod.images) && prod.images.length > 0
                ? prod.images
                : prod.image
                ? [prod.image, prod.image, prod.image]
                : [];

        setEditingProductId(prod.id);
        setForm({
            section: prod.section || "fertilizer",
            category: prod.category || "",
            name: prod.name || "",
            price: String(prod.price ?? ""),
            mrp: String(prod.mrp ?? prod.price ?? ""),
            stock: String(prod.stock ?? 50),
            unit: prod.unit || "",
            rating: String(prod.rating ?? 4.8),
            returnPolicy: prod.returnPolicy || "both",
            returnWindowDays: String(prod.returnWindowDays ?? 7),
            description: prod.description || "",
            images: imgs
        });
        setUrlInput("");
        setFormError("");
        setIsFormOpen(true);
    };

    const handleFileUpload = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (files.length === 0) return;

        setIsUploadingImg(true);
        setFormError("");

        try {
            const uploadedUrls = [];
            for (const file of files) {
                const res = await apiService.uploadImage(file, "kisan-supermall/products");
                if (res.ok && res.data?.url) {
                    uploadedUrls.push(res.data.url);
                } else {
                    const dataUrl = await new Promise((resolve) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result);
                        reader.readAsDataURL(file);
                    });
                    uploadedUrls.push(dataUrl);
                }
            }

            setForm((prev) => ({
                ...prev,
                images: [...prev.images, ...uploadedUrls]
            }));
        } catch {
            setFormError("Failed to process selected image files.");
        } finally {
            setIsUploadingImg(false);
        }
    };

    const handleAddImageUrl = () => {
        const cleanUrl = urlInput.trim();
        if (!cleanUrl) return;
        setForm((prev) => ({ ...prev, images: [...prev.images, cleanUrl] }));
        setUrlInput("");
        setFormError("");
    };

    const handleRemoveImage = (index) => {
        setForm((prev) => ({
            ...prev,
            images: prev.images.filter((_, i) => i !== index)
        }));
    };

    const handleSaveProduct = async (e) => {
        e.preventDefault();
        if (isSaving) return;
        setFormError("");

        if (form.images.length < 3) {
            setFormError(
                `Please add at least 3 product images (${form.images.length}/3 added).`
            );
            return;
        }

        setIsSaving(true);
        try {
            const payload = {
                section: form.section,
                category: form.category.trim(),
                name: form.name.trim(),
                price: Number(form.price),
                mrp: Number(form.mrp) || Number(form.price),
                stock: Number(form.stock) || 0,
                unit: form.unit.trim(),
                rating: Number(form.rating) || 4.8,
                returnPolicy: form.returnPolicy,
                returnWindowDays: Math.max(0, Number(form.returnWindowDays) || 0),
                description: form.description.trim(),
                images: form.images,
                isDeleted: false
            };

            const res = editingProductId
                ? await adminApiService.updateProduct(editingProductId, payload)
                : await adminApiService.createProduct(payload);

            if (res.ok) {
                setIsFormOpen(false);
                await fetchProducts();
                if (onDataMutated) onDataMutated();
            } else {
                setFormError(res.data?.message || "Failed to save product.");
            }
        } catch {
            setFormError("Server error saving product.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteProduct = async (prod) => {
        if (deletingId) return;
        if (!window.confirm(`Delete "${prod.name}"?`)) return;

        setDeletingId(prod.id);
        try {
            if (prod.source === "MongoDB") {
                const res = await adminApiService.deleteProduct(prod.id);
                if (res.ok) {
                    setDbProducts((prev) => prev.filter((item) => item.id !== prod.id));
                    if (onDataMutated) onDataMutated();
                } else {
                    alert(res.data?.message || "Failed to delete product.");
                }
            } else {
                const imgs =
                    Array.isArray(prod.images) && prod.images.length >= 3
                        ? prod.images
                        : [prod.image, prod.image, prod.image];

                const res = await adminApiService.updateProduct(prod.id, {
                    section: prod.section || "fertilizer",
                    category: prod.category || "General",
                    name: prod.name,
                    price: Number(prod.price) || 1,
                    mrp: Number(prod.mrp) || Number(prod.price) || 1,
                    stock: 0,
                    unit: prod.unit || "1 Unit",
                    rating: Number(prod.rating) || 4.8,
                    returnPolicy: prod.returnPolicy || "both",
                    returnWindowDays: Number(prod.returnWindowDays ?? 7),
                    description: prod.description || prod.name,
                    images: imgs,
                    isDeleted: true
                });

                if (res.ok) {
                    await fetchProducts();
                    if (onDataMutated) onDataMutated();
                } else {
                    alert(res.data?.message || "Failed to remove product.");
                }
            }
        } catch {
            alert("Server error deleting product.");
        } finally {
            setDeletingId("");
        }
    };

    return (
        <div className="ap-page-stack">
            <div className="ap-toolbar-card">
                <div className="ap-filter-pills">
                    {[                        { id: "all", label: `All (${combinedProducts.length})` },                        { id: "fertilizer", label: "Agri-Care" },                        { id: "kirana", label: "Kirana" },                        { id: "beauty", label: "Beauty" }                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            className={`ap-pill-btn ${sectionFilter === tab.id ? "active" : ""}`}
                            onClick={() => setSectionFilter(tab.id)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="ap-toolbar-right">
                    <div className="ap-search-box">
                        <Search size={15} />
                        <input
                            type="text"
                            placeholder="Search products..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <button type="button" className="ap-add-btn" onClick={openCreateModal}>
                        <Plus size={16} />
                        <span>Add New Product</span>
                    </button>
                </div>
            </div>

            {isLoading ? (
                <div className="ap-products-grid">
                    {[1, 2, 3, 4].map((n) => (
                        <div
                            key={n}
                            className="skeleton-box"
                            style={{ height: "230px", borderRadius: "18px" }}
                        />
                    ))}
                </div>
            ) : (
                <div className="ap-products-grid">
                    {filteredProducts.map((prod) => {
                        const isDeletingThis = deletingId === prod.id;
                        return (
                            <article key={prod.id} className="ap-product-card">
                                <div className="ap-card-top">
                                    <span className={`ap-source-tag ${prod.source.toLowerCase()}`}>
                                        {prod.source}
                                    </span>
                                    <span className="ap-img-count">
                                        <ImageIcon size={12} /> {prod.images?.length || 1} pics
                                    </span>
                                </div>

                                <div className="ap-card-main">
                                    <img src={prod.image} alt={prod.name} className="ap-thumb" />
                                    <div className="ap-info">
                                        <small className="ap-cat">{prod.category}</small>
                                        <h4>{prod.name}</h4>
                                        <div className="ap-price-row">
                                            <strong>₹{prod.price}</strong>
                                            {prod.mrp > prod.price && <del>₹{prod.mrp}</del>}
                                            <span>· {prod.unit}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="ap-policy-strip">
                                    <span>
                                        <RefreshCw size={12} />{" "}
                                        {prod.returnPolicy === "exchange"
                                            ? "Exchange Only"
                                            : prod.returnPolicy === "return"
                                            ? "Return Only"
                                            : "Return & Exchange"}{" "}
                                        ({prod.returnWindowDays ?? 7}d)
                                    </span>
                                    <strong>Stock: {prod.stock}</strong>
                                </div>

                                <div className="ap-card-actions">
                                    <button
                                        type="button"
                                        className="ap-btn-edit"
                                        onClick={() => openEditModal(prod)}
                                        disabled={isDeletingThis}
                                    >
                                        <Edit3 size={14} /> Edit Details
                                    </button>
                                    <button
                                        type="button"
                                        className="ap-btn-delete-card"
                                        onClick={() => handleDeleteProduct(prod)}
                                        disabled={isDeletingThis}
                                        title={`Delete ${prod.name}`}
                                    >
                                        {isDeletingThis ? (
                                            <Loader2 size={14} className="adm-spin" />
                                        ) : (
                                            <Trash2 size={14} />
                                        )}
                                        <span>{isDeletingThis ? "Deleting..." : "Delete"}</span>
                                    </button>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {isFormOpen && (
                <div
                    className="ap-modal-backdrop"
                    onClick={() => !isSaving && setIsFormOpen(false)}
                >
                    <div className="ap-modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="ap-modal-head">
                            <div>
                                <h3>{editingProductId ? "Edit Product" : "Add New Product"}</h3>
                                <span>Minimum 3 images required · Unlimited max photos</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsFormOpen(false)}
                                disabled={isSaving}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveProduct} className="ap-modal-form">
                            {formError && (
                                <div className="ap-error-banner">
                                    <AlertCircle size={15} />
                                    <span>{formError}</span>
                                </div>
                            )}

                            <div className="ap-field">
                                <label>
                                    Product Images ({form.images.length} added ·{" "}
                                    {form.images.length >= 3
                                        ? "Ready!"
                                        : `${3 - form.images.length} more needed`}
                                    )
                                </label>

                                <div className="ap-upload-row">
                                    <label className="ap-upload-btn">
                                        {isUploadingImg ? (
                                            <>
                                                <Loader2 size={15} className="adm-spin" /> Uploading...
                                            </>
                                        ) : (
                                            <>
                                                <Upload size={15} /> Upload Photos
                                            </>
                                        )}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            hidden
                                            disabled={isUploadingImg || isSaving}
                                            onChange={handleFileUpload}
                                        />
                                    </label>

                                    <div className="ap-url-input-group">
                                        <input
                                            type="url"
                                            placeholder="Or paste image URL..."
                                            value={urlInput}
                                            onChange={(e) => setUrlInput(e.target.value)}
                                            disabled={isSaving}
                                        />
                                        <button
                                            type="button"
                                            onClick={handleAddImageUrl}
                                            disabled={isSaving}
                                        >
                                            Add
                                        </button>
                                    </div>
                                </div>

                                {form.images.length > 0 && (
                                    <div className="ap-preview-strip">
                                        {form.images.map((src, idx) => (
                                            <div key={idx} className="ap-preview-tile">
                                                <img src={src} alt={`Preview ${idx + 1}`} />
                                                <span className="ap-img-num">
                                                    {idx === 0 ? "Cover" : `#${idx + 1}`}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveImage(idx)}
                                                >
                                                    <X size={12} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="ap-duo-row">
                                <div className="ap-field">
                                    <label>Department</label>
                                    <select
                                        value={form.section}
                                        onChange={(e) =>
                                            setForm({ ...form, section: e.target.value })
                                        }
                                    >
                                        <option value="fertilizer">Agri-Care & Fertilizers</option>
                                        <option value="kirana">Kirana & General Store</option>
                                        <option value="beauty">Beauty & Personal Care</option>
                                    </select>
                                </div>
                                <div className="ap-field">
                                    <label>Sub-Category</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Macro Nutrients"
                                        value={form.category}
                                        onChange={(e) =>
                                            setForm({ ...form, category: e.target.value })
                                        }
                                        required
                                    />
                                </div>
                            </div>

                            <div className="ap-field">
                                <label>Product Title</label>
                                <input
                                    type="text"
                                    placeholder="e.g. IFFCO Nano Urea Liquid"
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    required
                                />
                            </div>

                            <div className="ap-trio-row">
                                <div className="ap-field">
                                    <label>Sale Price (₹)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={form.price}
                                        onChange={(e) => setForm({ ...form, price: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="ap-field">
                                    <label>MRP (₹)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={form.mrp}
                                        onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                                        required
                                    />
                                </div>
                                <div className="ap-field">
                                    <label>Package Unit</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. 500 ml"
                                        value={form.unit}
                                        onChange={(e) => setForm({ ...form, unit: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="ap-trio-row">
                                <div className="ap-field">
                                    <label>Return / Exchange Policy</label>
                                    <select
                                        value={form.returnPolicy}
                                        onChange={(e) =>
                                            setForm({ ...form, returnPolicy: e.target.value })
                                        }
                                    >
                                        <option value="both">Return & Exchange</option>
                                        <option value="exchange">Exchange Only</option>
                                        <option value="return">Return Only</option>
                                    </select>
                                </div>
                                <div className="ap-field">
                                    <label>Policy Window (Days)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        max="60"
                                        value={form.returnWindowDays}
                                        onChange={(e) =>
                                            setForm({ ...form, returnWindowDays: e.target.value })
                                        }
                                        required
                                    />
                                </div>
                                <div className="ap-field">
                                    <label>Stock Qty</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={form.stock}
                                        onChange={(e) => setForm({ ...form, stock: e.target.value })}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="ap-field">
                                <label>Product Description</label>
                                <textarea
                                    rows="2"
                                    placeholder="Describe ingredients, usage, and highlights..."
                                    value={form.description}
                                    onChange={(e) =>
                                        setForm({ ...form, description: e.target.value })
                                    }
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                className="ap-submit-btn"
                                disabled={isSaving || isUploadingImg || form.images.length < 3}
                            >
                                <CheckCircle2 size={16} />
                                <span>
                                    {isSaving
                                        ? "Saving Product..."
                                        : editingProductId
                                        ? "Save Product Changes"
                                        : "Publish Product to Store"}
                                </span>
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}