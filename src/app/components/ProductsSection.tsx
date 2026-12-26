import { useMemo, useState, useRef } from "react";
import { Plus, Pencil, Trash2, X, Check, Package, ChevronUp, ChevronDown, Search, Upload, ImageIcon } from "lucide-react";
import { useLanguage } from "../i18n/LanguageContext";
import { uploadProductImage } from "../../lib/api";
import { viewCatalog, type SortKey } from "../../lib/catalog";
import type { PublicExchange } from "../../lib/pricing";
import { compressImageForUpload, optimizeProductImageUrl, validateImageFile } from "../../lib/images";
import { ProductCard } from "./ProductCard";

export type Category = "mate" | "bombilla" | "gourd" | "other";

export const PRODUCT_CATEGORIES = ["mate", "bombilla", "gourd", "other"] as const;
export const FILTER_OPTIONS = ["all", ...PRODUCT_CATEGORIES] as const;

export interface Product {
  id: string;
  name: string;
  description: string;
  nameAr?: string;
  descriptionAr?: string;
  image_url?: string;
  price: number;
  category: Category;
  sold_out?: boolean;
}

interface ProductsSectionProps {
  products: Product[];
  exchange: PublicExchange | null;
  isLoading: boolean;
  onAdd: (p: Omit<Product, "id">) => Promise<void>;
  onEdit: (p: Product) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onReorder: (order: string[]) => Promise<void>;
  cartQty: (productId: string) => number;
  onSetQty: (productId: string, qty: number) => void;
  onOpenProduct: (product: Product) => void;
  isAdmin: boolean;
}

const EMPTY_FORM = { name: "", description: "", price: 0, category: "mate" as Category, image_url: "", sold_out: false };

