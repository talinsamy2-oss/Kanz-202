import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  BusinessInvoice,
  ProductItem,
  WalletProvider,
} from '../../types/platform';
import {
  calculateBusinessInvoiceTotals,
  generateOperationId,
  resolveProductUnit,
} from '../../utils/businessEngine';
import { WALLET_LABELS, formatYER } from '../../utils/commissionEngine';
import { normalizeBarcode } from '../../utils/catalogBarcode';
import { buildBusinessInvoicePdfSpec, type PdfDocumentSpec } from '../../utils/pdfExport';
import { BarcodeCameraModal } from '../BarcodeCameraModal';
import { DocumentExportModal } from './DocumentExportModal';
import type { BusinessCommonProps } from './businessTypes';

interface PosCartLine {
  product: ProductItem;
  unitName: string;
  conversionFactor: number;
  qty: number;
  unitPrice: number;
  discount: number;
}

export const PosSalePanel: React.FC<BusinessCommonProps> = ({
  workspace,
  isOnline,
  onRefresh,
  onApiRequest,
  onQueueOffline,
  onSuccessToast,
  onErrorToast,
}) => {
  const { store, products, contacts } = workspace;
  const settings = store.businessSettings;
  const allowNegative = Boolean(settings?.allowNegativeStock);

  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [contactId, setContactId] = useState('');
  const [customerName, setCustomerName] = useState('عميل نقدي');
  const [customerPhone, setCustomerPhone] = useState('');
  const [invoiceDiscountInput, setInvoiceDiscountInput] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<WalletProvider>('cod');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<BusinessInvoice | null>(null);
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);

  const physicalProducts = useMemo(
    () => products.filter((p) => !p.isService),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return physicalProducts.slice(0, 24);
    return physicalProducts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
    );
  }, [physicalProducts, searchQuery]);

  const customers = useMemo(
    () =>
      contacts.filter(
        (c) => c.active && (c.contactType === 'customer' || c.contactType === 'both')
      ),
    [contacts]
  );

  const addProductToCart = (product: ProductItem, unitNameOverride?: string) => {
    const unitInfo = resolveProductUnit(product, unitNameOverride || product.baseUnit);
    const available = Math.round(product.stockQty ?? 0);

    setCart((prev) => {
      const idx = prev.findIndex(
        (l) => l.product.id === product.id && l.unitName === unitInfo.unitName
      );
      if (idx !== -1) {
        const next = [...prev];
        const newQty = next[idx].qty + 1;
        if (
          product.trackInventory !== false &&
          !allowNegative &&
          newQty * unitInfo.factorToBase > available
        ) {
          onErrorToast(`المخزون المتاح من (${product.title}) هو ${available} ${product.baseUnit || 'قطعة'} فقط.`);
          return prev;
        }
        next[idx] = { ...next[idx], qty: newQty };
        return next;
      }
      if (
        product.trackInventory !== false &&
        !allowNegative &&
        unitInfo.factorToBase > available
      ) {
        onErrorToast(`المخزون المتاح من (${product.title}) لا يكفي لوحدة (${unitInfo.unitName}).`);
        return prev;
      }
      return [
        ...prev,
        {
          product,
          unitName: unitInfo.unitName,
          conversionFactor: unitInfo.factorToBase,
          qty: 1,
          unitPrice: unitInfo.salePrice,
          discount: 0,
        },
      ];
    });
  };

  const handleBarcodeLookup = (rawCode: string) => {
    const clean = normalizeBarcode(rawCode);
    if (!clean) return;
    const direct = physicalProducts.find(
      (p) =>
        normalizeBarcode(p.barcode) === clean ||
        (p.unitConversions || []).some((u) => normalizeBarcode(u.barcode) === clean)
    );
    if (!direct) {
      onErrorToast(`لم يُعثر على صنف في مخزون المتجر بالباركود (${clean}).`);
      return;
    }
    const matchedConv = (direct.unitConversions || []).find(
      (u) => normalizeBarcode(u.barcode) === clean
    );
    addProductToCart(direct, matchedConv?.unitName);
    setBarcodeInput('');
    onSuccessToast(`تمت إضافة ${direct.title} (${matchedConv?.unitName || direct.baseUnit || 'قطعة'}) للسلة.`);
  };

  const changeLineUnit = (index: number, nextUnitName: string) => {
    setCart((prev) => {
      const next = [...prev];
      const line = next[index];
      if (!line) return prev;
      const unitInfo = resolveProductUnit(line.product, nextUnitName);
      next[index] = {
        ...line,
        unitName: unitInfo.unitName,
        conversionFactor: unitInfo.factorToBase,
        unitPrice: unitInfo.salePrice,
      };
      return next;
    });
  };

  const totals = useMemo(() => {
    return calculateBusinessInvoiceTotals({
      items: cart.map((l) => ({
        productId: l.product.id,
        title: l.product.title,
        unitName: l.unitName,
        conversionFactor: l.conversionFactor,
        qty: l.qty,
        unitPrice: l.unitPrice,
        discount: l.discount,
      })),
      invoiceDiscount: Math.max(0, Math.round(Number(invoiceDiscountInput) || 0)),
      taxRateBps: settings?.taxRateBps ?? 0,
      extraFee: settings?.defaultInvoiceFee ?? 0,
      paidAmount:
        paidAmountInput.trim() === ''
          ? Number.MAX_SAFE_INTEGER
          : Number(paidAmountInput) || 0,
    });
  }, [cart, settings, paidAmountInput, invoiceDiscountInput]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      onErrorToast('أضف صنفاً واحداً على الأقل لإتمام البيع.');
      return;
    }

    const opId = generateOperationId('pos');
    const selectedCustomer = customers.find((c) => c.id === contactId);
    const resolvedPaid =
      paidAmountInput.trim() === '' ? totals.grandTotal : Math.max(0, Math.round(Number(paidAmountInput) || 0));
    const cleanInvoiceDiscount = Math.max(0, Math.round(Number(invoiceDiscountInput) || 0));

    const payload = {
      invoiceType: 'sale',
      contactId: contactId || undefined,
      contactName:
        selectedCustomer?.name || customerName.trim() || 'عميل نقدي',
      contactPhone:
        selectedCustomer?.phone || customerPhone.trim() || undefined,
      items: cart.map((l) => ({
        productId: l.product.id,
        unitName: l.unitName,
        qty: l.qty,
        discount: l.discount,
      })),
      invoiceDiscount: cleanInvoiceDiscount,
      paidAmount: resolvedPaid,
      paymentMethod,
      operationId: opId,
      notes: 'بيع سريع عبر نقطة البيع (POS)',
    };

    if (!isOnline) {
      onQueueOffline(
        store.id,
        'pos_sale',
        `/api/business/${store.id}/invoices`,
        payload,
        `بيع POS بقيمة ${formatYER(totals.grandTotal)}`
      );
      setCart([]);
      setPaidAmountInput('');
      setInvoiceDiscountInput('0');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onApiRequest<{ invoice: BusinessInvoice }>(
        `/api/business/${store.id}/invoices`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setLastReceipt(res.invoice);
      setCart([]);
      setPaidAmountInput('');
      setInvoiceDiscountInput('0');
      setCustomerPhone('');
      onSuccessToast(`تم إصدار فاتورة البيع ${res.invoice.invoiceNumber} بنجاح.`);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إتمام عملية البيع.';
      if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
        onQueueOffline(
          store.id,
          'pos_sale',
          `/api/business/${store.id}/invoices`,
          payload,
          `بيع POS بقيمة ${formatYER(totals.grandTotal)}`
        );
        setCart([]);
      } else {
        onErrorToast(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left/Main column: Barcode scan + product picker */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <ScanBarcode className="w-5 h-5 text-[#0E7C5B]" />
              <span>نقطة البيع بالباركود (POS)</span>
            </h2>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="min-h-[44px] px-4 py-2 bg-[#0E7C5B] text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-[#0B6449] flex items-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>مسح بالكاميرا</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleBarcodeLookup(barcodeInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="امسح أو أدخل رقم الباركود واضغط Enter..."
                aria-label="إدخال الباركود"
                className="flex-1 min-h-[44px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6] focus:outline-none focus:border-[#0E7C5B]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 bg-[#121619] text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                إضافة
              </button>
            </form>

            <div className="relative">
              <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم أو SKU..."
                aria-label="بحث عن صنف"
                className="w-full min-h-[44px] pr-9 pl-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6] focus:outline-none focus:border-[#0E7C5B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto pt-1">
            {filteredProducts.length === 0 ? (
              <div className="sm:col-span-2 text-center py-8 text-sm text-[#6B7280]">
                لا توجد أصناف مطابقة للبحث في مخزون المتجر.
              </div>
            ) : (
              filteredProducts.map((product) => {
                const qty = Math.round(product.stockQty ?? 0);
                const outOfStock =
                  product.trackInventory !== false && !allowNegative && qty <= 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addProductToCart(product)}
                    className={`text-right p-3 rounded-xl border transition-colors min-h-[76px] flex flex-col justify-between gap-1.5 cursor-pointer ${
                      outOfStock
                        ? 'bg-[#F3F4F6] border-[#E5E7EB] opacity-60 cursor-not-allowed'
                        : 'bg-[#FAF9F6] border-[#E2DFD7] hover:border-[#0E7C5B] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <span className="text-sm font-bold text-[#121619] line-clamp-1">
                        {product.title}
                      </span>
                      <span className="text-xs font-bold font-mono-num text-[#0E7C5B] shrink-0">
                        {formatYER(product.price)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#4B5563] w-full">
                      <span className="font-mono-num">
                        المتاح: {qty} {product.baseUnit || product.unitLabel}
                      </span>
                      {product.barcode && (
                        <span className="font-mono-num text-[11px] text-[#6B7280]">
                          {product.barcode}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right column: Active POS Cart + Checkout */}
      <div className="lg:col-span-5 space-y-4">
        <form
          onSubmit={handleCheckout}
          className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#121619] flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-[#0E7C5B]" />
              <span>سلة البيع الفوري</span>
            </h3>
            <span className="text-xs text-[#4B5563] font-mono-num">
              {cart.length} أصناف
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280] border border-dashed border-[#D1CEC5] rounded-xl">
              اختر صنفاً أو امسح الباركود لبدء فاتورة البيع السريع.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[280px] overflow-y-auto">
              {cart.map((line, index) => {
                const availableUnits = [
                  {
                    unitName: line.product.baseUnit || line.product.unitLabel || 'قطعة',
                    factorToBase: 1,
                  },
                  ...(line.product.unitConversions || []),
                ];
                return (
                  <div
                    key={`${line.product.id}-${line.unitName}`}
                    className="p-3 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#121619]">
                          {line.product.title}
                        </div>
                        <div className="text-xs text-[#4B5563] font-mono-num">
                          سعر الوحدة: {formatYER(line.unitPrice)} · معامل {line.conversionFactor}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) => prev.filter((_, i) => i !== index))
                        }
                        aria-label={`حذف ${line.product.title}`}
                        className="p-2 text-[#B91C1C] hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        value={line.unitName}
                        onChange={(e) => changeLineUnit(index, e.target.value)}
                        aria-label="وحدة البيع"
                        className="min-h-[40px] px-2.5 py-1 text-xs border border-[#D1CEC5] rounded-lg bg-white"
                      >
                        {availableUnits.map((u) => (
                          <option key={u.unitName} value={u.unitName}>
                            {u.unitName} (×{u.factorToBase})
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((item, i) =>
                                i === index
                                  ? { ...item, qty: Math.max(1, item.qty - 1) }
                                  : item
                              )
                            )
                          }
                          aria-label="إنقاص الكمية"
                          className="w-9 h-9 flex items-center justify-center border border-[#D1CEC5] bg-white rounded-lg cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold font-mono-num">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextQty = line.qty + 1;
                            const avail = Math.round(line.product.stockQty ?? 0);
                            if (
                              line.product.trackInventory !== false &&
                              !allowNegative &&
                              nextQty * line.conversionFactor > avail
                            ) {
                              onErrorToast(`الرصيد المتاح (${avail}) لا يكفي للزيادة.`);
                              return;
                            }
                            setCart((prev) =>
                              prev.map((item, i) =>
                                i === index ? { ...item, qty: nextQty } : item
                              )
                            );
                          }}
                          aria-label="زيادة الكمية"
                          className="w-9 h-9 flex items-center justify-center border border-[#D1CEC5] bg-white rounded-lg cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-[#E2DFD7] pt-4 space-y-4">
            <div>
              <label
                htmlFor="pos-customer-select"
                className="block text-xs font-semibold text-[#4B5563] mb-1.5"
              >
                العميل (اختياري)
              </label>
              <select
                id="pos-customer-select"
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
              >
                <option value="">عميل نقدي عابر</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            {!contactId && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="pos-customer-name"
                    className="block text-xs font-semibold text-[#4B5563] mb-1.5"
                  >
                    اسم المشتري
                  </label>
                  <input
                    id="pos-customer-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="عميل نقدي"
                    className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pos-customer-phone"
                    className="block text-xs font-semibold text-[#4B5563] mb-1.5"
                  >
                    واتساب / هاتف (اختياري)
                  </label>
                  <input
                    id="pos-customer-phone"
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="77xxxxxxx"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-[#E2DFD7] pt-4 space-y-3.5">
            <div>
              <label
                htmlFor="pos-payment-method"
                className="block text-xs font-semibold text-[#4B5563] mb-1.5"
              >
                طريقة الدفع
              </label>
              <select
                id="pos-payment-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as WalletProvider)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
              >
                <option value="cod">نقداً بالصندوق</option>
                <option value="jaib">{WALLET_LABELS.jaib}</option>
                <option value="onecash">{WALLET_LABELS.onecash}</option>
                <option value="jawali">{WALLET_LABELS.jawali}</option>
                <option value="floosak">{WALLET_LABELS.floosak}</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="pos-invoice-discount"
                  className="block text-xs font-semibold text-[#4B5563] mb-1.5"
                >
                  خصم الفاتورة (ر.ي)
                </label>
                <input
                  id="pos-invoice-discount"
                  type="number"
                  min={0}
                  value={invoiceDiscountInput}
                  onChange={(e) => setInvoiceDiscountInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                />
              </div>
              <div>
                <label
                  htmlFor="pos-paid-amount"
                  className="block text-xs font-semibold text-[#4B5563] mb-1.5"
                >
                  المدفوع (فارغ = كامل)
                </label>
                <input
                  id="pos-paid-amount"
                  type="number"
                  min={0}
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  placeholder={String(totals.grandTotal)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-num border border-[#D1CEC5] rounded-xl bg-[#FAF9F6]"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-[#E2DFD7] pt-3.5 space-y-1.5 text-xs text-[#4B5563]">
            <div className="flex justify-between">
              <span>المجموع الفرعي:</span>
              <span className="font-mono-num">{formatYER(totals.subtotal)}</span>
            </div>
            {totals.discountTotal > 0 && (
              <div className="flex justify-between text-[#B91C1C]">
                <span>إجمالي الخصم:</span>
                <span className="font-mono-num">- {formatYER(totals.discountTotal)}</span>
              </div>
            )}
            {totals.taxAmount > 0 && (
              <div className="flex justify-between">
                <span>الضريبة ({(totals.taxRateBps / 100).toFixed(2)}%):</span>
                <span className="font-mono-num">{formatYER(totals.taxAmount)}</span>
              </div>
            )}
            {totals.extraFee > 0 && (
              <div className="flex justify-between">
                <span>رسوم إضافية:</span>
                <span className="font-mono-num">{formatYER(totals.extraFee)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-[#121619] pt-1">
              <span>الإجمالي النهائي:</span>
              <span className="font-mono-num text-[#0E7C5B]">
                {formatYER(totals.grandTotal)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || cart.length === 0}
            className="w-full min-h-[48px] px-5 py-3 bg-[#0E7C5B] text-white text-sm font-bold rounded-xl hover:bg-[#0B6449] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            {!isOnline ? <WifiOff className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>
              {submitting
                ? 'جاري تسجيل الفاتورة...'
                : !isOnline
                  ? 'حفظ الفاتورة في طابور عدم الاتصال'
                  : 'اعتماد البيع وإصدار الفاتورة'}
            </span>
          </button>
        </form>

        {lastReceipt && (
          <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-[#065F46]">
                تم إصدار الفاتورة {lastReceipt.invoiceNumber}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setExportSpec(buildBusinessInvoicePdfSpec(lastReceipt, store))
                  }
                  className="min-h-[38px] px-3 py-1.5 bg-[#0E7C5B] text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF / طباعة / واتساب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLastReceipt(null)}
                  aria-label="إغلاق الإيصال"
                  className="p-1.5 text-[#065F46] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="text-xs text-[#047857] font-mono-num">
              الإجمالي: {formatYER(lastReceipt.grandTotal)} · المدفوع: {formatYER(lastReceipt.paidAmount)} · المتبقي: {formatYER(lastReceipt.dueAmount)}
            </div>
          </div>
        )}
      </div>

      <BarcodeCameraModal
        isOpen={scannerOpen}
        continuous={true}
        modalTitle="مسح باركود الأصناف للبيع السريع"
        modalSubtitle="امسح أكثر من منتج تباعاً بكاميرا الهاتف لإضافتها فوراً إلى السلة"
        onClose={() => setScannerOpen(false)}
        barcodeCatalog={products.map((p) => ({
          barcode: p.barcode || `PRD-${p.id}`,
          title: p.title,
          description: p.description || '',
          defaultPrice: p.price,
          unitLabel: p.baseUnit || p.unitLabel || 'قطعة',
          category: p.category || 'عام',
          updatedAt: new Date().toISOString(),
          image: p.image || '/icon.svg',
        }))}
        onBarcodeDetected={(code: string) => {
          handleBarcodeLookup(code);
        }}
      />

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />
    </div>
  );
};
