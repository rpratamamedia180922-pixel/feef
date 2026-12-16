import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { formatIDR } from '../../lib/formatters';
import { resolvePosProductImage } from '../../lib/posImages';
import { FeedbackBanner, StatusIndicator } from '../../components/ui';
import { StatefulButton } from '../../components/ui/StatefulButton';
import type {
  OfflineQueuedOrderPayload,
  PosCatalogResponse,
  PosOrderChannel,
  PosOrderStatus,
  PosProduct,
  ReceiptRecord,
  SalesOrderDetail,
  SalesOrderSummary,
  UserRole,
} from '../../types/platform';
import {
  ArrowRight,
  Ban,
  Check,
  CreditCard,
  DollarSign,
  Landmark,
  Mail,
  MessageSquare,
  Minus,
  PauseCircle,
  Percent,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  ScanBarcode,
  Search,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Split,
  Trash2,
  UserPlus,
  Utensils,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';

export interface CartLine {
  uid: string;
  product: PosProduct;
  variant_id: number | null;
  variant_name: string;
  variant_price_delta_idr: number;
  qty: number;
  modifier_ids: number[];
  modifier_names: string[];
  modifier_unit_total_idr: number;
  override_price_idr: number | null;
  price_override_reason: string;
  item_discount_idr: number;
  special_instructions: string;
}

const CHANNELS: Array<{ code: PosOrderChannel; label: string }> = [
  { code: 'DINE_IN', label: 'Dine-In' },
  { code: 'TAKEAWAY', label: 'Takeaway' },
  { code: 'DELIVERY', label: 'Delivery' },
  { code: 'DRIVE_THRU', label: 'Drive-Thru' },
  { code: 'QR_ORDER', label: 'QR Order' },
  { code: 'THIRD_PARTY', label: 'Third-Party' },
];

const STATUS_STEPS: Array<{ key: PosOrderStatus; label: string }> = [
  { key: 'CREATED', label: 'Created' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY', label: 'Ready' },
  { key: 'COMPLETED', label: 'Completed' },
];

export function PosTerminalPanel({
  catalog,
  selectedOutletId,
  onSelectOutlet,
  activeRole,
  orders,
  offlineMode,
  onToggleOfflineMode,
  offlineQueueCount,
  onQueueOfflineOrder,
  onOpenSyncCenter,
  onOrderUpdated,
}: {
  catalog: PosCatalogResponse;
  selectedOutletId: number;
  onSelectOutlet: (id: number) => void;
  activeRole: UserRole;
  orders: SalesOrderSummary[];
  offlineMode: boolean;
  onToggleOfflineMode: () => void;
  offlineQueueCount: number;
  onQueueOfflineOrder: (item: OfflineQueuedOrderPayload) => void;
  onOpenSyncCenter: () => void;
  onOrderUpdated: () => Promise<void>;
}) {
  // Catalog Filters & Barcode
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});

  // Order Builder State
  const [channelCode, setChannelCode] = useState<PosOrderChannel>('DINE_IN');
  const [tableOrQueue, setTableOrQueue] = useState<string>('Table 01');
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedCartUid, setSelectedCartUid] = useState<string | null>(null);
  const [orderNotes, setOrderNotes] = useState<string>('');
  const [orderDiscountType, setOrderDiscountType] = useState<'NONE' | 'PERCENTAGE' | 'FIXED' | 'PROMO_CODE' | 'MEMBER' | 'BUNDLE'>('NONE');
  const [orderDiscountValue, setOrderDiscountValue] = useState<number>(0);
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');

  // Active Server Order (created, held, partial, or just paid)
  const [activeOrder, setActiveOrder] = useState<SalesOrderDetail | null>(null);
  const [lastChangeDue, setLastChangeDue] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'error' | 'info'; title: string; message: string } | null>(null);

  // Payment Controls (Right Column)
  const [selectedPayCode, setSelectedPayCode] = useState<string>('CASH');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [completeImmediately, setCompleteImmediately] = useState<boolean>(true);
  const [allowPartialPay, setAllowPartialPay] = useState<boolean>(false);
  const [partialAmountInput, setPartialAmountInput] = useState<string>('');
  const [gatewaySimOutcome, setGatewaySimOutcome] = useState<'VERIFIED' | 'FAILED' | 'TIMEOUT'>('VERIFIED');
  const [splitLines, setSplitLines] = useState<Array<{ payment_method_code: string; amount_idr: number; tendered_idr?: number }>>([]);
  const [splitMode, setSplitMode] = useState(false);

  // Modals
  const [customizingProduct, setCustomizingProduct] = useState<PosProduct | null>(null);
  const [customizingCartUid, setCustomizingCartUid] = useState<string | null>(null);
  const [modalVariantId, setModalVariantId] = useState<number | null>(null);
  const [modalModifierIds, setModalModifierIds] = useState<number[]>([]);
  const [modalNote, setModalNote] = useState<string>('');
  const [modalQty, setModalQty] = useState<number>(1);
  const [modalOverridePrice, setModalOverridePrice] = useState<string>('');
  const [modalOverrideReason, setModalOverrideReason] = useState<string>('');
  const [modalItemDisc, setModalItemDisc] = useState<string>('');

  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [holdDrawerOpen, setHoldDrawerOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundType, setRefundType] = useState<'FULL' | 'PARTIAL' | 'CANCELLATION'>('PARTIAL');
  const [refundAmt, setRefundAmt] = useState<string>('20000');
  const [refundMethod, setRefundMethod] = useState<string>('CASH');
  const [refundReason, setRefundReason] = useState<string>('Customer request');
  const [refundRestock, setRefundRestock] = useState<boolean>(false);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({ name: '', phone: '', email: '', tier: 'SILVER' });

  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptRecord | null>(null);
  const [sendReceiptOpen, setSendReceiptOpen] = useState(false);
  const [sendChannel, setSendChannel] = useState<'EMAIL' | 'WHATSAPP'>('WHATSAPP');
  const [sendRecipient, setSendRecipient] = useState<string>('');

  const activeSession = useMemo(
    () => catalog.openSessions.find((s) => s.outlet_id === selectedOutletId) ?? null,
    [catalog.openSessions, selectedOutletId]
  );

  const heldOrders = useMemo(
    () => orders.filter((o) => o.order_status === 'HOLD' && o.outlet_id === selectedOutletId),
    [orders, selectedOutletId]
  );

  const categories = useMemo(() => {
    const cats = Array.from(new Set(catalog.products.map((p) => p.category)));
    return ['All', ...cats];
  }, [catalog.products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [catalog.products, selectedCategory, searchQuery]);

  const comboProduct = useMemo(
    () => catalog.products.find((p) => p.is_combo === 1) ?? null,
    [catalog.products]
  );

  // Real-time cart calculation mirroring server rules
  const cartSummary = useMemo(() => {
    if (activeOrder && activeOrder.order_status !== 'HOLD') {
      return {
        subtotal: activeOrder.subtotal_idr,
        itemDiscount: activeOrder.item_discount_idr,
        orderDiscount: activeOrder.order_discount_idr,
        totalDiscount: activeOrder.total_discount_idr,
        netSales: activeOrder.net_sales_idr,
        serviceCharge: activeOrder.service_charge_idr,
        tax: activeOrder.tax_idr,
        total: activeOrder.total_idr,
        remainingDue: Math.max(0, activeOrder.total_idr - activeOrder.paid_idr),
      };
    }

    let subtotal = 0;
    let itemDiscount = 0;
    for (const line of cart) {
      const unitBase =
        line.override_price_idr !== null
          ? line.override_price_idr
          : line.product.selling_price_idr + line.variant_price_delta_idr;
      const lineGross = (unitBase + line.modifier_unit_total_idr) * line.qty;
      subtotal += lineGross;
      itemDiscount += Math.min(lineGross, Math.max(0, line.item_discount_idr));
    }
    const afterItem = Math.max(0, subtotal - itemDiscount);
    let orderDiscount = 0;
    if (orderDiscountType === 'PERCENTAGE' || orderDiscountType === 'MEMBER') {
      orderDiscount = Math.round(afterItem * (Math.min(100, Math.max(0, orderDiscountValue)) / 100));
    } else if (orderDiscountType === 'FIXED' || orderDiscountType === 'BUNDLE') {
      orderDiscount = Math.min(afterItem, Math.max(0, Math.round(orderDiscountValue)));
    } else if (orderDiscountType === 'PROMO_CODE') {
      const code = promoCodeInput.trim().toUpperCase();
      if (code === 'WELCOME10') orderDiscount = Math.min(afterItem, 10000);
      else if (code === 'HEMAT15') orderDiscount = Math.round(afterItem * 0.15);
      else {
        const promo = catalog.promotions.find((p) => p.promo_code.toUpperCase() === code && p.active === 1);
        if (promo && afterItem >= promo.min_spend_idr) {
          orderDiscount = Math.round(afterItem * (promo.discount_pct / 100));
        }
      }
    }

    const totalDiscount = itemDiscount + orderDiscount;
    const netSales = Math.max(0, subtotal - totalDiscount);
    const serviceCharge = Math.round(netSales * (catalog.settings.service_charge_pct / 100));
    const tax = Math.round((netSales + serviceCharge) * (catalog.settings.tax_rate_pct / 100));
    const total = netSales + serviceCharge + tax;

    return {
      subtotal,
      itemDiscount,
      orderDiscount,
      totalDiscount,
      netSales,
      serviceCharge,
      tax,
      total,
      remainingDue: total,
    };
  }, [activeOrder, cart, orderDiscountType, orderDiscountValue, promoCodeInput, catalog.promotions, catalog.settings]);

  const resetCartForNewOrder = useCallback(() => {
    setActiveOrder(null);
    setCart([]);
    setSelectedCartUid(null);
    setOrderNotes('');
    setOrderDiscountType('NONE');
    setOrderDiscountValue(0);
    setPromoCodeInput('');
    setCashTendered('');
    setPartialAmountInput('');
    setSplitMode(false);
    setSplitLines([]);
    setLastChangeDue(0);
  }, []);

  const addProductDirect = useCallback(
    (product: PosProduct) => {
      if (activeOrder && activeOrder.order_status !== 'HOLD') {
        resetCartForNewOrder();
      }
      if (product.available_servings <= 0) {
        setNotice({
          tone: 'warning',
          title: 'Out of stock',
          message: activeRole === 'CASHIER'
            ? `${product.name} is currently unavailable.`
            : `${product.name} has 0 BOM ingredient servings available.`,
        });
        return;
      }
      const defVar = product.variants[0] ?? null;
      const keyMatch = `${product.id}-${defVar?.id ?? 'none'}-no-mods`;
      setCart((prev) => {
        const existingIdx = prev.findIndex((c) => c.uid.startsWith(keyMatch) && c.override_price_idr === null && c.item_discount_idr === 0 && !c.special_instructions);
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = { ...next[existingIdx], qty: next[existingIdx].qty + 1 };
          setSelectedCartUid(next[existingIdx].uid);
          return next;
        }
        const uid = `${keyMatch}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setSelectedCartUid(uid);
        return [
          ...prev,
          {
            uid,
            product,
            variant_id: defVar?.id ?? null,
            variant_name: defVar?.variant_name ?? '',
            variant_price_delta_idr: defVar?.price_delta_idr ?? 0,
            qty: 1,
            modifier_ids: [],
            modifier_names: [],
            modifier_unit_total_idr: 0,
            override_price_idr: null,
            price_override_reason: '',
            item_discount_idr: 0,
            special_instructions: '',
          },
        ];
      });
    },
    [activeOrder, activeRole, resetCartForNewOrder]
  );

  const openCustomizeModalForProduct = (product: PosProduct, existingLine?: CartLine) => {
    setCustomizingProduct(product);
    setCustomizingCartUid(existingLine?.uid ?? null);
    setModalVariantId(existingLine ? existingLine.variant_id : (product.variants[0]?.id ?? null));
    setModalModifierIds(existingLine ? existingLine.modifier_ids : []);
    setModalNote(existingLine?.special_instructions ?? '');
    setModalQty(existingLine?.qty ?? 1);
    setModalOverridePrice(existingLine?.override_price_idr !== null && existingLine?.override_price_idr !== undefined ? String(existingLine.override_price_idr) : '');
    setModalOverrideReason(existingLine?.price_override_reason ?? '');
    setModalItemDisc(existingLine?.item_discount_idr ? String(existingLine.item_discount_idr) : '');
  };

  const handleSaveCustomizeModal = () => {
    if (!customizingProduct) return;
    if (activeOrder && activeOrder.order_status !== 'HOLD') {
      resetCartForNewOrder();
    }
    const chosenVar = customizingProduct.variants.find((v) => v.id === modalVariantId) ?? null;
    const chosenMods = customizingProduct.modifiers.filter((m) => modalModifierIds.includes(m.id));
    const modTotal = chosenMods.reduce((s, m) => s + m.price_delta_idr, 0);
    const parsedOverride = modalOverridePrice.trim() !== '' ? Number(modalOverridePrice) : null;
    const parsedItemDisc = modalItemDisc.trim() !== '' ? Math.max(0, Number(modalItemDisc)) : 0;

    if (parsedOverride !== null && (!Number.isFinite(parsedOverride) || parsedOverride < 0)) {
      setNotice({ tone: 'error', title: 'Invalid Price Override', message: 'Enter a valid non-negative override price.' });
      return;
    }

    const uid = customizingCartUid ?? `custom-${customizingProduct.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const nextLine: CartLine = {
      uid,
      product: customizingProduct,
      variant_id: chosenVar?.id ?? null,
      variant_name: chosenVar?.variant_name ?? '',
      variant_price_delta_idr: chosenVar?.price_delta_idr ?? 0,
      qty: Math.max(1, modalQty),
      modifier_ids: chosenMods.map((m) => m.id),
      modifier_names: chosenMods.map((m) => m.modifier_name),
      modifier_unit_total_idr: modTotal,
      override_price_idr: parsedOverride,
      price_override_reason: modalOverrideReason.trim(),
      item_discount_idr: parsedItemDisc,
      special_instructions: modalNote.trim(),
    };

    setCart((prev) => {
      if (customizingCartUid) {
        return prev.map((c) => (c.uid === customizingCartUid ? nextLine : c));
      }
      return [...prev, nextLine];
    });
    setSelectedCartUid(uid);
    setCustomizingProduct(null);
    setCustomizingCartUid(null);
  };

  const handleBarcodeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exactMatch = catalog.products.find(
      (p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q
    );
    if (exactMatch) {
      e.preventDefault();
      addProductDirect(exactMatch);
      setSearchQuery('');
      setNotice({ tone: 'success', title: 'Barcode Scanned', message: `Added ${exactMatch.name} (${exactMatch.sku}) to cart.` });
    }
  };

  const buildOrderPayload = (hold = false, idempKey?: string) => ({
    idempotency_key: idempKey,
    outlet_id: selectedOutletId,
    session_id: activeSession?.id ?? null,
    customer_id: customerId,
    channel_code: channelCode,
    table_or_queue_no: tableOrQueue.trim(),
    items: cart.map((line) => ({
      product_id: line.product.id,
      variant_id: line.variant_id,
      qty: line.qty,
      modifier_ids: line.modifier_ids,
      override_price_idr: line.override_price_idr,
      price_override_reason: line.price_override_reason,
      item_discount_idr: line.item_discount_idr,
      special_instructions: line.special_instructions,
    })),
    order_discount_type: orderDiscountType,
    order_discount_value: orderDiscountValue,
    promo_code: promoCodeInput.trim(),
    order_notes: orderNotes.trim(),
    hold,
  });

  const handleHoldOrder = useCallback(async () => {
    if (cart.length === 0) {
      setHoldDrawerOpen(true);
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ order: SalesOrderDetail }>('/api/v1/pos/orders', {
        method: 'POST',
        body: JSON.stringify(buildOrderPayload(true)),
      });
      setNotice({ tone: 'info', title: 'Order Placed on Hold', message: `Order #${res.order.order_number} saved to Held Orders queue.` });
      resetCartForNewOrder();
      await onOrderUpdated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Hold Order Failed', message: err instanceof Error ? err.message : 'Unable to hold order' });
    } finally {
      setBusy(false);
    }
  }, [cart, selectedOutletId, activeSession, customerId, channelCode, tableOrQueue, orderDiscountType, orderDiscountValue, promoCodeInput, orderNotes, resetCartForNewOrder, onOrderUpdated]);

  const handleResumeHeldOrder = async (orderId: number) => {
    setBusy(true);
    setNotice(null);
    try {
      const detail = await apiFetch<SalesOrderDetail>(`/api/v1/pos/orders/${orderId}/resume`, {
        method: 'POST',
      });
      setActiveOrder(detail);
      setChannelCode(detail.channel_code);
      setTableOrQueue(detail.table_or_queue_no || '');
      setCustomerId(detail.customer_id);
      setHoldDrawerOpen(false);
      setNotice({ tone: 'success', title: 'Order Resumed', message: `Order #${detail.order_number} restored for checkout.` });
      await onOrderUpdated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Resume Failed', message: err instanceof Error ? err.message : 'Failed to resume order' });
    } finally {
      setBusy(false);
    }
  };

  const handleVoidAction = useCallback(async () => {
    if (activeOrder && activeOrder.paid_idr === 0 && activeOrder.order_status !== 'CANCELLED') {
      setBusy(true);
      try {
        const updated = await apiFetch<SalesOrderDetail>(`/api/v1/pos/orders/${activeOrder.id}/void`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'Voided at POS terminal (F4)' }),
        });
        setActiveOrder(updated);
        setNotice({ tone: 'warning', title: 'Order Voided', message: `Order #${updated.order_number} marked CANCELLED prior to payment.` });
        await onOrderUpdated();
      } catch (err) {
        setNotice({ tone: 'error', title: 'Void Error', message: err instanceof Error ? err.message : 'Void failed' });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (cart.length > 0 && !activeOrder) {
      resetCartForNewOrder();
      setNotice({ tone: 'info', title: 'Cart Cleared', message: 'Uncommitted POS cart items cleared.' });
      return;
    }
    setNotice({ tone: 'warning', title: 'Void Not Applicable', message: 'Paid orders must use Refund (F5) to preserve audit & GL reversals.' });
  }, [activeOrder, cart.length, onOrderUpdated, resetCartForNewOrder]);

  const handleOpenRefundAction = useCallback(() => {
    if (!activeOrder || activeOrder.paid_idr <= 0) {
      setNotice({ tone: 'warning', title: 'No Paid Order Selected', message: 'Complete a payment or load a paid order to process a refund.' });
      return;
    }
    const rem = Math.max(0, activeOrder.paid_idr - activeOrder.refunded_idr);
    setRefundAmt(String(rem));
    setRefundModalOpen(true);
  }, [activeOrder]);

  // Keyboard shortcuts F2 Hold, F3 Discount, F4 Void, F5 Refund
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        handleHoldOrder();
      } else if (e.key === 'F3') {
        e.preventDefault();
        setDiscountModalOpen(true);
      } else if (e.key === 'F4') {
        e.preventDefault();
        handleVoidAction();
      } else if (e.key === 'F5') {
        e.preventDefault();
        handleOpenRefundAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleHoldOrder, handleVoidAction, handleOpenRefundAction]);

  const handleProceedPayment = async () => {
    if (cart.length === 0 && !activeOrder) {
      setNotice({ tone: 'warning', title: 'Empty Cart', message: 'Add at least 1 menu item before proceeding to payment.' });
      return;
    }

    const outletName = catalog.outlets.find((o) => o.id === selectedOutletId)?.name ?? 'Outlet';
    const due = cartSummary.remainingDue;

    // Offline Mode Persistence
    if (offlineMode) {
      if (cart.length === 0) {
        setNotice({ tone: 'error', title: 'Offline Mode', message: 'Build a fresh cart while offline.' });
        return;
      }
      const pmMeta = catalog.paymentMethods.find((m) => m.code === selectedPayCode);
      if (pmMeta && pmMeta.supports_offline === 0 && catalog.settings.allow_offline_noncash === 0) {
        // Allowed to queue, but explicitly flagged that non-cash won't auto-settle
      }
      const idemp = `off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const localRef = `OFF-${Date.now().toString().slice(-6)}`;
      const tenderedVal = selectedPayCode === 'CASH' ? Math.max(due, Number(cashTendered || due)) : due;
      onQueueOfflineOrder({
        idempotency_key: idemp,
        local_order_ref: localRef,
        created_at: new Date().toISOString(),
        total_estimated_idr: due,
        outlet_name: outletName,
        order: buildOrderPayload(false, idemp),
        payments: [
          {
            payment_method_code: selectedPayCode,
            amount_idr: due,
            tendered_idr: tenderedVal,
          },
        ],
        complete_immediately: completeImmediately,
      });
      setNotice({
        tone: selectedPayCode === 'CASH' ? 'success' : 'warning',
        title: `Queued Offline (${localRef})`,
        message:
          selectedPayCode === 'CASH'
            ? `Cash order ${localRef} stored locally in browser offline queue. Sync when online.`
            : `Order ${localRef} queued locally. Non-cash (${selectedPayCode}) will require gateway verification upon sync.`,
      });
      resetCartForNewOrder();
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      let targetOrder = activeOrder;
      if (!targetOrder) {
        const created = await apiFetch<{ order: SalesOrderDetail }>('/api/v1/pos/orders', {
          method: 'POST',
          body: JSON.stringify(buildOrderPayload(false)),
        });
        targetOrder = created.order;
        setActiveOrder(targetOrder);
      }

      const remaining = Math.max(0, targetOrder.total_idr - targetOrder.paid_idr);
      if (remaining <= 0) {
        setNotice({ tone: 'info', title: 'Already Paid', message: `Order #${targetOrder.order_number} is already fully settled.` });
        setBusy(false);
        return;
      }

      let paymentsPayload: Array<{
        payment_method_code: string;
        amount_idr: number;
        tendered_idr?: number;
        simulate_outcome?: 'VERIFIED' | 'FAILED' | 'TIMEOUT';
      }> = [];

      if (splitMode) {
        if (splitLines.length === 0) {
          throw new Error('Add at least 1 split payment line or switch to single method.');
        }
        paymentsPayload = splitLines.map((l) => ({
          ...l,
          simulate_outcome: gatewaySimOutcome,
        }));
      } else {
        const payAmt = allowPartialPay
          ? Math.max(1, Math.min(remaining, Math.round(Number(partialAmountInput || Math.round(remaining / 2)))))
          : remaining;
        const tenderedVal = selectedPayCode === 'CASH' ? Math.max(payAmt, Math.round(Number(cashTendered || payAmt))) : payAmt;
        paymentsPayload = [
          {
            payment_method_code: selectedPayCode,
            amount_idr: payAmt,
            tendered_idr: tenderedVal,
            simulate_outcome: gatewaySimOutcome,
          },
        ];
      }

      const payRes = await apiFetch<{
        order: SalesOrderDetail;
        paymentResults: Array<{ settlement_status: string; change_idr: number; failure_reason: string }>;
        anyFailed: boolean;
      }>(`/api/v1/pos/orders/${targetOrder.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          payments: paymentsPayload,
          complete_immediately: completeImmediately,
          is_offline_origin: false,
        }),
      });

      setActiveOrder(payRes.order);
      setCart([]);
      const totalChange = payRes.paymentResults.reduce((s, r) => s + (r.change_idr || 0), 0);
      setLastChangeDue(totalChange);

      if (payRes.anyFailed) {
        const failMsg = payRes.paymentResults.find((r) => r.settlement_status === 'FAILED')?.failure_reason || 'Gateway failed';
        setNotice({
          tone: 'error',
          title: 'Payment Verification Failed',
          message: `${failMsg}. Order #${payRes.order.order_number} remains UNPAID and was NOT settled.`,
        });
      } else {
        setNotice({
          tone: 'success',
          title: payRes.order.payment_status === 'PAID' ? 'Payment Verified & Settled' : 'Partial Payment Recorded',
          message: `Order #${payRes.order.order_number} · Status: ${payRes.order.order_status} (${payRes.order.payment_status})${
            payRes.order.journal_entry_id
              ? activeRole === 'CASHIER' ? ' · Stock levels updated' : ' · Posted GL & BOM Inventory'
              : ''
          }`,
        });
      }
      await onOrderUpdated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Checkout Error', message: err instanceof Error ? err.message : 'Payment processing failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleAdvanceStatus = async (toStatus: PosOrderStatus) => {
    if (!activeOrder) return;
    setBusy(true);
    try {
      const updated = await apiFetch<SalesOrderDetail>(`/api/v1/pos/orders/${activeOrder.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ to_status: toStatus }),
      });
      setActiveOrder(updated);
      setNotice({ tone: 'success', title: 'Order Status Updated', message: `Order #${updated.order_number} -> ${updated.order_status}` });
      await onOrderUpdated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Transition Blocked', message: err instanceof Error ? err.message : 'Invalid status transition' });
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteRefund = async () => {
    if (!activeOrder) return;
    setBusy(true);
    try {
      const updated = await apiFetch<SalesOrderDetail>(`/api/v1/pos/orders/${activeOrder.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          refund_type: refundType,
          refund_amount_idr: refundType === 'PARTIAL' ? Number(refundAmt) : undefined,
          refund_method: refundMethod,
          reason: refundReason,
          restock_inventory: refundRestock,
        }),
      });
      setActiveOrder(updated);
      setRefundModalOpen(false);
      setNotice({
        tone: 'warning',
        title: `${refundType} Refund Recorded`,
        message: activeRole === 'CASHIER'
          ? `Order #${updated.order_number} status: ${updated.payment_status}. Refund recorded.`
          : `Order #${updated.order_number} status: ${updated.payment_status}. GL reversal journal posted.`,
      });
      await onOrderUpdated();
    } catch (err) {
      setNotice({ tone: 'error', title: 'Refund Blocked', message: err instanceof Error ? err.message : 'Refund failed' });
    } finally {
      setBusy(false);
    }
  };

  const handlePrintReceipt = async () => {
    if (!activeOrder) return;
    try {
      const rec = await apiFetch<ReceiptRecord>('/api/v1/pos/receipts', {
        method: 'POST',
        body: JSON.stringify({
          order_id: activeOrder.id,
          channel_format: 'THERMAL',
          is_reprint: (activeOrder.receipts?.length ?? 0) > 0,
        }),
      });
      setActiveReceipt(rec);
      setReceiptModalOpen(true);
      const refreshed = await apiFetch<SalesOrderDetail>(`/api/v1/pos/orders/${activeOrder.id}`);
      setActiveOrder(refreshed);
    } catch (err) {
      setNotice({ tone: 'error', title: 'Receipt Error', message: err instanceof Error ? err.message : 'Failed to load receipt' });
    }
  };

  const handleSendReceiptDispatch = async () => {
    if (!activeOrder || !sendRecipient.trim()) return;
    try {
      const rec = await apiFetch<ReceiptRecord>('/api/v1/pos/receipts', {
        method: 'POST',
        body: JSON.stringify({
          order_id: activeOrder.id,
          channel_format: sendChannel,
          recipient: sendRecipient.trim(),
          is_reprint: true,
        }),
      });
      setSendReceiptOpen(false);
      setSendRecipient('');
      setNotice({
        tone: 'success',
        title: `Receipt Sent via ${sendChannel}`,
        message: `Digital receipt #${rec.receipt_number} queued to ${rec.recipient}.`,
      });
    } catch (err) {
      setNotice({ tone: 'error', title: 'Send Receipt Failed', message: err instanceof Error ? err.message : 'Dispatch error' });
    }
  };

  const handleCreateCustomer = async () => {
    if (!newCustomerForm.name.trim()) return;
    try {
      const created = await apiFetch<{ id: number; name: string }>('/api/v1/pos/customers', {
        method: 'POST',
        body: JSON.stringify(newCustomerForm),
      });
      setCustomerId(created.id);
      setCustomerModalOpen(false);
      setNewCustomerForm({ name: '', phone: '', email: '', tier: 'SILVER' });
      await onOrderUpdated();
      setNotice({ tone: 'success', title: 'Customer Registered', message: `${created.name} linked to current POS ticket.` });
    } catch (err) {
      setNotice({ tone: 'error', title: 'Customer Error', message: err instanceof Error ? err.message : 'Failed to add customer' });
    }
  };

  const activeStepIdx = activeOrder ? STATUS_STEPS.findIndex((s) => s.key === activeOrder.order_status) : -1;
  const allowPartialOnChannel = catalog.settings.allow_partial_payment_channels.split(',').includes(channelCode);

  return (
    <div className="space-y-3">
      {/* Terminal Status Bar (Outlet, Active Shift, Online/Offline Toggle, RBAC Cashier) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="pos-outlet" className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Outlet:
            </label>
            <select
              id="pos-outlet"
              value={selectedOutletId}
              onChange={(e) => {
                onSelectOutlet(Number(e.target.value));
                resetCartForNewOrder();
              }}
              className="min-h-[34px] px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {catalog.outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} · {o.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleOfflineMode}
            className={`min-h-[34px] px-3 py-1 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              offlineMode
                ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{offlineMode
              ? 'Offline Mode (Local Queue)'
              : activeRole === 'CASHIER' ? 'Online · Ready for orders' : 'Online · Live GL & BOM'}</span>
          </button>

          {offlineQueueCount > 0 && (
            <button
              type="button"
              onClick={onOpenSyncCenter}
              className="min-h-[34px] px-3 py-1 rounded-md border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-xs font-medium text-blue-800 dark:text-blue-200 whitespace-nowrap"
            >
              {offlineQueueCount} Offline Order{offlineQueueCount > 1 ? 's' : ''} Pending Sync →
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {activeSession ? (
            <span className="font-mono text-slate-700 dark:text-slate-300">
              Shift <strong className="text-slate-900 dark:text-white">{activeSession.session_code}</strong> · Drawer{' '}
              <strong className="tabular-nums">{formatIDR(activeSession.expected_cash_idr)}</strong>
            </span>
          ) : (
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              No open shift for this outlet (open in Cashier Sessions tab)
            </span>
          )}
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            |
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Role: <strong className="font-mono text-slate-900 dark:text-white">{activeRole}</strong>
          </span>
        </div>
      </div>

      {notice && (
        <FeedbackBanner
          tone={notice.tone}
          title={notice.title}
          message={notice.message}
          onDismiss={() => setNotice(null)}
        />
      )}

      {/* Main 3-Column POS Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Search, Barcode, Categories, 3-Col Product Grid + Combo Promo */}
        <section className="xl:col-span-5 min-w-0 space-y-3">
          {/* Search + Barcode Scanner */}
          <div className="space-y-1.5">
            <label htmlFor="pos-menu-search" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
              Search menu items
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="pos-menu-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleBarcodeKeyDown}
                placeholder="Search by name, code, or scan barcode"
                className="w-full min-h-[38px] pl-9 pr-9 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <ScanBarcode className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <StatefulButton
                  key={cat}
                  type="button"
                  selected={active}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1.5 text-xs rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-blue-700 text-white font-semibold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat}
                </StatefulButton>
              );
            })}
          </div>

          {/* 3-Column Product Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {filteredProducts.map((p) => {
              const imgUrl = resolvePosProductImage(p.image_key, p.sku);
              const showImg = imgUrl && !brokenImages[p.id];
              const outOfStock = p.available_servings <= 0;
              return (
                <div
                  key={p.id}
                  className={`border rounded-lg overflow-hidden flex flex-col transition-colors ${
                    outOfStock
                      ? 'border-rose-200 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20 opacity-75'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-blue-400 dark:hover:border-blue-600'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => addProductDirect(p)}
                    disabled={outOfStock}
                    className="text-left flex-1 flex flex-col"
                  >
                    <div className="w-full aspect-[4/3] bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
                      {showImg ? (
                        <img
                          src={imgUrl}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenImages((prev) => ({ ...prev, [p.id]: true }))}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-900 flex flex-col items-center justify-center p-2 text-center text-white">
                          <Utensils className="w-5 h-5 text-amber-400 mb-1" />
                          <span className="text-[11px] font-semibold leading-tight">{p.sku}</span>
                        </div>
                      )}
                    </div>
                    <div className="p-2 flex-1 flex flex-col justify-between gap-1">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                        {p.name}
                      </div>
                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <span className="text-xs font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                          {formatIDR(p.selling_price_idr)}
                        </span>
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            outOfStock
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : p.available_servings < 25
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {outOfStock ? '0 left' : `${p.available_servings} srv`}
                        </span>
                      </div>
                    </div>
                  </button>
                  <div className="border-t border-slate-200 dark:border-slate-800 px-2 py-1 flex items-center justify-between bg-white dark:bg-slate-900">
                    <span className="text-[10px] font-mono text-slate-400">{p.sku}</span>
                    <button
                      type="button"
                      onClick={() => openCustomizeModalForProduct(p)}
                      className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      Options / Mod
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Combo Hemat Featured Promo Banner (matches mockup bottom banner, pure CSS/SVG) */}
          {comboProduct && (
            <button
              type="button"
              onClick={() => addProductDirect(comboProduct)}
              className="w-full rounded-lg bg-gradient-to-r from-rose-700 via-red-600 to-amber-600 text-white p-3.5 flex items-center justify-between gap-3 hover:brightness-105 transition text-left"
            >
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight">Combo Hemat!</div>
                <div className="text-xs text-rose-100 truncate">
                  {comboProduct.name.replace('Combo Hemat! ', '')} · {activeRole === 'CASHIER' ? 'Add to cart to serve' : 'Auto-depletes combo BOM'}
                </div>
              </div>
              <div className="shrink-0 bg-amber-300 text-slate-950 px-3 py-1.5 rounded-md font-mono text-xs font-bold tabular-nums whitespace-nowrap">
                Only {formatIDR(comboProduct.selling_price_idr, true)}
              </div>
            </button>
          )}
        </section>

        {/* CENTER COLUMN: Channels, Active Order / Cart, Modifiers, Action Bar & 5-Step Status */}
        <section className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-3">
          {/* 6 Channel Tabs */}
          <div className="grid grid-cols-3 sm:grid-cols-6 xl:grid-cols-3 gap-1.5">
            {CHANNELS.map((ch) => {
              const active = channelCode === ch.code;
              return (
                <button
                  key={ch.code}
                  type="button"
                  disabled={Boolean(activeOrder && activeOrder.order_status !== 'HOLD')}
                  onClick={() => setChannelCode(ch.code)}
                  className={`min-h-[34px] px-2 py-1 text-xs font-medium rounded-md border whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {ch.label}
                </button>
              );
            })}
          </div>

          {/* Order Header + Table/Queue + Customer CRM */}
          <div className="border-b border-slate-200 dark:border-slate-800 pb-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold font-mono text-slate-900 dark:text-white truncate">
                  {activeOrder ? `Order #${activeOrder.order_number}` : 'New Active Cart'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeOrder ? `Created by ${activeOrder.cashier_name}` : `${cart.reduce((s, l) => s + l.qty, 0)} items queued`}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {activeOrder ? (
                  <>
                    <StatusIndicator
                      kind={
                        activeOrder.order_status === 'COMPLETED'
                          ? 'success'
                          : activeOrder.order_status === 'CANCELLED' || activeOrder.order_status === 'REFUNDED'
                            ? 'danger'
                            : 'warning'
                      }
                      label={activeOrder.order_status}
                    />
                    <button
                      type="button"
                      onClick={resetCartForNewOrder}
                      className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      + New Order
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setHoldDrawerOpen(true)}
                    className="px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Held Orders ({heldOrders.length})
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="pos-table-queue" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Table or queue number
                </label>
                <input
                  id="pos-table-queue"
                  type="text"
                  value={tableOrQueue}
                  onChange={(e) => setTableOrQueue(e.target.value)}
                  disabled={Boolean(activeOrder && activeOrder.order_status !== 'HOLD')}
                  placeholder="e.g. Table 01"
                  className="min-h-[32px] w-full px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="pos-customer-select" className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Customer
                </label>
                <div className="flex min-w-0 items-center gap-1">
                  <select
                    id="pos-customer-select"
                    value={customerId ?? ''}
                    onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : null)}
                    disabled={Boolean(activeOrder && activeOrder.order_status !== 'HOLD')}
                    className="min-w-0 flex-1 min-h-[32px] px-2 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Walk-in Guest</option>
                    {catalog.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.tier} · {c.loyalty_points} pts)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setCustomerModalOpen(true)}
                    title="Quick Register Customer"
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Cart / Committed Order Item List */}
          <div className="min-h-[220px] max-h-[340px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
            {activeOrder && activeOrder.order_status !== 'HOLD' ? (
              activeOrder.items.map((it) => {
                const imgUrl = resolvePosProductImage(null, it.sku);
                return (
                  <div key={it.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                        {imgUrl ? (
                          <img src={imgUrl} alt={it.product_name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-slate-500">{it.sku}</div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {it.qty}× {it.product_name}
                        </div>
                        {it.variant_name && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{it.variant_name}</div>
                        )}
                        {it.modifiers.map((m) => (
                          <div key={m.id} className="text-[11px] text-slate-500 dark:text-slate-400">
                            + {m.modifier_name} ({formatIDR(m.price_delta_idr)})
                          </div>
                        ))}
                        {it.special_instructions && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-400 italic">Note: {it.special_instructions}</div>
                        )}
                      </div>
                    </div>
                    <div className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {formatIDR(it.line_net_idr)}
                    </div>
                  </div>
                );
              })
            ) : cart.length === 0 ? (
              <div className="h-[200px] flex flex-col items-center justify-center text-center text-slate-400 dark:text-slate-500 px-4">
                <ShoppingBag className="w-7 h-7 mb-2 opacity-60" />
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400">Cart is empty</div>
                <div className="text-[11px] mt-0.5">Tap any menu item on the left or scan a barcode to start an order.</div>
              </div>
            ) : (
              cart.map((line) => {
                const imgUrl = resolvePosProductImage(line.product.image_key, line.product.sku);
                const unitPrice =
                  line.override_price_idr !== null
                    ? line.override_price_idr
                    : line.product.selling_price_idr + line.variant_price_delta_idr;
                const lineNet = Math.max(0, (unitPrice + line.modifier_unit_total_idr) * line.qty - line.item_discount_idr);
                const isSelected = selectedCartUid === line.uid;
                return (
                  <div
                    key={line.uid}
                    onClick={() => setSelectedCartUid(line.uid)}
                    className={`py-2.5 flex items-start justify-between gap-2 cursor-pointer rounded px-1.5 transition-colors ${
                      isSelected ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0">
                        {imgUrl && !brokenImages[line.product.id] ? (
                          <img src={imgUrl} alt={line.product.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-slate-500">{line.product.sku}</div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                          {line.product.name}
                        </div>
                        {line.variant_name && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{line.variant_name}</div>
                        )}
                        {line.modifier_names.map((mn, i) => (
                          <div key={i} className="text-[11px] text-slate-500 dark:text-slate-400">
                            + {mn}
                          </div>
                        ))}
                        {line.override_price_idr !== null && (
                          <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                            Override: {formatIDR(line.override_price_idr)}
                          </div>
                        )}
                        {line.item_discount_idr > 0 && (
                          <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                            Item Disc: -{formatIDR(line.item_discount_idr)}
                          </div>
                        )}
                        {line.special_instructions && (
                          <div className="text-[11px] text-blue-700 dark:text-blue-400 italic">
                            Note: {line.special_instructions}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCart((prev) =>
                              prev
                                .map((c) => (c.uid === line.uid ? { ...c, qty: c.qty - 1 } : c))
                                .filter((c) => c.qty > 0)
                            );
                          }}
                          className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">{line.qty}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCart((prev) => prev.map((c) => (c.uid === line.uid ? { ...c, qty: c.qty + 1 } : c)));
                          }}
                          className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCart((prev) => prev.filter((c) => c.uid !== line.uid));
                          }}
                          className="w-6 h-6 rounded text-slate-400 hover:text-rose-600 flex items-center justify-center"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openCustomizeModalForProduct(line.product, line);
                          }}
                          className="text-[10px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          Edit / Mod
                        </button>
                        <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          {formatIDR(lineNet)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* + Add Modifier & + Add Note quick triggers */}
          {(!activeOrder || activeOrder.order_status === 'HOLD') && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const target = cart.find((c) => c.uid === selectedCartUid) ?? cart[cart.length - 1];
                  if (!target) {
                    setNotice({ tone: 'info', title: 'No Item Selected', message: 'Add a product to cart first, then attach modifiers.' });
                    return;
                  }
                  openCustomizeModalForProduct(target.product, target);
                }}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/60 whitespace-nowrap"
              >
                + Add Modifier / Override
              </button>
              <button
                type="button"
                onClick={() => setNoteModalOpen(true)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                + Add Order Note {orderNotes ? '✓' : ''}
              </button>
            </div>
          )}

          {/* Hold (F2), Discount (F3), Void (F4), Refund (F5) */}
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleHoldOrder}
              disabled={busy}
              className="py-2 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center gap-0.5 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <PauseCircle className="w-4 h-4 text-slate-600 dark:text-slate-400" />
              <span>Hold</span>
              <span className="text-[10px] font-mono text-slate-400">(F2)</span>
            </button>
            <button
              type="button"
              onClick={() => setDiscountModalOpen(true)}
              disabled={busy || Boolean(activeOrder && activeOrder.order_status !== 'HOLD')}
              className="py-2 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center gap-0.5 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap disabled:opacity-50"
            >
              <Percent className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Discount</span>
              <span className="text-[10px] font-mono text-slate-400">(F3)</span>
            </button>
            <button
              type="button"
              onClick={handleVoidAction}
              disabled={busy}
              className="py-2 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex flex-col items-center justify-center gap-0.5 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <Ban className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>Void</span>
              <span className="text-[10px] font-mono text-slate-400">(F4)</span>
            </button>
            <button
              type="button"
              onClick={handleOpenRefundAction}
              disabled={busy}
              className="py-2 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex flex-col items-center justify-center gap-0.5 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Refund</span>
              <span className="text-[10px] font-mono text-slate-400">(F5)</span>
            </button>
          </div>

          {/* 5-Stage Order Status Stepper */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Order Status:</span>
              {activeOrder && activeOrder.order_status !== 'COMPLETED' && activeOrder.order_status !== 'CANCELLED' && activeOrder.order_status !== 'REFUNDED' && (
                <div className="flex items-center gap-1">
                  {activeOrder.order_status === 'CREATED' && (
                    <button type="button" onClick={() => handleAdvanceStatus('CONFIRMED')} className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline">
                      Confirm →
                    </button>
                  )}
                  {activeOrder.order_status === 'CONFIRMED' && (
                    <button type="button" onClick={() => handleAdvanceStatus('PREPARING')} className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline">
                      Start Preparing →
                    </button>
                  )}
                  {activeOrder.order_status === 'PREPARING' && (
                    <button type="button" onClick={() => handleAdvanceStatus('READY')} className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline">
                      Mark Ready →
                    </button>
                  )}
                  {activeOrder.order_status === 'READY' && (
                    <button type="button" onClick={() => handleAdvanceStatus('COMPLETED')} className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline">
                      Complete →
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1 items-center">
              {STATUS_STEPS.map((st, idx) => {
                const reached = activeStepIdx >= idx;
                const current = activeStepIdx === idx;
                return (
                  <div key={st.key} className="flex flex-col items-center text-center gap-1">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border ${
                        reached
                          ? current
                            ? 'bg-blue-700 border-blue-700 text-white'
                            : 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400'
                      }`}
                    >
                      {reached ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                    </div>
                    <span className={`text-[10px] ${reached ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-400'}`}>
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Order Summary, Proceed to Payment CTA, 6-Card Payment Grid & Receipt */}
        <section className="xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-3.5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-2.5">Order Summary</h2>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatIDR(cartSummary.subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Discount</span>
                <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  -{formatIDR(cartSummary.totalDiscount)}
                </span>
              </div>
              {cartSummary.serviceCharge > 0 && (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>Service charge ({catalog.settings.service_charge_pct}%)</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatIDR(cartSummary.serviceCharge)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Tax ({catalog.settings.tax_rate_pct}%)</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">{formatIDR(cartSummary.tax)}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm font-bold text-slate-900 dark:text-white">
                <span>Total</span>
                <span className="font-mono text-base tabular-nums">{formatIDR(cartSummary.total)}</span>
              </div>
              {activeOrder && activeOrder.paid_idr > 0 && activeOrder.paid_idr < activeOrder.total_idr && (
                <div className="flex items-center justify-between text-xs font-mono text-amber-700 dark:text-amber-400 pt-1">
                  <span>Balance Due</span>
                  <span className="tabular-nums font-bold">{formatIDR(cartSummary.remainingDue)}</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={busy || (cart.length === 0 && !activeOrder) || (activeOrder?.payment_status === 'PAID')}
            onClick={handleProceedPayment}
            className="w-full min-h-[42px] px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <span>{offlineMode ? 'Save Order to Offline Queue' : activeOrder?.payment_status === 'PAID' ? 'Order Fully Settled' : 'Proceed to Payment'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Payment Methods 6-Button Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Payment Methods</span>
              <button
                type="button"
                onClick={() => {
                  setSplitMode((s) => !s);
                  if (!splitMode && splitLines.length === 0) {
                    const half = Math.floor(cartSummary.remainingDue / 2);
                    setSplitLines([
                      { payment_method_code: 'CASH', amount_idr: half, tendered_idr: half },
                      { payment_method_code: 'QRIS', amount_idr: Math.max(0, cartSummary.remainingDue - half) },
                    ]);
                  }
                }}
                className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                {splitMode ? 'Single Method' : 'Configure Split'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { code: 'CASH', label: 'Cash', icon: DollarSign },
                { code: 'QRIS', label: 'QRIS', icon: QrCode },
                { code: 'DEBIT_CARD', label: 'Card', icon: CreditCard },
                { code: 'BANK_TRANSFER', label: 'Transfer', icon: Landmark },
                { code: 'EWALLET', label: 'E-Wallet', icon: Wallet },
                { code: 'SPLIT', label: 'Split Pay', icon: Split },
              ].map((m) => {
                const Icon = m.icon;
                const active = m.code === 'SPLIT' ? splitMode : !splitMode && selectedPayCode === m.code;
                return (
                  <button
                    key={m.code}
                    type="button"
                    onClick={() => {
                      if (m.code === 'SPLIT') {
                        setSplitMode(true);
                        if (splitLines.length === 0) {
                          const half = Math.floor(cartSummary.remainingDue / 2);
                          setSplitLines([
                            { payment_method_code: 'CASH', amount_idr: half, tendered_idr: half },
                            { payment_method_code: 'QRIS', amount_idr: Math.max(0, cartSummary.remainingDue - half) },
                          ]);
                        }
                      } else {
                        setSplitMode(false);
                        setSelectedPayCode(m.code);
                      }
                    }}
                    className={`py-2.5 px-1.5 rounded-md border flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Cash Tendered / Split Config / Partial / Gateway QA Outcome */}
            {!splitMode && selectedPayCode === 'CASH' && (
              <div className="pt-1 space-y-1.5">
                <label htmlFor="pos-cash-tendered" className="block text-[11px] text-slate-500 dark:text-slate-400">Cash Tendered (IDR)</label>
                <input
                  id="pos-cash-tendered"
                  type="number"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  placeholder={String(cartSummary.remainingDue)}
                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                {Number(cashTendered) > cartSummary.remainingDue && (
                  <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    Change Due: {formatIDR(Number(cashTendered) - cartSummary.remainingDue)}
                  </div>
                )}
              </div>
            )}

            {splitMode && (
              <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                {splitLines.map((sl, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <select
                      aria-label={`Payment method for split line ${idx + 1}`}
                      value={sl.payment_method_code}
                      onChange={(e) =>
                        setSplitLines((prev) => prev.map((x, i) => (i === idx ? { ...x, payment_method_code: e.target.value } : x)))
                      }
                      className="flex-1 min-h-[30px] px-1.5 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    >
                      {catalog.paymentMethods.map((pm) => (
                        <option key={pm.code} value={pm.code}>
                          {pm.name}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={`Amount for split payment line ${idx + 1}`}
                      type="number"
                      value={sl.amount_idr}
                      onChange={(e) => {
                        const val = Number(e.target.value || 0);
                        setSplitLines((prev) => prev.map((x, i) => (i === idx ? { ...x, amount_idr: val, tendered_idr: val } : x)));
                      }}
                      className="w-24 min-h-[30px] px-2 py-1 text-[11px] font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setSplitLines((prev) => [...prev, { payment_method_code: 'CREDIT_CARD', amount_idr: 0 }])}
                  className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  + Add Split Line
                </button>
              </div>
            )}

            <div className="pt-1 space-y-1.5 text-[11px]">
              <label className="flex items-center gap-2 text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={completeImmediately}
                  onChange={(e) => setCompleteImmediately(e.target.checked)}
                />
                <span>Auto-complete QSR counter order on settlement</span>
              </label>

              {allowPartialOnChannel && !splitMode && (
                <div className="space-y-1">
                  <label className="flex items-center gap-2 text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowPartialPay}
                      onChange={(e) => setAllowPartialPay(e.target.checked)}
                    />
                    <span>Partial deposit ({channelCode})</span>
                  </label>
                  {allowPartialPay && (
                    <div className="space-y-1">
                      <label htmlFor="pos-partial-deposit" className="block text-slate-600 dark:text-slate-300">
                        Deposit amount (IDR)
                      </label>
                      <input
                        id="pos-partial-deposit"
                        type="number"
                        value={partialAmountInput}
                        onChange={(e) => setPartialAmountInput(e.target.value)}
                        placeholder={`Less than ${cartSummary.remainingDue}`}
                        className="w-full min-h-[30px] px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  )}
                </div>
              )}

              {selectedPayCode !== 'CASH' && !offlineMode && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-slate-500 dark:text-slate-400">Gateway QA Mode:</span>
                  <select
                    aria-label="Gateway QA mode outcome"
                    value={gatewaySimOutcome}
                    onChange={(e) => setGatewaySimOutcome(e.target.value as 'VERIFIED' | 'FAILED' | 'TIMEOUT')}
                    className="min-h-[26px] px-1.5 py-0.5 text-[11px] font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="VERIFIED">Verified Success</option>
                    <option value="FAILED">Simulate Declined</option>
                    <option value="TIMEOUT">Simulate Timeout</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Payment Confirmation Card & Print/Send Receipt Actions */}
          <div
            className={`rounded-lg border p-3 space-y-2.5 ${
              activeOrder?.payment_status === 'PAID'
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                : activeOrder?.payment_status === 'FAILED'
                  ? 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                  activeOrder?.payment_status === 'PAID'
                    ? 'bg-emerald-600 text-white'
                    : activeOrder?.payment_status === 'FAILED'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {activeOrder?.payment_status === 'PAID' ? <Check className="w-4 h-4" /> : <SlidersHorizontal className="w-3.5 h-3.5" />}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {activeOrder?.payment_status === 'PAID'
                    ? 'Payment Successful!'
                    : activeOrder?.payment_status === 'PARTIAL'
                      ? 'Partial Deposit Verified'
                      : activeOrder?.payment_status === 'FAILED'
                        ? 'Payment Unverified / Failed'
                        : 'Awaiting Payment'}
                </div>
                <div className="text-sm font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatIDR(activeOrder ? activeOrder.paid_idr || activeOrder.total_idr : cartSummary.total)}
                </div>
                {lastChangeDue > 0 && (
                  <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    Change Due: {formatIDR(lastChangeDue)}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!activeOrder}
                onClick={handlePrintReceipt}
                className="min-h-[34px] px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                disabled={!activeOrder}
                onClick={() => setSendReceiptOpen(true)}
                className="min-h-[34px] px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Receipt</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* MODAL: Variant, Modifiers, Special Note, Item Discount & Price Override */}
      {customizingProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{customizingProduct.name}</h4>
                <div className="text-xs font-mono text-slate-500">{customizingProduct.sku} · Base {formatIDR(customizingProduct.selling_price_idr)}</div>
              </div>
              <button type="button" onClick={() => setCustomizingProduct(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            {customizingProduct.variants.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Variant / Portion</div>
                <div className="grid grid-cols-2 gap-2">
                  {customizingProduct.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setModalVariantId(v.id)}
                      className={`p-2 rounded-md border text-left text-xs ${
                        modalVariantId === v.id
                          ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="font-semibold">{v.variant_name}</div>
                      <div className="font-mono text-[11px] text-slate-500">+{formatIDR(v.price_delta_idr)}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {customizingProduct.modifiers.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Modifiers & Add-Ons</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {customizingProduct.modifiers.map((m) => {
                    const checked = modalModifierIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className={`p-2 rounded-md border flex items-center justify-between gap-2 text-xs cursor-pointer ${
                          checked ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/40' : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setModalModifierIds((prev) => (e.target.checked ? [...prev, m.id] : prev.filter((x) => x !== m.id)));
                            }}
                          />
                          <span className="truncate">{m.modifier_name}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">+{formatIDR(m.price_delta_idr)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pos-item-quantity" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Quantity</label>
                <input
                  id="pos-item-quantity"
                  type="number"
                  min={1}
                  value={modalQty}
                  onChange={(e) => setModalQty(Math.max(1, Number(e.target.value || 1)))}
                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="pos-item-discount" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Item Discount (IDR)</label>
                <input
                  id="pos-item-discount"
                  type="number"
                  min={0}
                  value={modalItemDisc}
                  onChange={(e) => setModalItemDisc(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[34px] px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pos-kitchen-instructions" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Kitchen Special Instructions</label>
              <input
                id="pos-kitchen-instructions"
                type="text"
                value={modalNote}
                onChange={(e) => setModalNote(e.target.value)}
                placeholder="e.g. No MSG, sambal on the side, extra crispy"
                className="w-full min-h-[34px] px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
              />
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Price Override (Authorized Roles: {catalog.settings.price_override_roles})
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="pos-override-price" className="mb-1 block text-[11px] text-slate-600 dark:text-slate-400">
                    New unit price (IDR)
                  </label>
                  <input
                    id="pos-override-price"
                    type="number"
                    value={modalOverridePrice}
                    onChange={(e) => setModalOverridePrice(e.target.value)}
                    className="min-h-[34px] w-full px-2.5 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="pos-override-reason" className="mb-1 block text-[11px] text-slate-600 dark:text-slate-400">
                    Reason for change
                  </label>
                  <input
                    id="pos-override-reason"
                    type="text"
                    value={modalOverrideReason}
                    onChange={(e) => setModalOverrideReason(e.target.value)}
                    className="min-h-[34px] w-full px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCustomizeModal}
                className="px-4 py-1.5 text-xs font-semibold rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                {customizingCartUid ? 'Update Line Item' : 'Add to Cart'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Order Discount & Promo Code (F3) */}
      {discountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Apply Order Discount (F3)</h4>
              <button type="button" onClick={() => setDiscountModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Discount Type</label>
                <select
                  value={orderDiscountType}
                  onChange={(e) => setOrderDiscountType(e.target.value as typeof orderDiscountType)}
                  className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="NONE">None</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED">Fixed Value (IDR)</option>
                  <option value="PROMO_CODE">Promo Code (WELCOME10 / HEMAT15)</option>
                  <option value="MEMBER">Loyalty Member Discount (%)</option>
                  <option value="BUNDLE">Bundle Adjustment (IDR)</option>
                </select>
              </div>
              {orderDiscountType === 'PROMO_CODE' ? (
                <div>
                  <label htmlFor="pos-promo-code" className="block font-medium text-slate-600 dark:text-slate-400 mb-1">Promo Code</label>
                  <input
                    id="pos-promo-code"
                    type="text"
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value)}
                    placeholder="WELCOME10 or HEMAT15"
                    className="w-full min-h-[34px] px-2.5 py-1 font-mono uppercase border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              ) : orderDiscountType !== 'NONE' ? (
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {orderDiscountType === 'PERCENTAGE' || orderDiscountType === 'MEMBER' ? 'Discount %' : 'Amount (IDR)'}
                  </label>
                  <input
                    type="number"
                    value={orderDiscountValue}
                    onChange={(e) => setOrderDiscountValue(Number(e.target.value || 0))}
                    className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              ) : null}
              <div className="text-[11px] text-slate-500">
                Cashier threshold: max {catalog.settings.max_cashier_discount_pct}% or {formatIDR(catalog.settings.max_cashier_discount_idr)}. Higher discounts require Outlet Manager / Owner role.
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDiscountModalOpen(false)} className="px-4 py-1.5 text-xs font-semibold rounded-md bg-blue-700 text-white">
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Order Note */}
      {noteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Order Instructions & Kitchen Note</h2>
            <label htmlFor="pos-order-notes" className="sr-only">Order instructions and kitchen note</label>
            <textarea
              id="pos-order-notes"
              rows={3}
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Cutlery request, delivery drop-off instructions, allergen alert..."
              className="w-full p-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNoteModalOpen(false)} className="px-4 py-1.5 text-xs font-semibold rounded-md bg-blue-700 text-white">
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Held Orders Queue */}
      {holdDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-lg w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Held Orders Queue ({heldOrders.length})</h2>
              <button type="button" onClick={() => setHoldDrawerOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            {heldOrders.length === 0 ? (
              <div className="text-xs text-slate-500 py-6 text-center">No orders currently on HOLD for this outlet.</div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {heldOrders.map((ho) => (
                  <div key={ho.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono font-bold">{ho.order_number}</div>
                      <div className="text-[11px] text-slate-500">
                        {ho.channel_code} · {ho.table_or_queue_no || 'No table'} · {formatIDR(ho.total_idr)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleResumeHeldOrder(ho.id)}
                      className="px-3 py-1.5 text-xs font-semibold rounded bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      Resume Order
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Refund / Cancellation (F5) */}
      {refundModalOpen && activeOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Process Refund / Cancellation</h2>
              <button type="button" onClick={() => setRefundModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Order #{activeOrder.order_number} · Paid {formatIDR(activeOrder.paid_idr)} · Already Refunded {formatIDR(activeOrder.refunded_idr)}
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-medium mb-1">Refund Type</label>
                <select
                  value={refundType}
                  onChange={(e) => setRefundType(e.target.value as 'FULL' | 'PARTIAL' | 'CANCELLATION')}
                  className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="PARTIAL">Partial Refund</option>
                  <option value="FULL">Full Refund</option>
                  <option value="CANCELLATION">Order Cancellation (Post-Payment)</option>
                </select>
              </div>
              {refundType === 'PARTIAL' && (
                <div>
                  <label className="block font-medium mb-1">Refund Amount (IDR)</label>
                  <input
                    type="number"
                    value={refundAmt}
                    onChange={(e) => setRefundAmt(e.target.value)}
                    className="w-full min-h-[34px] px-2.5 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium mb-1">Refund Method</label>
                <select
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value)}
                  className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                >
                  <option value="CASH">Cash Drawer Payout</option>
                  <option value="QRIS">QRIS / Gateway Reversal</option>
                  <option value="BANK_TRANSFER">Bank Transfer Reversal</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Mandatory Reason</label>
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={refundRestock} onChange={(e) => setRefundRestock(e.target.checked)} />
                <span>{activeRole === 'CASHIER'
                  ? 'Restock unopened or reusable items'
                  : 'Restock unopened/reusable BOM ingredients & reverse COGS'}</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRefundModalOpen(false)} className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700">
                Cancel
              </button>
              <button type="button" onClick={handleExecuteRefund} disabled={busy} className="px-4 py-1.5 text-xs font-semibold rounded bg-rose-600 text-white hover:bg-rose-700">
                {activeRole === 'CASHIER' ? 'Confirm refund' : 'Confirm Refund & GL Reversal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Quick Add Customer */}
      {customerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Register Loyalty Customer</h2>
              <button type="button" onClick={() => setCustomerModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label htmlFor="pos-customer-name" className="mb-1 block text-[11px] text-slate-600 dark:text-slate-400">Full name</label>
              <input id="pos-customer-name" type="text" value={newCustomerForm.name} onChange={(e) => setNewCustomerForm((p) => ({ ...p, name: e.target.value }))} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="pos-customer-phone" className="mb-1 block text-[11px] text-slate-600 dark:text-slate-400">WhatsApp or phone</label>
              <input id="pos-customer-phone" type="text" placeholder="+62..." value={newCustomerForm.phone} onChange={(e) => setNewCustomerForm((p) => ({ ...p, phone: e.target.value }))} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="pos-customer-email" className="mb-1 block text-[11px] text-slate-600 dark:text-slate-400">Email address</label>
              <input id="pos-customer-email" type="email" value={newCustomerForm.email} onChange={(e) => setNewCustomerForm((p) => ({ ...p, email: e.target.value }))} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="pos-customer-tier" className="mb-1 block text-[11px] text-slate-600 dark:text-slate-400">Loyalty tier</label>
              <select id="pos-customer-tier" value={newCustomerForm.tier} onChange={(e) => setNewCustomerForm((p) => ({ ...p, tier: e.target.value }))} className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950">
                <option value="BRONZE">BRONZE</option>
                <option value="SILVER">SILVER</option>
                <option value="GOLD">GOLD</option>
                <option value="CORPORATE">CORPORATE</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCustomerModalOpen(false)} className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="button" onClick={handleCreateCustomer} className="px-4 py-1.5 rounded bg-blue-700 text-white font-semibold">Save Customer</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Printable Thermal Receipt Preview */}
      {receiptModalOpen && activeOrder && activeReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-sm w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Thermal Receipt Preview</h2>
              <button type="button" onClick={() => setReceiptModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 p-4 rounded font-mono text-[11px] space-y-2 text-slate-800 dark:text-slate-200">
              <div className="text-center border-b border-dashed border-slate-300 dark:border-slate-700 pb-2">
                <div className="font-bold text-xs">NusaQSR — {activeOrder.outlet_name}</div>
                <div>Receipt: {activeReceipt.receipt_number}</div>
                <div>Order: {activeOrder.order_number} · {activeOrder.channel_code}</div>
                <div>Reprints: {activeReceipt.reprint_count}</div>
              </div>
              <div className="space-y-1 border-b border-dashed border-slate-300 dark:border-slate-700 pb-2">
                {activeOrder.items.map((it) => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <span>{it.qty}x {it.product_name}</span>
                    <span className="tabular-nums shrink-0">{formatIDR(it.line_net_idr)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-0.5">
                <div className="flex justify-between"><span>Subtotal</span><span>{formatIDR(activeOrder.subtotal_idr)}</span></div>
                <div className="flex justify-between"><span>Discount</span><span>-{formatIDR(activeOrder.total_discount_idr)}</span></div>
                <div className="flex justify-between"><span>Tax ({activeOrder.tax_rate_pct}%)</span><span>{formatIDR(activeOrder.tax_idr)}</span></div>
                <div className="flex justify-between font-bold text-xs pt-1 border-t border-slate-300 dark:border-slate-700">
                  <span>TOTAL</span><span>{formatIDR(activeOrder.total_idr)}</span>
                </div>
                <div className="flex justify-between"><span>PAID ({activeOrder.payment_status})</span><span>{formatIDR(activeOrder.paid_idr)}</span></div>
              </div>
              <div className="text-center pt-2 text-[10px] text-slate-500">Thank you for dining with NusaQSR!</div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReceiptModalOpen(false)} className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700">Close</button>
              <button type="button" onClick={() => window.print()} className="px-4 py-1.5 text-xs font-semibold rounded bg-blue-700 text-white inline-flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5" /> Print 80mm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Send Digital Receipt (Email / WhatsApp) */}
      {sendReceiptOpen && activeOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-sm w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Send Digital Receipt</h2>
              <button type="button" onClick={() => setSendReceiptOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSendChannel('WHATSAPP')}
                className={`py-2 px-3 rounded border inline-flex items-center justify-center gap-1.5 font-medium ${
                  sendChannel === 'WHATSAPP' ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
              </button>
              <button
                type="button"
                onClick={() => setSendChannel('EMAIL')}
                className={`py-2 px-3 rounded border inline-flex items-center justify-center gap-1.5 font-medium ${
                  sendChannel === 'EMAIL' ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Mail className="w-3.5 h-3.5" /> Email
              </button>
            </div>
            <label htmlFor="pos-receipt-recipient" className="block text-[11px] text-slate-600 dark:text-slate-400">
              {sendChannel === 'WHATSAPP' ? 'WhatsApp number' : 'Email address'}
            </label>
            <input
              id="pos-receipt-recipient"
              type="text"
              value={sendRecipient}
              onChange={(e) => setSendRecipient(e.target.value)}
              placeholder={sendChannel === 'WHATSAPP' ? '+62812...' : 'customer@email.com'}
              className="w-full min-h-[34px] px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded bg-slate-50 dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSendReceiptOpen(false)} className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700">Cancel</button>
              <button type="button" onClick={handleSendReceiptDispatch} className="px-4 py-1.5 rounded bg-blue-700 text-white font-semibold">
                Dispatch Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