export function ProductsSection({ products, exchange, isLoading, onAdd, onEdit, onDelete, onReorder, cartQty, onSetQty, onOpenProduct, isAdmin }: ProductsSectionProps) {
  const [filter, setFilter] = useState<Category | "all">("all");
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<Omit<Product, "id">>(EMPTY_FORM);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [togglingSoldOut, setTogglingSoldOut] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("default");
  const [inStockOnly, setInStockOnly] = useState(false);
  const { t, isRTL } = useLanguage();
  const fontFamily = isRTL ? "'Cairo', sans-serif" : "'Lato', sans-serif";
  const serifFamily = isRTL ? "'Cairo', sans-serif" : "'Playfair Display', serif";

  const categoryLabels = t.products.categories;

  // The admin keeps the saved order, because the up and down arrows change it.
  const filtered = useMemo(
    () =>
      isAdmin
        ? products.filter((p) => filter === "all" || p.category === filter)
        : viewCatalog(products, { category: filter, query, sort, inStockOnly }),
    [products, isAdmin, filter, query, sort, inStockOnly]
  );
  const inStockCount = products.filter((p) => !p.sold_out).length;

  const openAdd = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setIsUploadingImage(false);
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setForm({ 
      name: p.name, 
      description: p.description, 
      nameAr: p.nameAr || "", 
      descriptionAr: p.descriptionAr || "", 
      image_url: p.image_url || "",
      price: p.price, 
      category: p.category,
      sold_out: p.sold_out ?? false,
    });
    setShowForm(true);
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      window.alert(`${t.products.invalidImage}: ${validationError}`);
      e.target.value = "";
      return;
    }

    setIsUploadingImage(true);
    try {
      const compressed = await compressImageForUpload(file);
      const url = await uploadProductImage(compressed);
      setForm((prev) => ({ ...prev, image_url: url }));
    } catch {
      window.alert(t.products.uploadFailed);
    } finally {
      setIsUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || form.price <= 0 || isSaving) return;
    setIsSaving(true);
    try {
      if (editingProduct) {
        await onEdit({ ...editingProduct, ...form });
      } else {
        await onAdd(form);
      }
      setShowForm(false);
      setForm(EMPTY_FORM);
      setEditingProduct(null);
    } catch {
      window.alert("Could not save product. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deleteConfirm !== id) {
      setDeleteConfirm(id);
      setTimeout(() => setDeleteConfirm(null), 3000);
      return;
    }
    try {
      await onDelete(id);
      setDeleteConfirm(null);
    } catch {
      window.alert("Could not delete product. Please try again.");
      setDeleteConfirm(null);
    }
  };

  const moveProduct = async (id: string, direction: "up" | "down") => {
    if (isReordering) return;
    const idx = filtered.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= filtered.length) return;

    const globalIds = products.map((p) => p.id);
    const posA = globalIds.indexOf(filtered[idx].id);
    const posB = globalIds.indexOf(filtered[swapIdx].id);
    [globalIds[posA], globalIds[posB]] = [globalIds[posB], globalIds[posA]];

    setIsReordering(true);
    try {
      await onReorder(globalIds);
    } catch {
      window.alert("Could not reorder products. Please try again.");
    } finally {
      setIsReordering(false);
    }
  };

  const toggleSoldOut = async (p: Product) => {
    if (togglingSoldOut === p.id) return;
    setTogglingSoldOut(p.id);
    try {
      await onEdit({ ...p, sold_out: !p.sold_out });
    } catch {
      window.alert("Could not update sold-out status. Please try again.");
    } finally {
      setTogglingSoldOut(null);
    }
  };

  return (
    <section
      id="products"
      style={{ backgroundColor: "#F4ECD8", fontFamily, padding: "80px 0" }}
    >
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <p style={{ color: "#B85C38", fontSize: "0.8rem", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: "4px" }}>
              {t.products.collection}
            </p>
            <h2 style={{ fontFamily: serifFamily, color: "#2C1A0E", fontSize: "2rem", fontWeight: 700 }}>
              {t.products.title}
            </h2>
            <p style={{ color: "#6B5340", fontSize: "0.85rem", marginTop: "4px" }}>
              {t.exchange.priceNote}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {FILTER_OPTIONS.map((cat) => (
              <button
                key={cat}
                onClick={() => setFilter(cat)}
                style={{
                  padding: "6px 16px",
                  borderRadius: "20px",
                  border: "1px solid",
                  borderColor: filter === cat ? "#2D5016" : "rgba(44,26,14,0.25)",
                  backgroundColor: filter === cat ? "#2D5016" : "transparent",
                  color: filter === cat ? "#F4ECD8" : "#6B5340",
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  transition: "all 0.2s",
                }}
              >
                {cat === "all" ? t.products.all : categoryLabels[cat]}
              </button>
            ))}
            {isAdmin && (
              <button
                onClick={openAdd}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "8px 18px",
                  backgroundColor: "#B85C38",
                  color: "#F4ECD8",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                  fontSize: "0.85rem",
                  fontWeight: 700,
                }}
              >
                <Plus size={15} /> {t.products.addProduct}
              </button>
            )}
          </div>
        </div>

        {!isAdmin && (
          <div className="mb-6 flex flex-wrap items-center gap-2 text-sm text-[#2C1A0E]">
            <label className="flex min-w-full flex-1 items-center gap-2 rounded-md border border-[#2C1A0E]/25 bg-white px-3 sm:min-w-0">
              <Search size={16} className="shrink-0 text-[#6B5340]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.products.search}
                aria-label={t.products.search}
                className="h-11 w-full min-w-0 bg-transparent text-base outline-none"
              />
            </label>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              aria-label={t.products.sort}
              className="h-11 min-w-0 flex-1 rounded-md border border-[#2C1A0E]/25 bg-white px-2 sm:flex-none"
            >
              <option value="default">{t.products.sortDefault}</option>
              <option value="price-asc">{t.products.sortLow}</option>
              <option value="price-desc">{t.products.sortHigh}</option>
            </select>
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-md border border-[#2C1A0E]/25 bg-white px-3 whitespace-nowrap">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="h-4 w-4 accent-[#2D5016]"
              />
              {t.products.inStockOnly} ({inStockCount})
            </label>
          </div>
        )}

        {isLoading ? (
          <div role="status" aria-label={t.products.loading} className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="animate-pulse" style={{ height: "300px", borderRadius: "8px", backgroundColor: "#EDE0C4" }} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <Package size={40} style={{ color: "#D4C5A0", margin: "0 auto 12px" }} />
            <p style={{ color: "#6B5340" }}>
              {products.length === 0 ? t.products.noProducts : t.products.noMatch} {isAdmin ? t.products.addFirst : ""}
            </p>
          </div>
        ) : (
          <div className={`grid gap-3 sm:gap-6 lg:grid-cols-3 ${isAdmin ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2"}`}>
            {filtered.map((p, index) => (
              <ProductCard
                key={p.id}
                product={p}
                exchange={exchange}
                cartQty={cartQty(p.id)}
                onSetQty={onSetQty}
                onOpen={onOpenProduct}
                isAdmin={isAdmin}
                onToggleSoldOut={() => toggleSoldOut(p)}
                isToggling={togglingSoldOut === p.id}
              >
                {isAdmin && (
                  <div className="flex flex-wrap gap-2 mt-4 pt-3" style={{ borderTop: "1px solid rgba(44,26,14,0.1)" }}>
                    <button
                      onClick={() => moveProduct(p.id, "up")}
                      disabled={index === 0 || isReordering}
                      aria-label={t.products.moveUp}
                      title={t.products.moveUp}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "5px 8px",
                        border: "1px solid rgba(44,26,14,0.25)",
                        borderRadius: "4px",
                        backgroundColor: "transparent",
                        color: index === 0 ? "#D4C5A0" : "#6B5340",
                        cursor: index === 0 || isReordering ? "not-allowed" : "pointer",
                        opacity: index === 0 || isReordering ? 0.5 : 1,
                      }}
                    >
                      <ChevronUp size={15} />
                    </button>
                    <button
                      onClick={() => moveProduct(p.id, "down")}
                      disabled={index === filtered.length - 1 || isReordering}
                      aria-label={t.products.moveDown}
                      title={t.products.moveDown}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "5px 8px",
                        border: "1px solid rgba(44,26,14,0.25)",
                        borderRadius: "4px",
                        backgroundColor: "transparent",
                        color: index === filtered.length - 1 ? "#D4C5A0" : "#6B5340",
                        cursor: index === filtered.length - 1 || isReordering ? "not-allowed" : "pointer",
                        opacity: index === filtered.length - 1 || isReordering ? 0.5 : 1,
                      }}
                    >
                      <ChevronDown size={15} />
                    </button>
                    <button
                      onClick={() => openEdit(p)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "5px 12px",
                        border: "1px solid rgba(44,26,14,0.25)",
                        borderRadius: "4px",
                        backgroundColor: "transparent",
                        color: "#6B5340",
                        fontSize: "0.8rem",
                        cursor: "pointer",
                      }}
                    >
                      <Pencil size={13} /> {t.products.edit}
                    </button>
                    <button
                      onClick={() => handleDelete(p.id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "5px 12px",
                        border: `1px solid ${deleteConfirm === p.id ? "#c0392b" : "rgba(192,57,43,0.3)"}`,
                        borderRadius: "4px",
                        backgroundColor: deleteConfirm === p.id ? "#c0392b" : "transparent",
                        color: deleteConfirm === p.id ? "#F4ECD8" : "#c0392b",
                        fontSize: "0.8rem",
                        cursor: "pointer",
                        transition: "all 0.2s",
                      }}
                    >
                      {deleteConfirm === p.id ? <><Check size={13} /> {t.products.confirm}</> : <><Trash2 size={13} /> {t.products.delete}</>}
                    </button>
                  </div>
                )}
              </ProductCard>
            ))}
          </div>
        )}
      </div>

      {showForm && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(44,26,14,0.55)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
          }}
          onClick={(e) => e.target === e.currentTarget && setShowForm(false)}
        >
          <div
            style={{
              backgroundColor: "#F4ECD8",
              borderRadius: "10px",
              padding: "24px 32px",
              width: "100%",
              maxWidth: "500px",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 60px rgba(44, 26, 14, 0.35)",
              boxSizing: "border-box"
            }}
          >
            <div className="flex items-center justify-between mb-4 flex-shrink-0">
              <h3
                style={{
                  fontFamily: serifFamily,
                  fontSize: "1.3rem",
                  color: "#2C1A0E",
                  fontWeight: 700,
                }}
              >
                {editingProduct ? t.products.editProduct : t.products.addProduct}
              </h3>
              <button onClick={() => setShowForm(false)} style={{ color: "#6B5340", cursor: "pointer" }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ overflowY: "auto", flex: 1, paddingRight: "8px" }} className="flex flex-col gap-4 pr-1">
              <div>
                <label style={{ display: "block", color: "#2C1A0E", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 600 }}>
                  {t.products.category}
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as Category })}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    border: "1px solid rgba(44,26,14,0.25)",
                    borderRadius: "4px",
                    backgroundColor: "#EDE0C4",
                    color: "#2C1A0E",
                    fontSize: "0.9rem",
                  }}
                >
                  <option value="mate">{categoryLabels.mate}</option>
                  <option value="bombilla">{categoryLabels.bombilla}</option>
                  <option value="gourd">{categoryLabels.gourd}</option>
                  <option value="other">{categoryLabels.other}</option>
                </select>
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                {/* English Product Name Column */}
                <div style={{ flex: 1 }}>
                  <label style={{ display: "block", color: "#2C1A0E", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 700 }}>
                    {t.products.productName} *
                  </label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder={t.products.productNamePlaceholder}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      border: "1px solid rgba(44,26,14,0.25)",
                      borderRadius: "4px",
                      backgroundColor: "#EDE0C4",
                      color: "#2C1A0E",
                      fontSize: "0.9rem",
                      boxSizing: "border-box"
                    }}
                  />
                </div>

                {/* Arabic Product Name Column */}
                <div style={{ flex: 1 }}>
                  <label style={{ display: "block", color: "#2C1A0E", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 700 }}>
                    اسم المنتج (AR)
                  </label>
                  <input
                    type="text"
                    value={form.nameAr || ''}
                    onChange={(e) => setForm({ ...form, nameAr: e.target.value })}
                    placeholder="...أدخل اسم المنتج باللغة العربية"
                    dir="rtl"
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      border: "1px solid rgba(44,26,14,0.25)",
                      borderRadius: "4px",
                      backgroundColor: "#EDE0C4",
                      color: "#2C1A0E",
                      fontSize: "0.9rem",
                      boxSizing: "border-box",
                      textAlign: "right"
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", color: "#2C1A0E", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 600 }}>
                  {t.products.description}
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder={t.products.descriptionPlaceholder}
                  rows={3}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    border: "1px solid rgba(44,26,14,0.25)",
                    borderRadius: "4px",
                    backgroundColor: "#EDE0C4",
                    color: "#2C1A0E",
                    fontSize: "0.9rem",
                    resize: "vertical",
                    boxSizing: "border-box",
                    fontFamily,
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", color: "#2C1A0E", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 700 }}>
                  الوصف (AR)
                </label>
                <textarea
                  value={form.descriptionAr || ''}
                  onChange={(e) => setForm({ ...form, descriptionAr: e.target.value })}
                  placeholder="أدخل وصف المنتج باللغة العربية..."
                  rows={3}
                  dir="rtl"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    border: "1px solid rgba(44,26,14,0.25)",
                    borderRadius: "4px",
                    backgroundColor: "#EDE0C4",
                    color: "#2C1A0E",
                    fontSize: "0.9rem",
                    resize: "vertical",
                    boxSizing: "border-box",
                    fontFamily,
                    textAlign: "right"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", color: "#2C1A0E", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 600 }}>
                  {t.products.price}
                </label>
                <input
                  type="number"
                  step="any"
                  value={form.price || ""}
                  onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                  placeholder={t.products.pricePlaceholder}
                  min={0}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    border: "1px solid rgba(44,26,14,0.25)",
                    borderRadius: "4px",
                    backgroundColor: "#EDE0C4",
                    color: "#2C1A0E",
                    fontSize: "0.9rem",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", color: "#2C1A0E", fontSize: "0.85rem", marginBottom: "6px", fontWeight: 600 }}>
                  {t.products.productImage}
                </label>

                {form.image_url ? (
                  <div
                    style={{
                      position: "relative",
                      marginBottom: "12px",
                      borderRadius: "6px",
                      overflow: "hidden",
                      border: "1px solid rgba(44,26,14,0.15)",
                      backgroundColor: "#FFFFFF",
                      height: "140px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <img
                      src={optimizeProductImageUrl(form.image_url, 400)}
                      alt=""
                      style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                    />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, image_url: "" })}
                      style={{
                        position: "absolute",
                        top: "8px",
                        right: "8px",
                        backgroundColor: "#c0392b",
                        color: "#F4ECD8",
                        border: "none",
                        borderRadius: "4px",
                        padding: "4px 8px",
                        fontSize: "0.75rem",
                        cursor: "pointer",
                      }}
                    >
                      {t.products.removeImage}
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      marginBottom: "12px",
                      padding: "24px",
                      border: "2px dashed rgba(44,26,14,0.2)",
                      borderRadius: "6px",
                      textAlign: "center",
                      color: "#6B5340",
                      backgroundColor: "#EDE0C4",
                    }}
                  >
                    <ImageIcon size={28} style={{ margin: "0 auto 8px", opacity: 0.5 }} />
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleImageFileChange}
                  style={{ display: "none" }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingImage}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    width: "100%",
                    padding: "10px 12px",
                    marginBottom: "10px",
                    border: "1px solid rgba(44,26,14,0.25)",
                    borderRadius: "4px",
                    backgroundColor: isUploadingImage ? "#D4C5A0" : "#2D5016",
                    color: "#F4ECD8",
                    fontSize: "0.9rem",
                    fontWeight: 600,
                    cursor: isUploadingImage ? "not-allowed" : "pointer",
                  }}
                >
                  <Upload size={16} />
                  {isUploadingImage ? t.products.uploadingImage : t.products.uploadImage}
                </button>

                <p style={{ color: "#6B5340", fontSize: "0.78rem", marginBottom: "6px" }}>{t.products.orPasteUrl}</p>
                <input
                  type="text"
                  value={form.image_url || ""}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder={t.products.imageUrlPlaceholder}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    border: "1px solid rgba(44,26,14,0.25)",
                    borderRadius: "4px",
                    backgroundColor: "#EDE0C4",
                    color: "#2C1A0E",
                    fontSize: "0.9rem",
                    boxSizing: "border-box",
                    fontFamily,
                  }}
                />
              </div>
            </div>

            <div className="flex gap-3 mt-4 pt-3 flex-shrink-0" style={{ borderTop: "1px solid rgba(44, 26, 14, 0.12)" }}>
              <button
                onClick={() => setShowForm(false)}
                style={{
                  flex: 1,
                  padding: "10px",
                  border: "1px solid rgba(44,26,14,0.25)",
                  borderRadius: "4px",
                  backgroundColor: "transparent",
                  color: "#6B5340",
                  cursor: "pointer",
                  fontSize: "0.9rem",
                }}
              >
                {t.products.cancel}
              </button>
              <button
                onClick={handleSubmit}
                disabled={!form.name.trim() || form.price <= 0 || isSaving || isUploadingImage}
                style={{
                  flex: 2,
                  padding: "10px",
                  backgroundColor: form.name.trim() && form.price > 0 && !isUploadingImage ? "#2D5016" : "#D4C5A0",
                  color: "#F4ECD8",
                  border: "none",
                  borderRadius: "4px",
                  cursor: form.name.trim() && form.price > 0 && !isUploadingImage ? "pointer" : "not-allowed",
                  fontWeight: 700,
                  fontSize: "0.9rem",
                }}
              >
                {isSaving ? "…" : editingProduct ? t.products.saveChanges : t.products.addProduct}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
