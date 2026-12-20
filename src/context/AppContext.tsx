"use client";

import React, { createContext, useState, useContext, ReactNode, useEffect, useCallback, useRef } from 'react';
import { showError, showSuccess } from '@/utils/toast';
import i18n from '@/lib/i18n';
import { supabase, DEFAULT_SETTINGS_USER_ID } from '@/lib/supabase';
import { useTheme } from '@/components/ThemeProvider';

import { toISODate, toISODatetime, extractDateOnly } from '@/utils/formatters';
import { 
  processPendingTelegramUpdates, 
  sendTelegramSlipApprovedMessage, 
  sendTelegramSlipDeclinedMessage,
  sendNightlyExecutiveBriefing,
  sendAutomatedCreditReminder,
  sendAutoTransferToCreditNotification,
} from '@/services/telegramService';
import { putStoreBatch, getStoreAll, STORES } from '@/lib/indexedDb';
import { BankNotification, parseBankNotificationPayload, deduplicateBankNotifications } from '@/utils/bankNotificationParser';
import { BANK_WEBHOOK_ROW_ID } from '@/components/BankNotificationsDialog';

export interface ProductFlavour {
  id?: string;
  name: string;
  barcode: string;
  price?: number;
}

export interface ProductUnit {
  name: string;
  price: number;
  conversion_factor: number;
  barcode: string;
  is_flavour?: boolean;
}

export interface Product {
  id: string;
  name_dv: string;
  name_en: string;
  price: number;
  original_price?: number; // Price before near-expiry clearance price drop
  cost_price?: number; // Latest cost from purchases
  last_purchase_date?: string; // Track when cost was updated
  image: string; // Can be URL or Base64
  barcode: string;
  item_code: string;
  expiry_date?: string;
  stock_shop: number;
  stock_godown: number;
  category: string;
  is_zero_tax: boolean;
  units?: ProductUnit[];
  flavours?: ProductFlavour[];
  extra_barcodes?: string[];
}

export interface Settlement {
  id: string;
  amount_paid: number;
  date: string;
  previous_outstanding: number;
  new_outstanding: number;
}

export interface TransferSlip {
  id: string;
  customer_id?: string;
  telegram_chat_id: number | string;
  customer_name: string;
  customer_phone?: string;
  file_id: string;
  file_url?: string;
  caption?: string;
  suggested_amount?: number | null;
  settled_amount?: number | null;
  status: 'pending' | 'confirmed' | 'rejected';
  settlement_id?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Customer {
  id: string;
  code: string;
  name_dv: string;
  name_en: string;
  phone: string;
  email: string;
  credit_limit: number;
  loyalty_points: number;
  outstanding_balance: number;
  telegram_chat_id?: number | null;
  allow_discount?: boolean;
  discount_percent?: number;
  settlement_history: Settlement[];
}

export interface CartItem extends Product {
  qty: number;
  selected_unit?: string;
  selected_flavour?: string;
  unit_price?: number;
  unit_conversion?: number;
}

export interface Cart {
  id: string;
  displayNumber: number;
  customer: Customer | null;
  items: CartItem[];
  createdAt?: string;
}

export interface ReturnItem {
  itemId: string; // CartItem id (product id)
  name: string;
  returnQty: number;
  unitPrice: number;
  unitConversion?: number;
  selectedUnit?: string;
  selectedFlavour?: string;
}

export interface ProcessReturnOptions {
  mode?: 'refund' | 'exchange';
  refundMethod?: 'cash' | 'credit' | 'transfer';
  exchangeItems?: CartItem[];
  paymentMethodForDiff?: 'cash' | 'credit' | 'transfer';
  tenderedAmount?: number;
  notes?: string;
}

export interface Sale {
  id: string;
  date: string;
  customer: Customer | null;
  customerId?: string;
  customer_id?: string;
  items: CartItem[];
  grandTotal: number;
  paymentMethod: 'cash' | 'credit' | 'card' | 'mobile' | 'transfer' | 'split' | 'return';
  paidAmount?: number;
  balance?: number;
  invoiceNumber?: string;
  splitDetails?: any[];
  created_at?: string;
}

export interface Quotation {
  id: string;
  quotation_number: string;
  date: string;
  valid_until: string;
  validity_days?: number;
  customer: Customer | null;
  customer_name?: string;
  customer_phone?: string;
  items: CartItem[];
  subtotal: number;
  tax_amount: number;
  grand_total: number;
  notes?: string;
  status: 'active' | 'converted' | 'expired';
  created_at?: string;
}

export interface Vendor {
  id: string;
  code: string;
  name_dv: string;
  name_en: string;
  contact_person: string;
  phone: string;
  email: string;
  tin_number: string;
  address: string;
  notes: string;
  created_at?: string;
  updated_at?: string;
}

export interface ProductPriceUpdate {
  product: Product;
  newCostPrice: number;
  currentSellingPrice: number;
  recommendedSellingPrice: number;
}

export interface PurchaseItem {
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number; // Cost price per unit
  subtotal: number; // quantity * unit_price
  gst_amount: number; // subtotal * gst_rate
  total: number; // subtotal + gst_amount
  is_zero_tax?: boolean;
}

export interface Purchase {
  id: string;
  date: string;
  vendor: string; // Legacy field for backward compatibility
  vendorId?: string; // New field to reference Vendor by ID
  vendorName?: string; // Optional vendor name field
  billNumber: string;
  amount: number; // For legacy purchases or calculated from items
  gstAmount: number; // For legacy purchases or calculated from items
  description: string;
  items?: PurchaseItem[]; // Product line items (new purchases)
  subtotal?: number; // Sum of all item subtotals
}

export type ExpenseCategory = 'electricity' | 'zakat_al_mal' | 'naalu' | 'disposal_charge' | 'other';

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  paymentMethod: 'cash' | 'card' | 'transfer' | 'other';
  referenceNumber?: string;
  notes?: string;
  recordedBy?: string;
  createdAt?: string;
}

export interface ShopTimeSlot {
  open: string;
  close: string;
}

export type DayOfWeekKey =
  | 'sunday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday';

export type WeeklyOpeningHours = Record<
  DayOfWeekKey,
  {
    enabled: boolean;
    slots: ShopTimeSlot[];
  }
>;

export interface ShopSettings {
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  shopEmail: string;
  tinNumber?: string;
  currency: string;
  taxRate: number;
  receiptHeader: string;
  receiptFooter: string;
  logo: string; // Base64 or URL
  enableCardPayment: boolean;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  telegramGroupChatId?: string | number;
  telegramGroupTitle?: string;
  posShortcuts?: Partial<Record<string, string>>; // Custom POS keyboard shortcuts (synced to cloud)
  onlineShopEnabled?: boolean;
  onlineShopClosedMessage?: string;
  onlineShopScheduleEnabled?: boolean;
  onlineShopOpenTime?: string;
  onlineShopCloseTime?: string;
  onlineShopWeeklyHours?: WeeklyOpeningHours;
  fridayCashDiscountEnabled?: boolean;
  fridayCashDiscountPercent?: number;
  fridayCashDiscountMinAmount?: number;
}

interface AccountingSettings {
  fiscalYearStart: string;
  accountingMethod: string;
  taxCalculation: string;
  defaultPaymentTerms: string;
  enableCreditSales: boolean;
  creditLimit: number;
  latePaymentFee: number;
  latePaymentGracePeriod: number;
}

interface SoftwareSettings {
  language: string;
  dateFormat: string;
  timeFormat: string;
  theme: string;
  autoBackup: boolean;
  backupFrequency: string;
  dataRetentionPeriod: number;
  enableAnalytics: boolean;
  enableNotifications: boolean;
  storageCdnUrl?: string;
}

interface GeneralSettings {
  appName: string;
  appVersion: string;
  enableMultiCart: boolean;
  maxCarts: number;
  barcodeScannerEnabled: boolean;
  receiptPrinterEnabled: boolean;
  defaultDiscount: number;
  enableLoyaltyProgram: boolean;
  loyaltyAmountPerPoint: number;
  loyaltyPointsValue: number;
  loyaltyMinRedeemPoints: number;
  enableCustomerDisplay: boolean;
  customerDisplayIdleTimeout: number;
  customerDisplayOffers: CustomerDisplayOffer[];
  geminiApiKey?: string;
  geminiModel?: string;
}

export interface CustomerDisplayOffer {
  id: string;
  type: 'image' | 'text';
  image?: string;
  title?: string;
  subtitle?: string;
  priceText?: string;
}

interface ReportSettings {
  defaultReportType: string;
  defaultTimeRange: string;
  includeZeroSales: boolean;
  includeReturns: boolean;
  includeDiscounts: boolean;
  includeTaxes: boolean;
  groupBy: string;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  reportFormat: 'pdf' | 'excel' | 'csv';
  includeCharts: boolean;
  invoiceHeader: string;
  invoiceFooter: string;
  quotationHeader: string;
  quotationFooter: string;
  customerOutstandingHeader: string;
  customerOutstandingFooter: string;
  showLogo: boolean;
  showContactInfo: boolean;
}

interface PrintSettings {
  printReceiptOnCheckout: boolean;
  printMode: 'auto' | 'ask' | 'off';
  printerName: string;
  thermalPrinterWidth: '58mm' | '80mm';
  enableDirectPrint: boolean;
  useQzTray: boolean;
}

interface TelegramSettings {
  botToken: string;
  botUsername: string;
  enabled?: boolean;
  autoSendPaymentReceipts: boolean;
  autoSendSaleReceipts: boolean;
  webhookUrl: string;
  ownerChatId?: string | number;
  groupChatId?: string | number;
  autoExecutiveBriefing?: boolean;
  autoCreditReminderThreshold?: boolean;
  creditReminderThresholdPct?: number; // e.g. 90
  autoMonthlyCreditReminder?: boolean;
  lastMonthlyReminderSentMonth?: string;
  lastNightlyBriefingDate?: string;
}

export interface AppSettings {
  shop: ShopSettings;
  accounting: AccountingSettings;
  software: SoftwareSettings;
  general: GeneralSettings;
  reports: ReportSettings;
  printing: PrintSettings;
  telegram: TelegramSettings;
}

interface AppContextType {
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  sales: Sale[];
  setSales: React.Dispatch<React.SetStateAction<Sale[]>>;
  favoriteProductIds: string[];
  setFavoriteProductIds: React.Dispatch<React.SetStateAction<string[]>>;
  toggleFavoriteProduct: (productId: string) => Promise<void>;
  isFavoriteProduct: (productId: string) => boolean;
  syncFavoritesToCloud: (newIds: string[]) => Promise<void>;
  getTopProducts: (limit: number) => Product[];
  settings: AppSettings;
  updateSettings: (category: keyof AppSettings, settings: any) => void;
  getNextCustomerCode: () => string;
  getNextProductCode: () => string;
  clearCart: (cartId: string) => void;
  updateStock: (productId: string, newStock: number, location?: 'shop' | 'godown') => Promise<void>;
  updateProduct: (updatedProduct: Product) => Promise<void>;
  bulkUpdateProductNamesDv: (updates: Array<{ id: string; name_dv: string }>) => Promise<number>;
  addProduct: (product: Product) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  bulkDeleteProducts: (productIds: string[]) => Promise<void>;
  bulkImportProducts: (importedProducts: Product[], onProgress?: (percent: number, count: number) => void) => Promise<void>;
  transferStock: (productId: string, from: 'shop' | 'godown', to: 'shop' | 'godown', amount: number) => Promise<void>;
  openCarts: Map<string, Cart>;
  setOpenCarts: React.Dispatch<React.SetStateAction<Map<string, Cart>>>;
  activeCartId: string;
  setActiveCartId: React.Dispatch<React.SetStateAction<string>>;
  awardLoyaltyPoints: (customerId: string, points: number) => Promise<void>;
  redeemLoyaltyPoints: (customerId: string, points: number) => Promise<void>;
  updateCustomerBalance: (customerId: string, amount: number) => Promise<void>;
  addSettlement: (customerId: string, settlement: Settlement) => Promise<void>;
  purchases: Purchase[];
  addPurchase: (purchase: Purchase, updateStock?: boolean) => Promise<void>;
  updatePurchase: (purchase: Purchase, updateStock?: boolean) => Promise<void>;
  deletePurchase: (purchaseId: string) => Promise<void>;
  editingPurchase: Purchase | null;
  setEditingPurchase: (purchase: Purchase | null) => void;
  vendors: Vendor[];
  setVendors: React.Dispatch<React.SetStateAction<Vendor[]>>;
  addVendor: (vendor: Vendor) => Promise<void>;
  updateVendor: (vendor: Vendor) => Promise<void>;
  deleteVendor: (vendorId: string) => Promise<void>;
  clearAllData: () => Promise<void>;
  getNextVendorCode: () => string;
  updateProductCostPrice: (productId: string, newCost: number, purchaseDate: string) => Promise<void>;
  calculateProfitMargin: (product: Product) => number;
  addSale: (sale: Sale) => Promise<Sale>;
  updateSale: (sale: Sale) => Promise<void>;
  deleteSale: (saleId: string) => Promise<void>;
  broadcastLiveSync: (event: string, payload: any) => void;
  processReturn: (originalSale: Sale, returnItems: ReturnItem[], options?: ProcessReturnOptions) => Promise<Sale | undefined>;
  addCustomer: (customer: Customer) => Promise<Customer | void>;
  updateCustomer: (customer: Customer) => Promise<void>;
  pendingTransfers: any[];
  addPendingTransfer: (transfer: any) => void;
  resolvePendingTransfer: (id: string, action: 'cash' | 'credit', silent?: boolean) => Promise<void>;
  autoResolveExpiredPendingTransfers: () => Promise<void>;
  convertAllPendingToCredit: () => Promise<void>;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  isPurchaseWindowOpen: boolean;
  setIsPurchaseWindowOpen: (open: boolean) => void;
  isPurchaseWindowMinimized: boolean;
  setIsPurchaseWindowMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  refreshCustomers: (showToast?: boolean) => Promise<void>;
  refreshProducts: (showToast?: boolean) => Promise<Product[] | undefined>;
  refreshGSTData: (showToast?: boolean) => Promise<void>;
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
  addExpense: (expense: Expense) => Promise<void>;
  updateExpense: (expense: Expense) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  transferSlips: TransferSlip[];
  pendingSlipsCount: number;
  fetchTransferSlips: () => Promise<void>;
  confirmTransferSlip: (slipId: string, amountPaid: number) => Promise<boolean>;
  rejectTransferSlip: (slipId: string, reason: string) => Promise<boolean>;
  addTransferSlip: (slip: Partial<TransferSlip>) => Promise<TransferSlip | null>;
  loadSalesForDateRange: (startDate: string, endDate: string) => Promise<void>;
  bankNotifications: BankNotification[];
  activeTopBankAlert: BankNotification | null;
  unclaimedBankNotificationsCount: number;
  verifyBankNotification: (id: string, matchedCustomerName?: string) => void;
  dismissBankNotification: (id: string) => void;
  clearVerifiedBankNotifications: () => void;
  simulateBankNotification: (payload: { title: string; body: string; timestamp: number }) => Promise<void>;
  syncBankWebhooksFromCloud: () => Promise<void>;
  quotations: Quotation[];
  addQuotation: (quotation: Quotation) => Promise<void>;
  updateQuotation: (quotation: Quotation) => Promise<void>;
  deleteQuotation: (id: string) => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppContextProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { setTheme } = useTheme();
  
  const [products, setProducts] = useState<Product[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_pos_products');
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.error('Error reading cached_pos_products', e);
      }
    }
    return [];
  });

  const [customers, setCustomers] = useState<Customer[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_pos_customers');
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.error('Error reading cached_pos_customers', e);
      }
    }
    return [];
  });

  const normalizeSaleRecord = (s: any, allCustomers?: Customer[]): Sale => {
    const method = String(s.paymentMethod || s.payment_method || 'cash').toLowerCase() as any;
    const isCredit = method === 'credit' || (method === 'split' && Number(s.balance ?? s.paidAmount !== undefined ? (Number(s.grandTotal ?? s.grand_total ?? 0) - Number(s.paidAmount || 0)) : 0) > 0);
    const rawDate = s.date || s.created_at || new Date().toISOString();
    
    let invNum = s.invoiceNumber || s.invoice_number;
    // If invoice number is missing or is a raw UUID, format clean invoice number
    if (!invNum || (invNum.length > 25 && invNum.includes('-'))) {
      const d = new Date(rawDate);
      const validDate = isNaN(d.getTime()) ? new Date() : d;
      const yr = validDate.getFullYear().toString().slice(-2);
      const mo = (validDate.getMonth() + 1).toString().padStart(2, '0');
      const seq = String(s.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '001';
      invNum = `${isCredit ? 'CRINV' : 'INV'}/${yr}/${mo}/${seq}`;
    }

    let items = s.items;
    if (typeof items === 'string') {
      try { items = JSON.parse(items); } catch { items = []; }
    }

    let splitDetails = s.splitDetails || s.split_details;
    if (typeof splitDetails === 'string') {
      try { splitDetails = JSON.parse(splitDetails); } catch { splitDetails = null; }
    }

    let customer = s.customer;
    if (!customer && (s.customer_id || s.customerId) && allCustomers) {
      const cId = s.customer_id || s.customerId;
      customer = allCustomers.find(c => c.id.toLowerCase() === String(cId).toLowerCase()) || null;
    }

    return {
      ...s,
      id: s.id || crypto.randomUUID(),
      date: rawDate,
      customer,
      items: Array.isArray(items) ? items : [],
      grandTotal: Number(s.grandTotal ?? s.grand_total ?? 0),
      paymentMethod: method,
      paidAmount: s.paidAmount !== undefined ? Number(s.paidAmount) : (s.paid_amount !== undefined ? Number(s.paid_amount) : 0),
      balance: s.balance !== undefined ? Number(s.balance) : (s.paid_amount !== undefined ? Math.max(0, Number(s.grand_total || 0) - Number(s.paid_amount || 0)) : 0),
      invoiceNumber: invNum,
      splitDetails,
    };
  };

  const [sales, setSales] = useState<Sale[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_pos_sales');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            return parsed.map(s => {
              const method = String(s.paymentMethod || s.payment_method || 'cash').toLowerCase() as any;
              const isCredit = method === 'credit' || (method === 'split' && Number(s.balance ?? 0) > 0);
              const rawDate = s.date || s.created_at || new Date().toISOString();
              let invNum = s.invoiceNumber || s.invoice_number;
              if (!invNum || (invNum.length > 25 && invNum.includes('-'))) {
                const d = new Date(rawDate);
                const validDate = isNaN(d.getTime()) ? new Date() : d;
                const yr = validDate.getFullYear().toString().slice(-2);
                const mo = (validDate.getMonth() + 1).toString().padStart(2, '0');
                const seq = String(s.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '001';
                invNum = `${isCredit ? 'CRINV' : 'INV'}/${yr}/${mo}/${seq}`;
              }
              return {
                ...s,
                id: s.id || crypto.randomUUID(),
                date: rawDate,
                paymentMethod: method,
                invoiceNumber: invNum,
                grandTotal: Number(s.grandTotal ?? s.grand_total ?? 0),
                paidAmount: Number(s.paidAmount ?? s.paid_amount ?? 0),
                balance: Number(s.balance ?? 0),
                items: Array.isArray(s.items) ? s.items : (typeof s.items === 'string' ? JSON.parse(s.items || '[]') : []),
              };
            });
          }
        }
      } catch (e) {
        console.error('Error reading cached_pos_sales', e);
      }
    }
    return [];
  });

  const [isInitialDataLoaded, setIsInitialDataLoaded] = useState(false);

  const [purchases, setPurchases] = useState<Purchase[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_pos_purchases');
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.error('Error reading cached_pos_purchases', e);
      }
    }
    return [];
  });

  const [vendors, setVendors] = useState<Vendor[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_pos_vendors');
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.error('Error reading cached_pos_vendors', e);
      }
    }
    return [];
  });
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('app_expenses');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            const mockIds = ['exp-1', 'exp-2', 'exp-3', 'exp-4'];
            return parsed.filter((e: any) => !mockIds.includes(e.id));
          }
        }
      } catch (e) {
        console.error('Error parsing app_expenses', e);
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('app_expenses', JSON.stringify(expenses));
    }
  }, [expenses]);

  // Dual-layer caching: debounced fast localStorage sync + quota-free IndexedDB local-first persistence
  useEffect(() => {
    if (typeof window === 'undefined' || products.length === 0) return;
    const timer = setTimeout(() => {
      try { localStorage.setItem('cached_pos_products', JSON.stringify(products)); } catch (e) {}
      putStoreBatch(STORES.PRODUCTS, products).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [products]);

  useEffect(() => {
    if (typeof window === 'undefined' || customers.length === 0) return;
    const timer = setTimeout(() => {
      try { localStorage.setItem('cached_pos_customers', JSON.stringify(customers)); } catch (e) {}
      putStoreBatch(STORES.CUSTOMERS, customers).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [customers]);

  useEffect(() => {
    if (typeof window === 'undefined' || sales.length === 0) return;
    const timer = setTimeout(() => {
      try { localStorage.setItem('cached_pos_sales', JSON.stringify(sales)); } catch (e) {}
      putStoreBatch(STORES.SALES, sales).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [sales]);

  useEffect(() => {
    if (typeof window === 'undefined' || purchases.length === 0) return;
    const timer = setTimeout(() => {
      try { localStorage.setItem('cached_pos_purchases', JSON.stringify(purchases)); } catch (e) {}
      putStoreBatch(STORES.PURCHASES, purchases).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [purchases]);

  useEffect(() => {
    if (typeof window === 'undefined' || vendors.length === 0) return;
    const timer = setTimeout(() => {
      try { localStorage.setItem('cached_pos_vendors', JSON.stringify(vendors)); } catch (e) {}
      putStoreBatch(STORES.VENDORS, vendors).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [vendors]);

  // IndexedDB Initial Fallback Hydration (rescues cold boots if localStorage quota was reached)
  useEffect(() => {
    const hydrateFromIndexedDb = async () => {
      try {
        if (products.length === 0) {
          const dbProds = await getStoreAll<Product>(STORES.PRODUCTS);
          if (dbProds && dbProds.length > 0) setProducts(dbProds);
        }
        if (customers.length === 0) {
          const dbCusts = await getStoreAll<Customer>(STORES.CUSTOMERS);
          if (dbCusts && dbCusts.length > 0) setCustomers(dbCusts);
        }
        if (sales.length === 0) {
          const dbSales = await getStoreAll<Sale>(STORES.SALES);
          if (dbSales && dbSales.length > 0) setSales(dbSales);
        }
      } catch (e) {
        console.warn('IndexedDB initial hydration note:', e);
      }
    };
    hydrateFromIndexedDb();
  }, []);

  // Offline Sync Queue Helper
  const queueOfflineAction = (type: string, payload: any) => {
    if (typeof window === 'undefined') return;
    try {
      const existing = JSON.parse(localStorage.getItem('pos_offline_queue') || '[]');
      existing.push({ id: crypto.randomUUID(), type, payload, timestamp: Date.now() });
      localStorage.setItem('pos_offline_queue', JSON.stringify(existing));
    } catch (e) {
      console.error('Error queuing offline action:', e);
    }
  };

  // Realtime Live Sync Broadcast Helper (Zero-latency peer-to-peer over Supabase WebSocket)
  const broadcastLiveSync = useCallback((event: string, payload: any) => {
    if (!supabase) return;
    try {
      supabase.channel('pos_realtime_mesh_channel').send({
        type: 'broadcast',
        event,
        payload
      }).catch(err => {
        console.warn(`[Live Mesh Broadcast ${event}] Warning:`, err);
      });
    } catch (e) {
      console.warn(`[Live Mesh Broadcast ${event}] Exception:`, e);
    }
  }, []);

  // Cross-device Favorite Products State & Cloud Synchronization
  const [favoriteProductIds, setFavoriteProductIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('favorite_products');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error('Error parsing favorite_products', e);
        }
      }
    }
    return [];
  });

  const favoriteProductIdsRef = useRef<string[]>(favoriteProductIds);
  useEffect(() => {
    favoriteProductIdsRef.current = favoriteProductIds;
  }, [favoriteProductIds]);

  const syncFavoritesToCloud = useCallback(async (newIds: string[]) => {
    if (!supabase) return;
    try {
      // 1. Instant Realtime broadcast to other open devices
      try {
        supabase.channel('settings_realtime_sync_channel').send({
          type: 'broadcast',
          event: 'favorites_updated',
          payload: { productIds: newIds }
        });
      } catch (bcErr) {
        console.warn('Realtime broadcast warning for favorites:', bcErr);
      }

      // 2. Persist to public.settings in Supabase
      const { data: existingRows } = await supabase
        .from('settings')
        .select('id, settings')
        .eq('category', 'favorites')
        .limit(1);

      const existing = existingRows && existingRows.length > 0 ? existingRows[0] : null;
      const payload = {
        category: 'favorites',
        settings: { product_ids: newIds, updated_at: new Date().toISOString() },
        updated_at: new Date().toISOString()
      };

      if (existing?.id) {
        await supabase.from('settings').update(payload).eq('id', existing.id);
      } else {
        const authUser = (await supabase.auth.getUser())?.data?.user;
        await supabase.from('settings').insert({
          ...payload,
          id: crypto.randomUUID(),
          user_id: authUser?.id || DEFAULT_SETTINGS_USER_ID
        });
      }
    } catch (err) {
      console.error('Error syncing favorites to Supabase:', err);
      queueOfflineAction('sync_favorites', newIds);
    }
  }, []);

  const toggleFavoriteProduct = useCallback(async (productId: string) => {
    const current = favoriteProductIdsRef.current;
    const next = current.includes(productId)
      ? current.filter(id => id !== productId)
      : [...current, productId];

    favoriteProductIdsRef.current = next;
    setFavoriteProductIds(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('favorite_products', JSON.stringify(next));
    }
    await syncFavoritesToCloud(next);
  }, [syncFavoritesToCloud]);

  const isFavoriteProduct = useCallback((productId: string) => {
    return favoriteProductIdsRef.current.includes(productId);
  }, []);

  const processOfflineQueue = useCallback(async () => {
    if (typeof window === 'undefined' || !navigator.onLine || !supabase) return;
    try {
      const queue = JSON.parse(localStorage.getItem('pos_offline_queue') || '[]');
      if (!queue || queue.length === 0) return;
      
      console.log(`[Offline Sync] Processing ${queue.length} offline actions...`);
      const remaining: any[] = [];
      
      for (const item of queue) {
        try {
          if (item.type === 'insert_sale') {
            await supabase.from('sales').upsert([item.payload]);
          } else if (item.type === 'update_sale') {
            const { id, ...restPayload } = item.payload;
            const { error } = await supabase.from('sales').update(restPayload).eq('id', id);
            if (error) {
              const { invoice_number: _inv, split_details: _split, ...corePayload } = restPayload;
              await supabase.from('sales').update(corePayload).eq('id', id);
            }
          } else if (item.type === 'insert_purchase' || item.type === 'update_purchase') {
            await supabase.from('purchases').upsert([item.payload]);
          } else if (item.type === 'update_stock') {
            await supabase.from('products').update({ stock_shop: item.payload.stock_shop, updated_at: new Date().toISOString() }).eq('id', item.payload.id);
          } else if (item.type === 'update_customer_balance') {
            await supabase.from('customers').update({ outstanding_balance: item.payload.newBalance, updated_at: item.payload.updatedAt || new Date().toISOString() }).eq('id', item.payload.customerId);
          } else if (item.type === 'add_settlement') {
            await supabase.from('settlements').insert([item.payload]);
          } else if (item.type === 'sync_favorites') {
            await syncFavoritesToCloud(item.payload);
          }
        } catch (err) {
          console.error('[Offline Sync] Failed to sync item:', item, err);
          remaining.push(item);
        }
      }
      
      localStorage.setItem('pos_offline_queue', JSON.stringify(remaining));
      if (remaining.length < queue.length) {
        console.log(`[Offline Sync] Synchronized ${queue.length - remaining.length} actions to cloud.`);
      }
    } catch (e) {
      console.error('[Offline Sync] Error processing offline queue:', e);
    }
  }, [syncFavoritesToCloud]);

  const [transferSlips, setTransferSlips] = useState<TransferSlip[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('pos_transfer_slips');
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.error('Error parsing pos_transfer_slips', e);
      }
    }
    return [];
  });

  const pendingSlipsCount = transferSlips.filter(s => s.status === 'pending').length;

  const fetchTransferSlips = useCallback(async () => {
    try {
      if (!supabase) return;
      // Egress optimization: Only fetch pending slips or slips from the last 7 days
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('transfer_slips')
        .select('*')
        .or(`created_at.gte.${sevenDaysAgo},status.eq.pending,status.eq.system_config`)
        .order('created_at', { ascending: false })
        .limit(30);

      if (!error && data) {
        // Extract group config if stored in transfer_slips
        const configRow = data.find((item: any) => item.status === 'system_config' && item.file_id === 'group_config');
        if (configRow?.telegram_chat_id) {
          setSettings((prev) => ({
            ...prev,
            shop: {
              ...prev.shop,
              telegramGroupChatId: prev.shop.telegramGroupChatId || configRow.telegram_chat_id,
              telegramGroupTitle: prev.shop.telegramGroupTitle || configRow.customer_name || 'B BACK',
            },
          }));
        }

        // Only show actual customer transfer slips to cashiers
        const actualSlips = data.filter((item: any) => item.status !== 'system_config');
        setTransferSlips(actualSlips as TransferSlip[]);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('pos_transfer_slips', JSON.stringify(actualSlips));
          } catch {}
        }
      }
    } catch (err) {
      console.warn('Could not fetch transfer_slips:', err);
    }
  }, []);

  // Live Sync Recent Sales Helper with Delta Sync (Massive Egress Reduction)
  const syncRecentSales = useCallback(async () => {
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      // Find latest known sale timestamp in memory/cache
      let latestTimestamp: string | null = null;
      if (sales && sales.length > 0) {
        for (const s of sales) {
          const t = s.date || (s as any).created_at;
          if (t && (!latestTimestamp || t > latestTimestamp)) {
            latestTimestamp = t;
          }
        }
      }

      // If device has fewer than 50 sales, fetch full recent batch to heal stale or partial device cache
      let query = supabase.from('sales').select('*').order('date', { ascending: false });
      if (sales.length < 50) {
        query = query.limit(200);
      } else if (latestTimestamp) {
        // Delta sync: only fetch new sales after latest local date (returns 0 rows when idle = 0 egress!)
        query = query.gt('date', latestTimestamp).limit(50);
      } else {
        query = query.limit(200);
      }

      const { data, error } = await query;

      if (!error && data && data.length > 0) {
        setSales(prev => {
          const map = new Map<string, Sale>(prev.map(s => [s.id, s]));
          let hasNew = false;
          data.forEach((s: any) => {
            if (!map.has(s.id)) {
              hasNew = true;
              const norm = normalizeSaleRecord(s, customers);
              map.set(s.id, norm);
            }
          });
          if (!hasNew) return prev;
          const merged = Array.from(map.values()).sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          );
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('cached_pos_sales', JSON.stringify(merged));
            } catch {}
          }
          return merged;
        });
      }
    } catch (err) {
      console.warn('[Sync Recent Sales] Warning:', err);
    }
  }, [sales, customers]);

  // Live Sync Recent Vendors Helper
  const syncRecentVendors = useCallback(async () => {
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    try {
      const { data, error } = await supabase
        .from('vendors')
        .select('*')
        .order('name_en', { ascending: true });

      if (!error && data) {
        setVendors(prev => {
          const prevMap = new Map(prev.map(v => [v.id, v]));
          let changed = false;
          if (data.length !== prev.length) changed = true;
          data.forEach((v: any) => {
            const existing = prevMap.get(v.id);
            if (!existing || existing.updated_at !== v.updated_at) {
              changed = true;
            }
          });
          return changed ? data : prev;
        });
      }
    } catch (err) {
      console.warn('[Sync Vendors] Warning:', err);
    }
  }, []);

  const isAutoResolvingRef = React.useRef(false);

  const [pendingTransfers, setPendingTransfers] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('pending_transfers');
        return saved ? JSON.parse(saved) : [];
      } catch (e) {
        console.error('Error parsing pending_transfers', e);
        return [];
      }
    }
    return [];
  });

  const syncPendingTransfersToCloud = useCallback(async (list: any[]) => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('pending_transfers', JSON.stringify(list));
      }
      if (supabase) {
        const { data: existing } = await supabase
          .from('settings')
          .select('id')
          .eq('category', 'pending_transfers')
          .maybeSingle();

        const payload = {
          category: 'pending_transfers',
          settings: { pending_transfers: list },
          updated_at: new Date().toISOString()
        };

        if (existing?.id) {
          await supabase.from('settings').update(payload).eq('id', existing.id);
        } else {
          await supabase.from('settings').insert({
            ...payload,
            id: crypto.randomUUID(),
            user_id: DEFAULT_SETTINGS_USER_ID
          });
        }
      }
    } catch (err) {
      console.warn('Error saving pending transfers to cloud:', err);
    }
  }, []);

  const [bankNotifications, setBankNotifications] = useState<BankNotification[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('pos_bank_notifications');
        return saved ? deduplicateBankNotifications(JSON.parse(saved)) : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  const [activeTopBankAlert, setActiveTopBankAlert] = useState<BankNotification | null>(null);
  const topBankAlertTimerRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (topBankAlertTimerRef.current) clearTimeout(topBankAlertTimerRef.current);
    };
  }, []);

  const bankNotificationsRef = useRef<BankNotification[]>(bankNotifications);
  useEffect(() => {
    bankNotificationsRef.current = bankNotifications;
  }, [bankNotifications]);

  const recentWebhookTimeByContentRef = useRef<Map<string, number>>(new Map());
  const processedWebhookSnapshotsRef = useRef<Set<string>>(new Set());
  const clearedBankIdsRef = useRef<Set<string>>(
    (() => {
      if (typeof window !== 'undefined') {
        try {
          const saved = localStorage.getItem('pos_bank_cleared_ids');
          return saved ? new Set<string>(JSON.parse(saved)) : new Set<string>();
        } catch {
          return new Set<string>();
        }
      }
      return new Set<string>();
    })()
  );

  // Maps normalized "title|body" -> cleared timestamp (ms) so cleared alerts never reappear even with new bucket IDs
  const clearedBankSigsRef = useRef<Map<string, number>>(
    (() => {
      if (typeof window !== 'undefined') {
        try {
          const saved = localStorage.getItem('pos_bank_cleared_sigs');
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
              const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
              return new Map<string, number>(
                parsed.filter((entry: any) => Array.isArray(entry) && typeof entry[0] === 'string' && Number(entry[1]) > cutoff)
              );
            }
          }
        } catch {}
      }
      return new Map<string, number>();
    })()
  );

  const getBankNotifSig = (n: { title?: string; body?: string }) =>
    `${String(n.title || '').trim().toLowerCase()}|${String(n.body || '').trim().toLowerCase()}`;

  const isBankNotifCleared = (n: { id?: string; title?: string; body?: string; receivedAt?: string }) => {
    if (n.id && clearedBankIdsRef.current.has(n.id)) return true;
    const sig = getBankNotifSig(n);
    const clearedAt = clearedBankSigsRef.current.get(sig);
    if (!clearedAt) return false;
    const notifMs = n.receivedAt ? new Date(n.receivedAt).getTime() : Date.now();
    // Block if this notification arrived before or within 24 hours of being cleared
    return !isNaN(notifMs) ? notifMs <= clearedAt + 24 * 60 * 60 * 1000 : true;
  };

  const consumeBankWebhookInCloud = useCallback(async (rowId?: string, consumedSettings?: any) => {
    if (!supabase) return;
    try {
      const targetId = rowId || BANK_WEBHOOK_ROW_ID;
      await supabase
        .from('settings')
        .update({
          settings: {
            ...(consumedSettings || {}),
            _consumed: true,
            _consumedAt: new Date().toISOString(),
          },
          updated_at: new Date().toISOString(),
        })
        .eq('id', targetId);
    } catch {
      // Ignore background consume errors
    }
  }, []);

  const playBankAlertChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [587.33, 880, 1174.66]; // D5 -> A5 -> D6 chime
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.11);
        gain.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.11 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.11);
        osc.stop(ctx.currentTime + i * 0.11 + 0.3);
      });
    } catch {
      // Ignore audio errors
    }
  }, []);

  const syncBankNotificationsToCloud = useCallback(async (list: BankNotification[], extraClearedIds?: string[], extraClearedSigs?: string[]) => {
    const now = Date.now();
    if (extraClearedIds && extraClearedIds.length > 0) {
      extraClearedIds.forEach((cid) => clearedBankIdsRef.current.add(cid));
    }
    if (extraClearedSigs && extraClearedSigs.length > 0) {
      extraClearedSigs.forEach((sig) => clearedBankSigsRef.current.set(sig, now));
    }
    const clearedArr = Array.from(clearedBankIdsRef.current).slice(-200);
    clearedBankIdsRef.current = new Set(clearedArr);

    const cutoff7d = now - 7 * 24 * 60 * 60 * 1000;
    const clearedSigsArr = Array.from(clearedBankSigsRef.current.entries())
      .filter(([, ts]) => ts > cutoff7d)
      .slice(-200);
    clearedBankSigsRef.current = new Map(clearedSigsArr);

    const trimmed = deduplicateBankNotifications(
      list.filter((n) => !isBankNotifCleared(n))
    ).slice(0, 50);

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('pos_bank_notifications', JSON.stringify(trimmed));
        localStorage.setItem('pos_bank_cleared_ids', JSON.stringify(clearedArr));
        localStorage.setItem('pos_bank_cleared_sigs', JSON.stringify(clearedSigsArr));
      } catch {}
    }
    try {
      if (supabase) {
        const logPayload = {
          id: '320e8d7f-9329-41ec-9f65-9a9130bb2802',
          category: 'bank_notifications_log',
          settings: { notifications: trimmed, clearedIds: clearedArr, clearedSigs: clearedSigsArr },
          updated_at: new Date().toISOString(),
        };
        const { error: upsertErr } = await supabase
          .from('settings')
          .upsert({ ...logPayload, user_id: null }, { onConflict: 'id' });
        if (upsertErr) {
          // Fallback for older schemas where user_id is NOT NULL
          const { data: sessionData } = await supabase.auth.getSession();
          const fallbackUid = sessionData?.session?.user?.id || DEFAULT_SETTINGS_USER_ID;
          await supabase
            .from('settings')
            .upsert({ ...logPayload, user_id: fallbackUid }, { onConflict: 'id' });
        }
      }
    } catch (err) {
      console.warn('Error syncing bank notifications to cloud:', err);
    }
  }, []);

  const handleIncomingBankWebhook = useCallback(
    (rawPayload: any, options?: { silent?: boolean; rowId?: string; skipCloudSync?: boolean; suppressAlert?: boolean }): BankNotification | null => {
      if (!rawPayload || rawPayload._consumed === true) return null;
      if (!rawPayload.body && !rawPayload.text && !rawPayload.title && !rawPayload.message && !rawPayload.big_text) return null;

      const parsed = parseBankNotificationPayload(rawPayload);
      if (!parsed.body && (!parsed.title || parsed.title === 'Bank Alert')) return null;

      const contentSig = `${parsed.title.trim().toLowerCase()}|${parsed.body.trim().toLowerCase()}`;
      const nowMs = Date.now();
      const currentList = bankNotificationsRef.current || [];

      // Skip if this notification ID or content signature was already cleared/dismissed
      if (isBankNotifCleared(parsed)) {
        if (!options?.skipCloudSync) consumeBankWebhookInCloud(options?.rowId, rawPayload);
        return null;
      }

      // Skip if exact same bank reference ID already exists in our list
      if (
        parsed.senderOrRef &&
        parsed.senderOrRef.startsWith('Ref:') &&
        currentList.some((ex) => ex.senderOrRef?.toLowerCase() === parsed.senderOrRef?.toLowerCase())
      ) {
        if (!options?.skipCloudSync) consumeBankWebhookInCloud(options?.rowId, rawPayload);
        return null;
      }

      // Skip if an unclaimed alert with the exact same title+body is already active (prevents bulk duplicates)
      const alreadyActiveUnclaimed = currentList.some(
        (existing) =>
          existing.status === 'unclaimed' &&
          getBankNotifSig(existing) === contentSig
      );
      if (alreadyActiveUnclaimed) {
        if (!options?.skipCloudSync) consumeBankWebhookInCloud(options?.rowId, rawPayload);
        return null;
      }

      // On initial silent startup load, if this unconsumed webhook's text already exists in our log,
      // simply mark the webhook row as consumed in cloud so future transfers aren't confused with it.
      if (options?.silent) {
        const alreadyInLog = currentList.some(
          (existing) =>
            existing.id === parsed.id ||
            getBankNotifSig(existing) === contentSig
        );
        if (alreadyInLog) {
          if (!options?.skipCloudSync) consumeBankWebhookInCloud(options.rowId, rawPayload);
          return null;
        }
      }

      // Guard against the exact same push arriving multiple times within 30 minutes (Realtime + poll + Android retry)
      const lastSeenMs = recentWebhookTimeByContentRef.current.get(contentSig) || 0;
      if (nowMs - lastSeenMs < 1800000) {
        if (!options?.skipCloudSync) consumeBankWebhookInCloud(options?.rowId, rawPayload);
        return null;
      }

      const isRecentDuplicate = currentList.some((existing) => {
        if (existing.id === parsed.id) return true;
        if (getBankNotifSig(existing) !== contentSig) return false;
        const tEx = new Date(existing.receivedAt).getTime();
        return !isNaN(tEx) && Math.abs(nowMs - tEx) < 1800000;
      });

      recentWebhookTimeByContentRef.current.set(contentSig, nowMs);
      if (!options?.skipCloudSync) {
        consumeBankWebhookInCloud(options?.rowId, rawPayload);
      }
      if (isRecentDuplicate) return null;

      const freshNotification: BankNotification = {
        ...parsed,
        receivedAt: parsed.receivedAt || new Date(nowMs).toISOString(),
        status: 'unclaimed',
      };

      const next = deduplicateBankNotifications([freshNotification, ...currentList]);
      bankNotificationsRef.current = next;
      setBankNotifications(next);
      if (!options?.skipCloudSync) {
        syncBankNotificationsToCloud(next);
      }

      if (!options?.silent && !options?.suppressAlert) {
        setActiveTopBankAlert(freshNotification);
        if (topBankAlertTimerRef.current) clearTimeout(topBankAlertTimerRef.current);
        topBankAlertTimerRef.current = setTimeout(() => {
          setActiveTopBankAlert(null);
        }, 5000);

        playBankAlertChime();
        const amtText =
          freshNotification.amount !== null
            ? `${freshNotification.currency} ${freshNotification.amount.toFixed(2)}`
            : freshNotification.title;
        showSuccess(
          `🏦 Bank Transfer Received: ${amtText}${freshNotification.senderOrRef ? ` (${freshNotification.senderOrRef})` : ''}`
        );
      }
      return freshNotification;
    },
    [consumeBankWebhookInCloud, playBankAlertChime, syncBankNotificationsToCloud]
  );

  const isSyncingBankWebhooksRef = useRef(false);

  // Cloud catch-up sync for bank webhooks that arrived while phone or POS was locked/offline
  const syncBankWebhooksFromCloud = useCallback(async () => {
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine) || isSyncingBankWebhooksRef.current) return;
    isSyncingBankWebhooksRef.current = true;
    try {
      const { data } = await supabase
        .from('settings')
        .select('id, category, settings, updated_at')
        .or('category.eq.bank_webhook_incoming,category.eq.bank_notifications_log,category.like.bank_webhook_%');

      if (!data || data.length === 0) return;

      // 1. Merge bank_notifications_log with local notifications and deduplicate
      const logRow = data.find((r: any) => r.category === 'bank_notifications_log');
      if (logRow?.settings && Array.isArray(logRow.settings.notifications)) {
        if (Array.isArray(logRow.settings.clearedIds)) {
          logRow.settings.clearedIds.forEach((cid: string) => clearedBankIdsRef.current.add(cid));
        }
        if (Array.isArray(logRow.settings.clearedSigs)) {
          logRow.settings.clearedSigs.forEach((entry: any) => {
            if (Array.isArray(entry) && typeof entry[0] === 'string' && Number(entry[1]) > 0) {
              const prevTs = clearedBankSigsRef.current.get(entry[0]) || 0;
              if (Number(entry[1]) > prevTs) clearedBankSigsRef.current.set(entry[0], Number(entry[1]));
            }
          });
        }
        const cloudList: BankNotification[] = logRow.settings.notifications;
        const localList = bankNotificationsRef.current || [];
        const merged = deduplicateBankNotifications(
          [...localList, ...cloudList].filter((n) => !isBankNotifCleared(n))
        );

        if (merged.length !== localList.length || JSON.stringify(merged) !== JSON.stringify(localList)) {
          bankNotificationsRef.current = merged;
          setBankNotifications(merged);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('pos_bank_notifications', JSON.stringify(merged));
            } catch {}
          }
        }

        // If cloud log had duplicates, persist the cleaned deduplicated list back to cloud
        if (merged.length < cloudList.length) {
          syncBankNotificationsToCloud(merged);
        }

        // Sync cloud quotations
        const quoteRow = data.find((r: any) => r.category === 'pos_quotations');
        if (quoteRow?.settings && Array.isArray(quoteRow.settings.quotations)) {
          setQuotations(quoteRow.settings.quotations);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('pos_quotations', JSON.stringify(quoteRow.settings.quotations));
            } catch {}
          }
        }
      }

      // 2. Process bank_webhook_incoming and any queued bank_webhook_* rows
      const webhookRows = data
        .filter(
          (r: any) =>
            r.category === 'bank_webhook_incoming' ||
            (typeof r.category === 'string' &&
              r.category.startsWith('bank_webhook_') &&
              r.category !== 'bank_notifications_log')
        )
        .sort((a: any, b: any) => new Date(a.updated_at || 0).getTime() - new Date(b.updated_at || 0).getTime());

      const addedInBatch: BankNotification[] = [];

      for (const row of webhookRows) {
        if (row.settings && row.settings._consumed !== true) {
          const snapshotKey = `${row.id}|${row.updated_at || ''}`;
          if (processedWebhookSnapshotsRef.current.has(snapshotKey)) continue;
          processedWebhookSnapshotsRef.current.add(snapshotKey);
          if (processedWebhookSnapshotsRef.current.size > 200) {
            const first = processedWebhookSnapshotsRef.current.values().next().value;
            if (first) processedWebhookSnapshotsRef.current.delete(first);
          }

          if (Array.isArray(row.settings.queue)) {
            for (const item of row.settings.queue) {
              const added = handleIncomingBankWebhook(
                { ...item, _rowUpdatedAt: row.updated_at },
                { rowId: row.id, skipCloudSync: true, suppressAlert: true }
              );
              if (added) addedInBatch.push(added);
            }
          } else {
            const added = handleIncomingBankWebhook(
              { ...row.settings, _rowUpdatedAt: row.updated_at },
              { rowId: row.id, skipCloudSync: true, suppressAlert: true }
            );
            if (added) addedInBatch.push(added);
          }

          // Await consuming / deleting so the next poll or tab cannot re-read the same row
          if (row.category === 'bank_webhook_incoming') {
            await consumeBankWebhookInCloud(row.id, row.settings);
          } else if (row.id) {
            await supabase.from('settings').delete().eq('id', row.id);
          }
        }
      }

      if (addedInBatch.length > 0) {
        await syncBankNotificationsToCloud(bankNotificationsRef.current || []);
        const latest = addedInBatch[addedInBatch.length - 1];
        setActiveTopBankAlert(latest);
        if (topBankAlertTimerRef.current) clearTimeout(topBankAlertTimerRef.current);
        topBankAlertTimerRef.current = setTimeout(() => {
          setActiveTopBankAlert(null);
        }, 5000);
        playBankAlertChime();
        if (addedInBatch.length === 1) {
          const amtText =
            latest.amount !== null
              ? `${latest.currency} ${latest.amount.toFixed(2)}`
              : latest.title;
          showSuccess(
            `🏦 Bank Transfer Received: ${amtText}${latest.senderOrRef ? ` (${latest.senderOrRef})` : ''}`
          );
        } else {
          showSuccess(`🏦 ${addedInBatch.length} Bank Transfers Synced`);
        }
      }
    } catch (err) {
      // Silent background sync
    } finally {
      isSyncingBankWebhooksRef.current = false;
    }
  }, [consumeBankWebhookInCloud, handleIncomingBankWebhook, playBankAlertChime, syncBankNotificationsToCloud]);

  const verifyBankNotification = useCallback(
    (id: string, matchedCustomerName?: string) => {
      setBankNotifications((prev) => {
        const next = prev.map((n) =>
          n.id === id
            ? {
                ...n,
                status: 'verified' as const,
                matchedCustomerName: matchedCustomerName || n.matchedCustomerName || null,
                verifiedAt: new Date().toISOString(),
              }
            : n
        );
        bankNotificationsRef.current = next;
        syncBankNotificationsToCloud(next);
        return next;
      });
    },
    [syncBankNotificationsToCloud]
  );

  const dismissBankNotification = useCallback(
    (id: string) => {
      setBankNotifications((prev) => {
        const target = prev.find((n) => n.id === id);
        const next = prev.map((n) => (n.id === id ? { ...n, status: 'dismissed' as const } : n));
        bankNotificationsRef.current = next;
        syncBankNotificationsToCloud(next, undefined, target ? [getBankNotifSig(target)] : undefined);
        return next;
      });
    },
    [syncBankNotificationsToCloud]
  );

  const clearVerifiedBankNotifications = useCallback(() => {
    setBankNotifications((prev) => {
      const removed = prev.filter((n) => n.status !== 'unclaimed');
      const removedIds = removed.map((n) => n.id);
      const removedSigs = removed.map((n) => getBankNotifSig(n));
      const next = prev.filter((n) => n.status === 'unclaimed');
      bankNotificationsRef.current = next;
      syncBankNotificationsToCloud(next, removedIds, removedSigs);
      return next;
    });
  }, [syncBankNotificationsToCloud]);

  const simulateBankNotification = useCallback(
    async (payload: { title: string; body: string; timestamp: number }) => {
      handleIncomingBankWebhook(payload);
      if (supabase) {
        try {
          await supabase.from('settings').upsert(
            {
              id: BANK_WEBHOOK_ROW_ID,
              user_id: DEFAULT_SETTINGS_USER_ID,
              category: 'bank_webhook_incoming',
              settings: payload,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          );
        } catch (err) {
          console.warn('Error broadcasting simulated bank webhook:', err);
        }
      }
    },
    [handleIncomingBankWebhook]
  );

  const unclaimedBankNotificationsCount = bankNotifications.filter((n) => n.status === 'unclaimed').length;

  // --- Quotations State & Cloud Sync ---
  const [quotations, setQuotations] = useState<Quotation[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('pos_quotations');
        return saved ? JSON.parse(saved) : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  const syncQuotationsToCloud = useCallback(async (list: Quotation[]) => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('pos_quotations', JSON.stringify(list));
      } catch {}
    }
    try {
      if (supabase) {
        await supabase.from('settings').upsert(
          {
            id: '320e8d7f-9329-41ec-9f65-9a9130bb2803',
            user_id: DEFAULT_SETTINGS_USER_ID,
            category: 'pos_quotations',
            settings: { quotations: list },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      }
    } catch (err) {
      console.warn('Error syncing quotations to cloud:', err);
    }
  }, []);

  const addQuotation = useCallback(
    async (quotation: Quotation) => {
      setQuotations((prev) => {
        const next = [quotation, ...prev.filter((q) => q.id !== quotation.id)];
        syncQuotationsToCloud(next);
        return next;
      });
    },
    [syncQuotationsToCloud]
  );

  const updateQuotation = useCallback(
    async (quotation: Quotation) => {
      setQuotations((prev) => {
        const next = prev.map((q) => (q.id === quotation.id ? quotation : q));
        syncQuotationsToCloud(next);
        return next;
      });
    },
    [syncQuotationsToCloud]
  );

  const deleteQuotation = useCallback(
    async (id: string) => {
      setQuotations((prev) => {
        const next = prev.filter((q) => q.id !== id);
        syncQuotationsToCloud(next);
        return next;
      });
    },
    [syncQuotationsToCloud]
  );

  const syncPendingTransfers = useCallback(async () => {
    try {
      if (!supabase) return;
      const { data } = await supabase
        .from('settings')
        .select('settings')
        .eq('category', 'pending_transfers')
        .maybeSingle();

      if (data?.settings) {
        const list = data.settings.pending_transfers || data.settings.pendingTransfers;
        if (Array.isArray(list)) {
          setPendingTransfers(list);
          if (typeof window !== 'undefined') {
            try { localStorage.setItem('pending_transfers', JSON.stringify(list)); } catch {}
          }
        }
      }
    } catch (e) {
      console.warn('Error syncing pending transfers delta:', e);
    }
  }, []);

  // Multi-device active polling & window focus re-synchronization
  useEffect(() => {
    fetchTransferSlips();
    syncRecentSales();
    syncPendingTransfers();
    syncBankWebhooksFromCloud();

    const handleFocus = () => {
      if (typeof document !== 'undefined' && !document.hidden && navigator.onLine) {
        fetchTransferSlips();
        syncRecentSales();
        syncPendingTransfers();
        syncBankWebhooksFromCloud();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    // Lightweight 6-second catch-up poll for bank transfer webhooks (rescues locked/offline phone or dropped WebSocket events)
    const bankWebhookInterval = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        syncBankWebhooksFromCloud();
      }
    }, 6 * 1000);

    // Active background heartbeat every 3 minutes (fallback for edge cases/reconnection)
    // Live multi-device synchronization is handled instantly via Realtime WebSocket mesh
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden && navigator.onLine) {
        fetchTransferSlips();
        syncRecentSales();
        syncPendingTransfers();
      }
    }, 3 * 60 * 1000);

    return () => {
      clearInterval(bankWebhookInterval);
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [fetchTransferSlips, syncRecentSales, syncPendingTransfers, syncBankWebhooksFromCloud]);

  // Automatically enrich cached purchases with vendor names once vendors list is loaded
  useEffect(() => {
    if (vendors.length > 0) {
      setPurchases(prevPurchases => {
        let changed = false;
        const next = prevPurchases.map(p => {
          if (!p.vendor && (p.vendorId || (p as any).vendor_id)) {
            const vId = p.vendorId || (p as any).vendor_id;
            const matched = vendors.find(v => v.id === vId);
            if (matched) {
              changed = true;
              return { ...p, vendor: matched.name_en || matched.name_dv || '' };
            }
          }
          return p;
        });
        return changed ? next : prevPurchases;
      });
    }
  }, [vendors]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('sidebar_collapsed');
      return saved === 'true';
    }
    return false;
  });

  useEffect(() => {
    localStorage.setItem('sidebar_collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const refreshCustomers = async (showToast: boolean = false) => {
    try {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('name_en', { ascending: true });

      if (error) {
        console.error('Supabase refresh error:', error);
        throw error;
      }

      if (data) {
        // Fetch settlements for the last 90 days to avoid downloading years of settlements
        const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
        const { data: settlementsData } = await supabase
          .from('settlements')
          .select('id, customer_id, amount_paid, date, previous_outstanding, new_outstanding, created_at')
          .gte('date', ninetyDaysAgo);
        
        const formatted = data.map(c => ({
          ...c,
          settlement_history: (settlementsData?.filter(s => s.customer_id === c.id) || []).map(s => {
            const isMidnight = !s.date || !s.date.includes('T') || s.date.endsWith('T00:00:00.000Z') || s.date.endsWith('T00:00:00+00:00') || s.date.endsWith(' 00:00:00');
            return {
              ...s,
              date: (isMidnight && s.created_at) ? s.created_at : (s.date || s.created_at || ''),
            };
          })
        }));
        setCustomers(formatted);
        if (showToast) {
          showSuccess('Customers synchronized with database');
        }
      }
    } catch (error: any) {
      console.error('Error refreshing customers:', error);
      if (showToast) {
        showError('Failed to refresh customers: ' + (error.message || 'Unknown error'));
      }
    }
  };

  const refreshProducts = async (showToast = false) => {
    try {
      const productsData = await fetchAllFromTable('products');
      if (productsData && productsData.length > 0) {
        const sanitizedProducts = productsData.map(p => {
          let units = p.units;
          if (typeof units === 'string') {
            try { units = JSON.parse(units); } catch (e) { units = []; }
          }
          const rawUnits = Array.isArray(units) ? units : [];
          const packagingUnits = rawUnits.filter((u: any) => !u.is_flavour && !u.is_extra_barcode);
          const flavours = rawUnits.filter((u: any) => !!u.is_flavour).map((f: any) => ({
            id: f.id || f.barcode || f.name,
            name: f.name,
            barcode: f.barcode || '',
            price: f.price
          }));
          const extraBarcodesFromUnits = rawUnits
            .filter((u: any) => !!u.is_extra_barcode && u.barcode)
            .map((u: any) => String(u.barcode).trim())
            .filter(Boolean);
          const existingExtra = Array.isArray(p.extra_barcodes)
            ? p.extra_barcodes.map((b: any) => String(b).trim()).filter(Boolean)
            : [];
          const extraBarcodes = Array.from(new Set([...existingExtra, ...extraBarcodesFromUnits]));
          return {
            ...p,
            item_code: p.item_code !== undefined && p.item_code !== null ? String(p.item_code).trim() : '',
            barcode: p.barcode !== undefined && p.barcode !== null ? String(p.barcode).trim() : '',
            units: packagingUnits,
            flavours: flavours,
            extra_barcodes: extraBarcodes
          };
        });
        setProducts(sanitizedProducts);
        if (showToast) {
          showSuccess('Products synchronized with database');
        }
        return sanitizedProducts;
      }
    } catch (error: any) {
      console.error('Error refreshing products:', error);
      if (showToast) {
        showError('Failed to refresh products: ' + (error.message || 'Unknown error'));
      }
    }
  };

  const refreshGSTData = async (showToast = true) => {
    if (!supabase) return;
    try {
      const [purchasesRes, vendorsRes, salesRes] = await Promise.all([
        supabase.from('purchases').select('*').order('date', { ascending: false }).limit(250),
        supabase.from('vendors').select('*').order('name_en', { ascending: true }),
        supabase.from('sales').select('*').order('date', { ascending: false }).limit(250),
      ]);

      if (vendorsRes.data && vendorsRes.data.length > 0) {
        setVendors(vendorsRes.data);
      }

      if (purchasesRes.data) {
        const vList = vendorsRes.data || vendors;
        const mappedPurchases: Purchase[] = purchasesRes.data.map((p: any) => {
          const matchedVendor = vList.find((v: any) => v.id === p.vendor_id || v.id === p.vendorId);
          return {
            id: p.id,
            date: p.date,
            vendor: p.vendor || p.vendor_name || matchedVendor?.name_en || matchedVendor?.name_dv || '',
            vendorId: p.vendor_id || p.vendorId || matchedVendor?.id,
            billNumber: p.bill_number || p.billNumber || '',
            description: p.description || '',
            amount: Number(p.amount || 0),
            gstAmount: Number(p.gst_amount || p.gstAmount || 0),
            totalAmount: Number(p.total_amount || p.totalAmount || 0),
            items: typeof p.items === 'string' ? JSON.parse(p.items) : (p.items || []),
            notes: p.notes,
            receipt_photo: p.receipt_photo
          };
        });
        setPurchases(mappedPurchases);
      }

      if (salesRes.data && salesRes.data.length > 0) {
        setSales(prev => {
          const map = new Map<string, Sale>(prev.map(s => [s.id, s]));
          salesRes.data.forEach((s: any) => {
            let items = s.items;
            if (typeof items === 'string') {
              try { items = JSON.parse(items); } catch { items = []; }
            }
            map.set(s.id, {
              ...s,
              items: Array.isArray(items) ? items : [],
              grandTotal: Number(s.grand_total || 0),
              paidAmount: Number(s.paid_amount || 0),
              balance: Number(s.balance || 0),
            });
          });
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          );
        });
      }

      if (showToast) {
        showSuccess('GST and Purchase data refreshed from cloud (އައުކުރެވިއްޖެ)');
      }
    } catch (err: any) {
      console.error('Error refreshing GST data:', err);
      if (showToast) {
        showError('Failed to refresh data: ' + (err.message || 'Network error'));
      }
    }
  };

  // Robust helper to fetch all rows across pages (bypasses Supabase 1000-row PostgREST default limit)
  const fetchAllFromTable = async (tableName: string, selectFields = '*', orderBy?: { column: string; ascending?: boolean }) => {
    if (!supabase) return [];
    const PAGE_SIZE = 1000;
    let allRows: any[] = [];
    let from = 0;
    let hasMore = true;

    while (hasMore) {
      let query = supabase.from(tableName).select(selectFields);
      if (orderBy) {
        query = query.order(orderBy.column, { ascending: orderBy.ascending ?? true });
      } else {
        query = query.order('id', { ascending: true });
      }
      const { data, error } = await query.range(from, from + PAGE_SIZE - 1);

      if (error) {
        console.error(`Error fetching page for ${tableName} (range ${from}-${from + PAGE_SIZE - 1}):`, error);
        break;
      }

      if (data && data.length > 0) {
        allRows = allRows.concat(data);
        if (data.length < PAGE_SIZE) {
          hasMore = false;
        } else {
          from += PAGE_SIZE;
        }
      } else {
        hasMore = false;
      }
    }
    return allRows;
  };

  // Smart Delta Sync helper: queries only modified or new rows based on latest timestamp
  const fetchTableDelta = async (
    tableName: string,
    existingItems: any[],
    timestampField = 'updated_at',
    selectFields = '*',
    orderByField = 'id'
  ) => {
    if (!supabase) return existingItems;

    let latestTimestamp: string | null = null;
    if (existingItems && existingItems.length > 0) {
      for (const item of existingItems) {
        const t = item[timestampField] || item.updated_at || item.created_at;
        if (t && (!latestTimestamp || t > latestTimestamp)) {
          latestTimestamp = t;
        }
      }
    }

    // Incremental fetch if we already have cached records
    if (latestTimestamp) {
      try {
        const { data, error } = await supabase
          .from(tableName)
          .select(selectFields)
          .gt(timestampField, latestTimestamp)
          .order(timestampField, { ascending: true })
          .limit(500);

        if (!error && data) {
          if (data.length === 0) {
            // Egress saved: Zero bytes overhead for unchanged data!
            return existingItems;
          }
          console.log(`[Delta Sync] Fetched ${data.length} new/updated rows for ${tableName}`);
          const map = new Map(existingItems.map((i: any) => [i.id, i]));
          data.forEach((i: any) => map.set(i.id, i));
          return Array.from(map.values());
        }
      } catch (e) {
        console.warn(`Delta sync fallback for ${tableName}:`, e);
      }
    }

    // Cold start / first launch: load all records once
    // For sales on cold start, limit to recent 300 to avoid downloading huge historical table
    if (tableName === 'sales' && !latestTimestamp) {
      try {
        const { data, error } = await supabase
          .from('sales')
          .select(selectFields)
          .order('date', { ascending: false })
          .limit(300);
        return error || !data ? [] : data;
      } catch (e) {
        return [];
      }
    }
    return await fetchAllFromTable(tableName, selectFields, { column: orderByField, ascending: true });
  };

  // Central data fetching from Supabase with Delta Caching & Egress Protection
  const fetchData = async () => {
    try {
      // 1. Recover any existing cached items from memory or localStorage
      const currentProducts = products.length > 0 ? products : (() => {
        try {
          const saved = localStorage.getItem('cached_pos_products');
          return saved ? JSON.parse(saved) : [];
        } catch { return []; }
      })();

      const currentCustomers = customers.length > 0 ? customers : (() => {
        try {
          const saved = localStorage.getItem('cached_pos_customers');
          return saved ? JSON.parse(saved) : [];
        } catch { return []; }
      })();

      const currentSales = sales.length > 0 ? sales : (() => {
        try {
          const saved = localStorage.getItem('cached_pos_sales');
          return saved ? JSON.parse(saved) : [];
        } catch { return []; }
      })();

      const currentVendors = vendors.length > 0 ? vendors : (() => {
        try {
          const saved = localStorage.getItem('cached_pos_vendors');
          return saved ? JSON.parse(saved) : [];
        } catch { return []; }
      })();

      const currentPurchases = purchases.length > 0 ? purchases : (() => {
        try {
          const saved = localStorage.getItem('cached_pos_purchases');
          return saved ? JSON.parse(saved) : [];
        } catch { return []; }
      })();

      // 2. Compute latest timestamps for sales and settlements
      let latestSaleTime: string | null = null;
      for (const s of currentSales) {
        const t = s.created_at || s.date;
        if (t && (!latestSaleTime || t > latestSaleTime)) {
          latestSaleTime = t;
        }
      }

      const existingSettlements = currentCustomers.flatMap((c: any) => c.settlement_history || []);
      let latestSettlementTime: string | null = null;
      for (const s of existingSettlements) {
        const t = s.date || (s as any).created_at;
        if (t && (!latestSettlementTime || t > latestSettlementTime)) {
          latestSettlementTime = t;
        }
      }

      // 3. Perform Delta & Bounded Queries simultaneously
      const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
      const fortyFiveDaysAgo = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString();

      const [
        updatedProducts,
        updatedCustomers,
        updatedSales,
        updatedVendors,
        updatedPurchases,
        { data: freshSettlementsData },
        { data: settingsData }
      ] = await Promise.all([
        fetchTableDelta('products', currentProducts, 'updated_at', '*', 'id'),
        fetchTableDelta('customers', currentCustomers, 'updated_at', '*', 'name_en'),
        // On app startup, fetch all sales from cloud (up to 1,000) so all computers and browsers have identical sales counts
        (async () => {
          if (!supabase) return currentSales;
          try {
            const { data, error } = await supabase
              .from('sales')
              .select('*')
              .order('date', { ascending: false })
              .limit(1000);
            if (!error && data) return data;
          } catch (e) {
            console.warn('Failed to load cloud sales, using local cache:', e);
          }
          return currentSales;
        })(),
        fetchTableDelta('vendors', currentVendors, 'updated_at', '*', 'id'),
        fetchTableDelta('purchases', currentPurchases, 'created_at', '*', 'date'),
        supabase
          .from('settlements')
          .select('id, customer_id, amount_paid, date, previous_outstanding, new_outstanding, created_at')
          .order('date', { ascending: false })
          .limit(500),
        supabase.from('settings').select('*')
      ]);

      if (updatedProducts && updatedProducts.length > 0) {
        const sanitizedProducts = updatedProducts.map((p: any) => {
          let units = p.units;
          if (typeof units === 'string') {
            try { units = JSON.parse(units); } catch (e) { units = []; }
          }
          const rawUnits = Array.isArray(units) ? units : [];
          const packagingUnits = rawUnits.filter((u: any) => !u.is_flavour && !u.is_extra_barcode);
          const flavours = rawUnits.filter((u: any) => !!u.is_flavour).map((f: any) => ({
            id: f.id || f.barcode || f.name,
            name: f.name,
            barcode: f.barcode || '',
            price: f.price
          }));
          const extraBarcodesFromUnits = rawUnits
            .filter((u: any) => !!u.is_extra_barcode && u.barcode)
            .map((u: any) => String(u.barcode).trim())
            .filter(Boolean);
          const existingExtra = Array.isArray(p.extra_barcodes)
            ? p.extra_barcodes.map((b: any) => String(b).trim()).filter(Boolean)
            : [];
          const extraBarcodes = Array.from(new Set([...existingExtra, ...extraBarcodesFromUnits]));
          return {
            ...p,
            item_code: p.item_code !== undefined && p.item_code !== null ? String(p.item_code).trim() : '',
            barcode: p.barcode !== undefined && p.barcode !== null ? String(p.barcode).trim() : '',
            units: packagingUnits,
            flavours: flavours,
            extra_barcodes: extraBarcodes
          };
        });
        setProducts(sanitizedProducts);
      }

      if (updatedCustomers && updatedCustomers.length > 0) {
        const allSettlements = [...existingSettlements, ...(freshSettlementsData || [])];
        const settlementsMap = new Map<string, Settlement[]>();
        allSettlements.forEach((s: any) => {
          if (!s.customer_id) return;
          const list = settlementsMap.get(s.customer_id) || [];
          if (!list.some(existing => existing.id === s.id)) {
            list.push({
              id: s.id,
              amount_paid: Number(s.amount_paid || 0),
              date: s.date || s.created_at || '',
              previous_outstanding: Number(s.previous_outstanding || 0),
              new_outstanding: Number(s.new_outstanding || 0)
            });
          }
          settlementsMap.set(s.customer_id, list);
        });

        const formattedCustomers = updatedCustomers.map((c: any) => ({
          ...c,
          settlement_history: settlementsMap.get(c.id) || c.settlement_history || []
        }));
        setCustomers(formattedCustomers);
      }

      if (updatedSales) {
        const salesMap = new Map<string, Sale>();

        // 1. First add cloud sales (cloud is source of truth for synced data)
        updatedSales.forEach((s: any) => {
          const norm = normalizeSaleRecord(s, updatedCustomers || currentCustomers);
          salesMap.set(norm.id, norm);
        });

        // 2. If cloud has zero sales yet, keep local sales normalized; otherwise, only keep recent un-pushed local sales
        currentSales.forEach((s: any) => {
          if (!salesMap.has(s.id)) {
            // Keep if cloud is empty or if sale was created recently (offline created)
            const isRecent = s.date && (Date.now() - new Date(s.date).getTime()) < 3 * 24 * 60 * 60 * 1000;
            if (updatedSales.length === 0 || isRecent) {
              salesMap.set(s.id, normalizeSaleRecord(s, updatedCustomers || currentCustomers));
            }
          }
        });

        const mergedSales = Array.from(salesMap.values()).sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );
        setSales(mergedSales);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('cached_pos_sales', JSON.stringify(mergedSales));
          } catch {}
        }
      }

      if (updatedVendors) setVendors(updatedVendors);

      if (updatedPurchases) {
        const allVendorsList = updatedVendors || currentVendors || [];
        const mappedPurchases: Purchase[] = updatedPurchases.map((p: any) => {
          const matchedVendor = allVendorsList.find((v: any) => v.id === p.vendor_id || v.id === p.vendorId);
          const cachedMatch = currentPurchases.find((cp: any) => cp.id === p.id);
          const vendorName = p.vendor || p.vendor_name || matchedVendor?.name_en || matchedVendor?.name_dv || cachedMatch?.vendor || '';
          return {
            id: p.id,
            date: p.date,
            vendor: vendorName,
            vendorId: p.vendor_id || p.vendorId || matchedVendor?.id || undefined,
            billNumber: p.bill_number || '',
            amount: Number(p.amount || 0),
            gstAmount: Number(p.gst_amount || 0),
            description: p.description || '',
            items: p.items || []
          };
        });
        setPurchases(mappedPurchases);
      }

      if (settingsData && settingsData.length > 0) {
        // Sync cloud pending transfers across devices
        const pendingRow = settingsData.find((r: any) => r.category === 'pending_transfers');
        if (pendingRow && pendingRow.settings) {
          const cloudPending = pendingRow.settings.pending_transfers || pendingRow.settings.pendingTransfers;
          if (Array.isArray(cloudPending)) {
            console.log(`[Cloud Pending Transfers] Initialized ${cloudPending.length} pending transfers from cloud`);
            setPendingTransfers(cloudPending);
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem('pending_transfers', JSON.stringify(cloudPending));
              } catch {}
            }
          }
        }

        // Sync cloud bank notifications log across devices & process any pending bank_webhook_incoming
        const bankLogRow = settingsData.find((r: any) => r.category === 'bank_notifications_log');
        if (bankLogRow && bankLogRow.settings && Array.isArray(bankLogRow.settings.notifications)) {
          if (Array.isArray(bankLogRow.settings.clearedIds)) {
            bankLogRow.settings.clearedIds.forEach((cid: string) => clearedBankIdsRef.current.add(cid));
          }
          if (Array.isArray(bankLogRow.settings.clearedSigs)) {
            bankLogRow.settings.clearedSigs.forEach((entry: any) => {
              if (Array.isArray(entry) && typeof entry[0] === 'string' && Number(entry[1]) > 0) {
                const prevTs = clearedBankSigsRef.current.get(entry[0]) || 0;
                if (Number(entry[1]) > prevTs) clearedBankSigsRef.current.set(entry[0], Number(entry[1]));
              }
            });
          }
          const cloudList: BankNotification[] = bankLogRow.settings.notifications;
          const localList = bankNotificationsRef.current || [];
          const merged = deduplicateBankNotifications(
            [...localList, ...cloudList].filter((n) => !isBankNotifCleared(n))
          );
          bankNotificationsRef.current = merged;
          setBankNotifications(merged);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('pos_bank_notifications', JSON.stringify(merged));
            } catch {}
          }
          if (merged.length < cloudList.length) {
            syncBankNotificationsToCloud(merged);
          }
        }

        // Sync cloud quotations
        const quoteRow = settingsData.find((r: any) => r.category === 'pos_quotations');
        if (quoteRow?.settings && Array.isArray(quoteRow.settings.quotations)) {
          setQuotations(quoteRow.settings.quotations);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('pos_quotations', JSON.stringify(quoteRow.settings.quotations));
            } catch {}
          }
        }

        const webhookRows = settingsData.filter(
          (r: any) =>
            r.category === 'bank_webhook_incoming' ||
            (typeof r.category === 'string' && r.category.startsWith('bank_webhook_') && r.category !== 'bank_notifications_log')
        );
        webhookRows.forEach((row: any) => {
          if (row.settings && row.settings._consumed !== true) {
            handleIncomingBankWebhook({ ...row.settings, _rowUpdatedAt: row.updated_at }, { silent: true, rowId: row.id });
          }
        });

        // Sync cloud favorites across devices
        const favRow = settingsData.find((r: any) => r.category === 'favorites' || r.category === 'favorite_products');
        if (favRow && favRow.settings) {
          const cloudFavs = favRow.settings.product_ids || favRow.settings.productIds;
          if (Array.isArray(cloudFavs)) {
            favoriteProductIdsRef.current = cloudFavs;
            setFavoriteProductIds(cloudFavs);
            if (typeof window !== 'undefined') {
              localStorage.setItem('favorite_products', JSON.stringify(cloudFavs));
            }
          }
        } else {
          // If no cloud entry exists yet, seed current local favorites into Supabase
          const savedLocal = typeof window !== 'undefined' ? localStorage.getItem('favorite_products') : null;
          if (savedLocal) {
            try {
              const parsed = JSON.parse(savedLocal);
              if (Array.isArray(parsed) && parsed.length > 0) {
                syncFavoritesToCloud(parsed);
              }
            } catch (e) {
              console.error('Error parsing local favorites for cloud seed:', e);
            }
          }
        }

        setSettings(prev => {
          const newSettings = { ...prev } as any;
          settingsData.forEach(row => {
            if (newSettings[row.category]) {
              newSettings[row.category] = { ...newSettings[row.category], ...row.settings };
            }
          });
          return newSettings as AppSettings;
        });
      }

      // Safe fetch for expenses if Supabase table is created
      try {
        const { data: expensesData, error: expError } = await supabase
          .from('expenses')
          .select('*')
          .order('date', { ascending: false });

        if (!expError && expensesData) {
          const mockIds = ['exp-1', 'exp-2', 'exp-3', 'exp-4'];
          const userExpenses = expensesData
            .filter((e: any) => !mockIds.includes(e.id))
            .map((e: any) => ({
              id: e.id,
              date: e.date,
              category: e.category,
              title: e.title,
              amount: Number(e.amount || 0),
              paymentMethod: e.payment_method || e.paymentMethod || 'cash',
              referenceNumber: e.reference_number || e.referenceNumber,
              notes: e.notes,
              recordedBy: e.recorded_by || e.recordedBy,
              createdAt: e.created_at || e.createdAt
            }));
          setExpenses(userExpenses);
        }
      } catch (expErr) {
        // Table does not exist in Supabase yet, localStorage will maintain expenses seamlessly
      }
    } catch (error) {
      console.error('Error fetching data from Supabase:', error);
      // Don't show error toast on background refresh
    } finally {
      setIsInitialDataLoaded(true);
    }
  };

  // Initial Data Fetching from Supabase
  useEffect(() => {
    fetchData();
  }, []);

  // Realtime product stock synchronization from mobile audit across all devices & main app
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase.channel('stock_audit_realtime_channel', {
      config: { broadcast: { self: false } }
    });

    channel
      .on('broadcast', { event: 'audit_stock_committed' }, ({ payload }) => {
        if (payload?.updates && Array.isArray(payload.updates)) {
          setProducts(prev => prev.map(p => {
            const matched = payload.updates.find((u: any) => u.productId === p.id);
            if (matched) {
              return {
                ...p,
                stock_shop: matched.stock_shop,
                stock_godown: matched.stock_godown
              };
            }
            return p;
          }));
        } else if (payload?.productId) {
          setProducts(prev => prev.map(p => 
            p.id === payload.productId
              ? { ...p, stock_shop: payload.stock_shop, stock_godown: payload.stock_godown }
              : p
          ));
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Online status listener: auto-sync queued offline changes when internet reconnects
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      console.log('[Network] Device came online. Synchronizing data...');
      processOfflineQueue();
      fetchData();
    };

    window.addEventListener('online', handleOnline);
    // Initial attempt to flush any leftover queue
    if (navigator.onLine) {
      processOfflineQueue();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [processOfflineQueue]);

  // Realtime settings synchronization across all computers/users (hardware settings excluded)
  useEffect(() => {
    if (!supabase) return;
    const settingsChannel = supabase.channel('settings_realtime_sync_channel', {
      config: { broadcast: { self: false } }
    });

    settingsChannel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, (payload) => {
        const row = payload.new as any;
        if (row && row.category && row.settings) {
          if (
            row.category === 'bank_webhook_incoming' ||
            (typeof row.category === 'string' && row.category.startsWith('bank_webhook_') && row.category !== 'bank_notifications_log')
          ) {
            if (row.settings._consumed !== true) {
              if (Array.isArray(row.settings.queue)) {
                syncBankWebhooksFromCloud();
              } else {
                const snapshotKey = `${row.id}|${row.updated_at || ''}`;
                if (!processedWebhookSnapshotsRef.current.has(snapshotKey)) {
                  processedWebhookSnapshotsRef.current.add(snapshotKey);
                  handleIncomingBankWebhook({ ...row.settings, _rowUpdatedAt: row.updated_at }, { rowId: row.id });
                }
              }
            }
            return;
          }
          if (row.category === 'bank_notifications_log') {
            if (Array.isArray(row.settings?.clearedIds)) {
              row.settings.clearedIds.forEach((cid: string) => clearedBankIdsRef.current.add(cid));
            }
            if (Array.isArray(row.settings?.clearedSigs)) {
              row.settings.clearedSigs.forEach((entry: any) => {
                if (Array.isArray(entry) && typeof entry[0] === 'string' && Number(entry[1]) > 0) {
                  const prevTs = clearedBankSigsRef.current.get(entry[0]) || 0;
                  if (Number(entry[1]) > prevTs) clearedBankSigsRef.current.set(entry[0], Number(entry[1]));
                }
              });
            }
            if (Array.isArray(row.settings?.notifications)) {
              const deduped = deduplicateBankNotifications(
                row.settings.notifications.filter((n: BankNotification) => !isBankNotifCleared(n))
              );
              bankNotificationsRef.current = deduped;
              setBankNotifications(deduped);
              if (typeof window !== 'undefined') {
                try {
                  localStorage.setItem('pos_bank_notifications', JSON.stringify(deduped));
                } catch {}
              }
            }
            return;
          }
          if (row.category === 'pos_quotations') {
            if (Array.isArray(row.settings?.quotations)) {
              setQuotations(row.settings.quotations);
              if (typeof window !== 'undefined') {
                try {
                  localStorage.setItem('pos_quotations', JSON.stringify(row.settings.quotations));
                } catch {}
              }
            }
            return;
          }
          if (row.category === 'favorites' || row.category === 'favorite_products') {
            const ids = row.settings.product_ids || row.settings.productIds;
            if (Array.isArray(ids)) {
              console.log(`[Cloud Favorites] Realtime update from postgres: ${ids.length} items`);
              favoriteProductIdsRef.current = ids;
              setFavoriteProductIds(ids);
              if (typeof window !== 'undefined') {
                localStorage.setItem('favorite_products', JSON.stringify(ids));
              }
            }
            return;
          }
          console.log(`[Cloud Settings] Received realtime update for category: ${row.category}`);
          setSettings(prev => {
            const currentCat = prev[row.category as keyof AppSettings] || {};
            // Preserve machine-specific hardware/printer settings on this computer
            if (row.category === 'printing') {
              return {
                ...prev,
                printing: {
                  ...row.settings,
                  printerName: prev.printing?.printerName,
                  thermalPrinterWidth: prev.printing?.thermalPrinterWidth,
                  useQzTray: prev.printing?.useQzTray,
                  enableDirectPrint: prev.printing?.enableDirectPrint
                }
              };
            }
            return {
              ...prev,
              [row.category]: {
                ...currentCat,
                ...row.settings
              }
            };
          });
        }
      })
      .on('broadcast', { event: 'favorites_updated' }, ({ payload }) => {
        if (payload?.productIds && Array.isArray(payload.productIds)) {
          console.log(`[Cloud Favorites] Realtime broadcast received: ${payload.productIds.length} items`);
          favoriteProductIdsRef.current = payload.productIds;
          setFavoriteProductIds(payload.productIds);
          if (typeof window !== 'undefined') {
            localStorage.setItem('favorite_products', JSON.stringify(payload.productIds));
          }
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(settingsChannel);
    };
  }, []);

  // Cross-device Realtime Mesh Channel for instant live synchronization across multiple computers
  useEffect(() => {
    if (!supabase) return;
    const meshChannel = supabase.channel('pos_realtime_mesh_channel', {
      config: { broadcast: { self: false } }
    });

    meshChannel
      // --- SALES BROADCAST ---
      .on('broadcast', { event: 'sale_created' }, ({ payload }) => {
        if (payload?.sale) {
          console.log('[Live Mesh] Live sale received from peer computer:', payload.sale.invoiceNumber || payload.sale.id);
          setSales(prev => {
            if (prev.some(s => s.id === payload.sale.id)) return prev;
            return [payload.sale, ...prev];
          });
          if (Array.isArray(payload.sale.items)) {
            setProducts(prevProds => prevProds.map(p => {
              const matched = payload.sale.items.find((item: any) => item.id === p.id);
              if (matched) {
                const qty = (Number(matched.qty) || 0) * (Number(matched.unit_conversion) || 1);
                return { ...p, stock_shop: Math.round((p.stock_shop || 0) - qty) };
              }
              return p;
            }));
          }
        }
      })
      .on('broadcast', { event: 'sale_updated' }, ({ payload }) => {
        if (payload?.sale) {
          setSales(prev => prev.map(s => s.id === payload.sale.id ? payload.sale : s));
        }
      })
      .on('broadcast', { event: 'sale_deleted' }, ({ payload }) => {
        if (payload?.saleId) {
          setSales(prev => prev.filter(s => s.id !== payload.saleId));
        }
      })

      // --- VENDORS BROADCAST ---
      .on('broadcast', { event: 'vendor_created' }, ({ payload }) => {
        if (payload?.vendor) {
          console.log('[Live Mesh] Live vendor received from peer computer:', payload.vendor.name_en);
          setVendors(prev => {
            if (prev.some(v => v.id === payload.vendor.id)) return prev;
            return [...prev, payload.vendor];
          });
        }
      })
      .on('broadcast', { event: 'vendor_updated' }, ({ payload }) => {
        if (payload?.vendor) {
          setVendors(prev => prev.map(v => v.id === payload.vendor.id ? payload.vendor : v));
        }
      })
      .on('broadcast', { event: 'vendor_deleted' }, ({ payload }) => {
        if (payload?.vendorId) {
          setVendors(prev => prev.filter(v => v.id !== payload.vendorId));
        }
      })

      // --- TRANSFER SLIPS (AWAITING TRANSFERS) BROADCAST ---
      .on('broadcast', { event: 'transfer_slip_changed' }, () => {
        console.log('[Live Mesh] Transfer slip update received from peer computer, refreshing awaiting transfers...');
        fetchTransferSlips();
      })

      // --- PURCHASES BROADCAST ---
      .on('broadcast', { event: 'purchase_created' }, ({ payload }) => {
        if (payload?.purchase) {
          setPurchases(prev => {
            if (prev.some(p => p.id === payload.purchase.id)) return prev;
            return [payload.purchase, ...prev];
          });
        }
      })
      .on('broadcast', { event: 'purchase_deleted' }, ({ payload }) => {
        if (payload?.purchaseId) {
          setPurchases(prev => prev.filter(p => p.id !== payload.purchaseId));
        }
      })

      // --- PENDING TRANSFERS BROADCAST ---
      .on('broadcast', { event: 'pending_transfers_sync' }, ({ payload }) => {
        if (payload?.pendingTransfers && Array.isArray(payload.pendingTransfers)) {
          console.log('[Live Mesh] Pending transfers live sync received:', payload.pendingTransfers.length);
          setPendingTransfers(payload.pendingTransfers);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('pending_transfers', JSON.stringify(payload.pendingTransfers));
            } catch {}
          }
        }
      })

      // --- CUSTOMERS REALTIME BROADCAST ---
      .on('broadcast', { event: 'customer_balance_updated' }, ({ payload }) => {
        if (payload?.customerId && payload?.newBalance !== undefined) {
          console.log('[Live Mesh] Customer balance update received from peer computer:', payload.customerId, payload.newBalance);
          setCustomers(prev => prev.map(c =>
            c.id === payload.customerId
              ? { ...c, outstanding_balance: Number(payload.newBalance), updated_at: payload.updatedAt || new Date().toISOString() }
              : c
          ));
        }
      })
      .on('broadcast', { event: 'customer_created' }, ({ payload }) => {
        if (payload?.customer) {
          console.log('[Live Mesh] Live customer received from peer computer:', payload.customer.name_en || payload.customer.id);
          setCustomers(prev => {
            if (prev.some(c => c.id === payload.customer.id)) return prev;
            return [...prev, payload.customer];
          });
        }
      })
      .on('broadcast', { event: 'customer_updated' }, ({ payload }) => {
        if (payload?.customer) {
          console.log('[Live Mesh] Customer update received from peer computer:', payload.customer.name_en || payload.customer.id);
          setCustomers(prev => prev.map(c =>
            c.id === payload.customer.id ? { ...c, ...payload.customer } : c
          ));
        }
      })
      .on('broadcast', { event: 'settlement_created' }, ({ payload }) => {
        if (payload?.customerId && payload?.settlement) {
          console.log('[Live Mesh] Settlement received from peer computer for customer:', payload.customerId);
          setCustomers(prev => prev.map(c => {
            if (c.id !== payload.customerId) return c;
            const history = c.settlement_history || [];
            if (history.some(s => s.id === payload.settlement.id)) return c;
            return {
              ...c,
              outstanding_balance: payload.settlement.new_outstanding !== undefined ? payload.settlement.new_outstanding : c.outstanding_balance,
              settlement_history: [payload.settlement, ...history]
            };
          }));
        }
      })

      // --- DATABASE POSTGRES_CHANGES FALLBACK ---
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, (payload) => {
        const row = payload.new as any;
        if (!row || !row.id) return;
        if (payload.eventType === 'INSERT') {
          setCustomers(prev => {
            if (prev.some(c => c.id === row.id)) return prev;
            return [...prev, { ...row, settlement_history: [] }];
          });
        } else if (payload.eventType === 'UPDATE') {
          setCustomers(prev => prev.map(c =>
            c.id === row.id ? { ...c, ...row, settlement_history: c.settlement_history || [] } : c
          ));
        } else if (payload.eventType === 'DELETE') {
          const oldRow = payload.old as any;
          if (oldRow?.id) {
            setCustomers(prev => prev.filter(c => c.id !== oldRow.id));
          }
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sales' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldRow = payload.old as any;
          if (oldRow?.id) {
            setSales(prev => prev.filter(s => s.id !== oldRow.id));
          }
          return;
        }
        const row = payload.new as any;
        if (!row) return;
        setSales(prev => {
          let items = row.items;
          if (typeof items === 'string') {
            try { items = JSON.parse(items); } catch { items = []; }
          }
          let splitDetails = row.split_details;
          if (typeof splitDetails === 'string') {
            try { splitDetails = JSON.parse(splitDetails); } catch { splitDetails = null; }
          }
          const cust = customers.find(c => c.id.toLowerCase() === row.customer_id?.toLowerCase()) || null;
          const mappedSale: Sale = {
            ...row,
            date: row.date,
            items: Array.isArray(items) ? items : [],
            customer: cust,
            customerId: row.customer_id || undefined,
            customer_id: row.customer_id || undefined,
            grandTotal: Number(row.grand_total || 0),
            paymentMethod: String(row.payment_method || 'cash').toLowerCase() as any,
            paidAmount: Number(row.paid_amount || 0),
            balance: Number(row.balance || 0),
            invoiceNumber: row.invoice_number || `INV-${String(row.id).slice(-6)}`,
            splitDetails
          };
          if (prev.some(s => s.id === row.id)) {
            return prev.map(s => s.id === row.id ? mappedSale : s);
          }
          return [mappedSale, ...prev];
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendors' }, () => {
        syncRecentVendors();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transfer_slips' }, () => {
        fetchTransferSlips();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'purchases' }, (payload) => {
        const row = payload.new as any;
        if (!row) return;
        setPurchases(prev => {
          if (prev.some(p => p.id === row.id)) return prev;
          const matchedVendor = vendors.find(v => v.id === row.vendor_id);
          const vendorName = row.vendor || row.vendor_name || matchedVendor?.name_en || matchedVendor?.name_dv || '';
          return [{
            id: row.id,
            date: row.date,
            vendor: vendorName,
            vendorId: row.vendor_id,
            billNumber: row.bill_number || '',
            amount: Number(row.amount || 0),
            gstAmount: Number(row.gst_amount || 0),
            description: row.description || '',
            items: row.items || []
          }, ...prev];
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(meshChannel);
    };
  }, [fetchTransferSlips, syncRecentVendors, customers]);

  const [openCarts, setOpenCarts] = useState<Map<string, Cart>>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('open_carts');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          return new Map(parsed);
        } catch (e) {
          console.error('Error parsing open_carts', e);
        }
      }
    }
    const initialCartId = `cart-${Date.now()}`;
    return new Map([[initialCartId, { id: initialCartId, displayNumber: 1, customer: null, items: [] }]]);
  });
  const [activeCartId, setActiveCartId] = useState<string>([...openCarts.keys()][0]);

  useEffect(() => {
    localStorage.setItem('open_carts', JSON.stringify(Array.from(openCarts.entries())));
  }, [openCarts]);

  useEffect(() => {
    localStorage.setItem('pending_transfers', JSON.stringify(pendingTransfers));
  }, [pendingTransfers]);

  const [isPurchaseWindowOpen, setIsPurchaseWindowOpen] = useState(false);
  const [isPurchaseWindowMinimized, setIsPurchaseWindowMinimized] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);

  const [settings, setSettings] = useState<AppSettings>(() => {
    const defaultSettings: AppSettings = {
      shop: {
        shopName: 'My Retail Shop',
        shopAddress: 'Male, Maldives',
        shopPhone: '9336337',
        shopEmail: 'info@myshop.com',
        tinNumber: '1021550GST501',
        currency: 'MVR',
        taxRate: 8,
        receiptHeader: 'Thank you for shopping with us!',
        receiptFooter: 'Visit us again soon!',
        logo: '',
        enableCardPayment: true,
      },
      accounting: {
        fiscalYearStart: 'January',
        accountingMethod: 'accrual',
        taxCalculation: 'inclusive',
        defaultPaymentTerms: 'due_on_receipt',
        enableCreditSales: true,
        creditLimit: 10000,
        latePaymentFee: 5,
        latePaymentGracePeriod: 7,
      },
      software: {
        language: 'dv',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '24-hour',
        theme: 'light',
        autoBackup: true,
        backupFrequency: 'daily',
        dataRetentionPeriod: 365,
        enableAnalytics: true,
        enableNotifications: true,
        storageCdnUrl: '',
      },
      general: {
        appName: 'Retail POS System',
        appVersion: '1.0.0',
        enableMultiCart: true,
        maxCarts: 5,
        barcodeScannerEnabled: true,
        receiptPrinterEnabled: true,
        defaultDiscount: 0,
        enableLoyaltyProgram: true,
        loyaltyAmountPerPoint: 20,
        loyaltyPointsValue: 10,
        loyaltyMinRedeemPoints: 10,
        enableCustomerDisplay: true,
        customerDisplayIdleTimeout: 10,
        customerDisplayOffers: [],
        geminiApiKey: '',
        geminiModel: 'gemini-3.8-flash',
      },
      reports: {
        defaultReportType: 'sales',
        defaultTimeRange: 'today',
        includeZeroSales: false,
        includeReturns: true,
        includeDiscounts: true,
        includeTaxes: true,
        groupBy: 'day',
        sortBy: 'date',
        sortOrder: 'desc',
        reportFormat: 'pdf',
        includeCharts: true,
        invoiceHeader: 'INVOICE',
        invoiceFooter: 'Thank you for your business!',
        quotationHeader: 'QUOTATION',
        quotationFooter: 'Valid for 30 days.',
        customerOutstandingHeader: 'CUSTOMER OUTSTANDING REPORT',
        customerOutstandingFooter: 'Please settle your balance as soon as possible.',
        showLogo: true,
        showContactInfo: true,
      },
      printing: {
        printReceiptOnCheckout: true,
        printMode: 'ask',
        printerName: '',
        thermalPrinterWidth: '80mm',
        enableDirectPrint: false,
        useQzTray: false,
      },
      telegram: {
        botToken: '8815725998:AAHVMSujW5JM-ND4CJAzPr_Qsj_enXm2cYQ',
        botUsername: 'Bbacksh0p_bot',
        autoSendPaymentReceipts: true,
        autoSendSaleReceipts: false,
        webhookUrl: 'https://bback.store/api/telegram-webhook',
        ownerChatId: '',
        autoExecutiveBriefing: true,
        autoCreditReminderThreshold: true,
        creditReminderThresholdPct: 90,
        autoMonthlyCreditReminder: true,
        lastMonthlyReminderSentMonth: '',
        lastNightlyBriefingDate: '',
      },
    };

    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('app_settings');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          return {
            ...defaultSettings,
            ...parsed,
            shop: { ...defaultSettings.shop, ...(parsed.shop || {}) },
            accounting: { ...defaultSettings.accounting, ...(parsed.accounting || {}) },
            software: { ...defaultSettings.software, ...(parsed.software || {}) },
            general: { ...defaultSettings.general, ...(parsed.general || {}) },
            reports: { ...defaultSettings.reports, ...(parsed.reports || {}) },
            printing: { ...defaultSettings.printing, ...(parsed.printing || {}) },
            telegram: { ...defaultSettings.telegram, ...(parsed.telegram || {}) },
          };
        } catch (e) {
          console.error('Error parsing settings from localStorage', e);
        }
      }
    }
    return defaultSettings;
  });

  useEffect(() => {
    if (settings) {
      localStorage.setItem('app_settings', JSON.stringify(settings));
    }
  }, [settings]);

  const clearCart = (cartId: string) => {
    // Logic as before
  };

  const updateStock = async (productId: string, newStock: number, location: 'shop' | 'godown' = 'shop') => {
    try {
      const intStock = Math.round(Number(newStock)) || 0;
      const nowIso = new Date().toISOString();
      const payload = location === 'godown'
        ? { stock_godown: intStock, updated_at: nowIso }
        : { stock_shop: intStock, updated_at: nowIso };

      const { error } = await supabase
        .from('products')
        .update(payload)
        .eq('id', productId);

      if (error) throw error;

      setProducts(prev => prev.map(p =>
        p.id === productId ? { ...p, ...(location === 'godown' ? { stock_godown: intStock } : { stock_shop: intStock }) } : p
      ));

      // Broadcast stock update so mobile audit app syncs immediately
      if (supabase) {
        try {
          supabase.channel('stock_audit_realtime_channel').send({
            type: 'broadcast',
            event: 'audit_stock_committed',
            payload: { productId, ...(location === 'godown' ? { stock_godown: intStock } : { stock_shop: intStock }) }
          });
        } catch (e) {}
      }
    } catch (error) {
      console.error('Error updating stock:', error);
      showError('Failed to update stock in database');
    }
  };

  const transferStock = async (productId: string, from: 'shop' | 'godown', to: 'shop' | 'godown', amount: number) => {
    try {
      const product = products.find(p => p.id === productId);
      if (!product) return;

      const sourceStock = from === 'shop' ? product.stock_shop : product.stock_godown;
      if (sourceStock < amount) return;

      const nowIso = new Date().toISOString();
      const updateData = {
        stock_shop: Math.round(from === 'shop' ? product.stock_shop - amount : product.stock_shop + amount),
        stock_godown: Math.round(from === 'godown' ? product.stock_godown - amount : product.stock_godown + amount),
        updated_at: nowIso
      };

      const { error } = await supabase
        .from('products')
        .update(updateData)
        .eq('id', productId);

      if (error) throw error;

      setProducts(prev => prev.map(p => {
        if (p.id !== productId) return p;
        return { ...p, ...updateData };
      }));

      // Broadcast stock transfer so mobile audit app syncs immediately
      if (supabase) {
        try {
          supabase.channel('stock_audit_realtime_channel').send({
            type: 'broadcast',
            event: 'audit_stock_committed',
            payload: { productId, stock_shop: updateData.stock_shop, stock_godown: updateData.stock_godown }
          });
        } catch (e) {}
      }
    } catch (error) {
      console.error('Error transferring stock:', error);
      showError('Failed to transfer stock in database');
    }
  };

  const awardLoyaltyPoints = async (customerId: string, points: number) => {
    try {
      const customer = customers.find(c => c.id === customerId);
      const currentPts = customer?.loyalty_points || 0;
      const newPoints = currentPts + points;

      const { error } = await supabase
        .from('customers')
        .update({ loyalty_points: newPoints })
        .eq('id', customerId);

      if (error) {
        console.warn('Supabase update loyalty_points error:', error);
      }

      setCustomers(prev => prev.map(c =>
        c.id === customerId ? { ...c, loyalty_points: (c.loyalty_points || 0) + points } : c
      ));

      showSuccess(`⭐ +${points} Loyalty Points (ލޯޔަލްޓީ ޕޮއިންޓް) awarded!`);
    } catch (error) {
      console.error('Error awarding loyalty points:', error);
    }
  };

  const redeemLoyaltyPoints = async (customerId: string, points: number) => {
    try {
      const customer = customers.find(c => c.id === customerId);
      const currentPts = customer?.loyalty_points || 0;
      const newPoints = Math.max(0, currentPts - points);

      const { error } = await supabase
        .from('customers')
        .update({ loyalty_points: newPoints })
        .eq('id', customerId);

      if (error) {
        console.warn('Supabase update loyalty_points error:', error);
      }

      setCustomers(prev => prev.map(c =>
        c.id === customerId ? { ...c, loyalty_points: Math.max(0, (c.loyalty_points || 0) - points) } : c
      ));

      showSuccess(`⭐ -${points} Loyalty Points (ލޯޔަލްޓީ ޕޮއިންޓް) redeemed!`);
    } catch (error) {
      console.error('Error redeeming loyalty points:', error);
    }
  };

  const updateCustomerBalance = async (customerId: string, amount: number) => {
    const customer = customers.find(c => c.id === customerId);
    if (!customer) {
      console.error('Customer not found for balance update:', customerId);
      return;
    }

    const newBalance = (customer.outstanding_balance || 0) + amount;
    const nowIso = new Date().toISOString();

    // 1. Immediately update local state
    setCustomers(prev => prev.map(c =>
      c.id === customerId ? { ...c, outstanding_balance: newBalance, updated_at: nowIso } : c
    ));

    // 2. Realtime peer broadcast to all open computers/windows
    broadcastLiveSync('customer_balance_updated', { customerId, newBalance, updatedAt: nowIso });

    // 3. Persist to cloud or queue offline
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        queueOfflineAction('update_customer_balance', { customerId, newBalance, updatedAt: nowIso });
        return;
      }

      const { error } = await supabase
        .from('customers')
        .update({ outstanding_balance: newBalance, updated_at: nowIso })
        .eq('id', customerId);

      if (error) {
        console.warn('Network error updating balance, queued for offline sync:', error);
        queueOfflineAction('update_customer_balance', { customerId, newBalance, updatedAt: nowIso });
      }
    } catch (error) {
      console.warn('Exception updating customer balance, queued for offline sync:', error);
      queueOfflineAction('update_customer_balance', { customerId, newBalance, updatedAt: nowIso });
    }
  };

  const generateInvoiceNumber = (dateStr: string, isCredit: boolean, existingSales: Sale[]) => {
    const prefix = isCredit ? 'CRINV/' : 'INV/';
    const extracted = extractDateOnly(dateStr || new Date());
    const parts = extracted.includes('-') ? extracted.split('-') : [];
    const year = parts[0]?.length === 4 ? parts[0].slice(-2) : new Date().getFullYear().toString().slice(-2);
    const month = parts[1] ? parts[1].padStart(2, '0') : (new Date().getMonth() + 1).toString().padStart(2, '0');
    
    const prefixStr = `${prefix}${year}/${month}/`;
    
    let maxSeq = 0;
    (existingSales || []).forEach(s => {
      if (s.invoiceNumber && s.invoiceNumber.startsWith(prefixStr)) {
        const seqStr = s.invoiceNumber.slice(prefixStr.length);
        const seq = parseInt(seqStr, 10);
        if (!isNaN(seq) && seq > maxSeq) {
          maxSeq = seq;
        }
      }
    });
    
    const nextSeq = (maxSeq + 1).toString().padStart(3, '0');
    return `${prefixStr}${nextSeq}`;
  };

  const addSale = async (sale: Sale): Promise<Sale> => {
    const isCredit = String(sale.paymentMethod).toLowerCase() === 'credit';
    const invoiceNumber = sale.invoiceNumber || generateInvoiceNumber(sale.date, isCredit, sales);
    const saleWithInvoice = { ...sale, invoiceNumber, date: sale.date || toISODatetime() };

    console.log('Adding sale (offline resilient):', saleWithInvoice.id, saleWithInvoice.paymentMethod, saleWithInvoice.invoiceNumber);

    // 1. Immediately add to local state
    setSales(prev => [saleWithInvoice, ...prev]);

    // 2. Batch update local product stock ONCE instead of calling setProducts in loop
    const stockDeductions = new Map<string, number>();
    sale.items.forEach((item) => {
      const qtyToDeduct = item.qty * (item.unit_conversion || 1);
      stockDeductions.set(item.id, (stockDeductions.get(item.id) || 0) + qtyToDeduct);
    });

    if (stockDeductions.size > 0) {
      setProducts(prev => prev.map(p => {
        const deduct = stockDeductions.get(p.id);
        if (deduct !== undefined) {
          return { ...p, stock_shop: Math.round(p.stock_shop - deduct) };
        }
        return p;
      }));

      // Asynchronously update cloud database in background
      Promise.all(Array.from(stockDeductions.entries()).map(async ([productId, deduct]) => {
        const prod = products.find(p => p.id === productId);
        if (prod) {
          const intStock = Math.round(prod.stock_shop - deduct);
          const nowIso = new Date().toISOString();
          await supabase.from('products').update({ stock_shop: intStock, updated_at: nowIso }).eq('id', productId).catch(() => {});
          try {
            supabase.channel('stock_audit_realtime_channel').send({
              type: 'broadcast',
              event: 'audit_stock_committed',
              payload: { productId, stock_shop: intStock }
            });
          } catch (e) {}
        }
      })).catch(() => {});
    }

    const salePayload = {
      id: saleWithInvoice.id,
      date: saleWithInvoice.date,
      customer_id: saleWithInvoice.customer?.id || null,
      items: saleWithInvoice.items,
      grand_total: Number(saleWithInvoice.grandTotal),
      payment_method: String(saleWithInvoice.paymentMethod).toLowerCase(),
      paid_amount: saleWithInvoice.paidAmount !== undefined ? Number(saleWithInvoice.paidAmount) : null,
      balance: saleWithInvoice.balance !== undefined ? Number(saleWithInvoice.balance) : null,
      invoice_number: saleWithInvoice.invoiceNumber,
      split_details: saleWithInvoice.splitDetails || null
    };

    // 3. Persist to DB if online, else queue
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        queueOfflineAction('insert_sale', salePayload);
      } else {
        const { error } = await supabase.from('sales').insert([salePayload]);
        if (error) {
          console.warn('Error inserting sale to cloud, queuing for offline sync:', error);
          queueOfflineAction('insert_sale', salePayload);
        }
      }
    } catch (err) {
      console.warn('Network exception adding sale, queuing for offline sync:', err);
      queueOfflineAction('insert_sale', salePayload);
    }

    // Broadcast new sale to all peer computers instantly via WebSockets
    broadcastLiveSync('sale_created', { sale: saleWithInvoice });

    // Automatic 90% credit threshold reminder via Telegram if online
    if (saleWithInvoice.customer?.id && settings.telegram?.autoCreditReminderThreshold !== false && (typeof navigator === 'undefined' || navigator.onLine)) {
      const cust = customers.find(c => c.id === saleWithInvoice.customer?.id);
      if (cust && cust.telegram_chat_id && cust.credit_limit > 0) {
        const thresholdPct = settings.telegram?.creditReminderThresholdPct || 90;
        const limit = Number(cust.credit_limit);
        const isCreditTx = String(saleWithInvoice.paymentMethod).toLowerCase() === 'credit' ||
          (String(saleWithInvoice.paymentMethod).toLowerCase() === 'split' && saleWithInvoice.splitDetails?.some((d: any) => d.method?.toLowerCase() === 'credit'));
        const creditAmount = isCreditTx 
          ? (String(saleWithInvoice.paymentMethod).toLowerCase() === 'credit' 
              ? Number(saleWithInvoice.grandTotal) 
              : saleWithInvoice.splitDetails?.filter((d: any) => d.method?.toLowerCase() === 'credit').reduce((s: number, d: any) => s + d.amount, 0) || 0)
          : 0;
        const newBalance = (cust.outstanding_balance || 0) + creditAmount;
        if (newBalance >= limit * (thresholdPct / 100)) {
          sendAutomatedCreditReminder({
            chatId: cust.telegram_chat_id,
            customer: cust,
            shopSettings: settings.shop,
            balance: newBalance,
            isThreshold: true,
            thresholdPct,
            creditLimit: limit,
            token: settings.telegram?.botToken,
          }).catch(e => console.warn('Credit threshold alert error:', e));
        }
      }
    }

    return saleWithInvoice;
  };

  // --- Sale Return & Item Exchange ---
  const processReturn = async (
    originalSale: Sale,
    returnItems: ReturnItem[],
    options?: ProcessReturnOptions
  ): Promise<Sale | undefined> => {
    if (!returnItems || returnItems.length === 0) return undefined;

    const mode = options?.mode || 'refund';
    const exchangeItems = mode === 'exchange' ? (options?.exchangeItems || []) : [];

    const returnTotal = returnItems.reduce((sum, ri) => sum + (ri.returnQty * ri.unitPrice), 0);
    const exchangeTotal = exchangeItems.reduce((sum, ei) => sum + (Number(ei.price || 0) * Number(ei.qty || 0)), 0);
    const netTotal = mode === 'exchange' ? (exchangeTotal - returnTotal) : -Math.abs(returnTotal);

    const origMethod = String(originalSale.paymentMethod || (originalSale as any).payment_method || 'cash').toLowerCase();
    const isOrigCredit = origMethod === 'credit';

    // Determine effective payment method for the return/exchange record
    let effectivePaymentMethod: Sale['paymentMethod'] = 'cash';
    if (mode === 'refund') {
      effectivePaymentMethod = options?.refundMethod || (isOrigCredit ? 'credit' : 'cash');
    } else {
      if (netTotal > 0) {
        effectivePaymentMethod = options?.paymentMethodForDiff || 'cash';
      } else if (netTotal < 0) {
        effectivePaymentMethod = options?.refundMethod || (isOrigCredit ? 'credit' : 'cash');
      } else {
        effectivePaymentMethod = 'cash';
      }
    }

    // 1. Restore stock for each returned item, and deduct stock for any exchange replacement items
    const stockAdjustments = new Map<string, number>();
    for (const ri of returnItems) {
      const conv = Number(ri.unitConversion || 1);
      const restoreUnits = ri.returnQty * conv;
      stockAdjustments.set(ri.itemId, (stockAdjustments.get(ri.itemId) || 0) + restoreUnits);
    }
    for (const ei of exchangeItems) {
      const conv = Number(ei.unit_conversion || 1);
      const deductUnits = Number(ei.qty || 0) * conv;
      stockAdjustments.set(ei.id, (stockAdjustments.get(ei.id) || 0) - deductUnits);
    }

    for (const [productId, delta] of stockAdjustments.entries()) {
      if (delta === 0) continue;
      const product = products.find(p => p.id === productId);
      if (product) {
        await updateStock(product.id, Math.max(0, (product.stock_shop || 0) + delta));
      }
    }

    // 2. Build items list for the Return / Exchange audit invoice
    const returnedCartItems: CartItem[] = returnItems.map(ri => ({
      id: ri.itemId,
      name: `[RETURN] ${ri.name}`,
      name_dv: `[RETURN] ${ri.name}`,
      name_en: `[RETURN] ${ri.name}`,
      barcode: '',
      price: -Math.abs(ri.unitPrice),
      qty: ri.returnQty,
      selected_unit: ri.selectedUnit,
      selected_flavour: ri.selectedFlavour,
      unit_conversion: ri.unitConversion || 1,
      stock_shop: 0,
      category: 'RETURN',
    } as any));

    const replacementCartItems: CartItem[] = exchangeItems.map(ei => ({
      ...ei,
      name_en: `[EXCHANGE] ${ei.name_en || ei.name_dv || 'Item'}`,
      name_dv: ei.name_dv || ei.name_en || 'Item',
      category: ei.category || 'EXCHANGE',
    }));

    const prefix = mode === 'exchange' ? 'EXG' : 'RET';
    const baseInv = originalSale.invoiceNumber || (originalSale as any).invoice_number || originalSale.id.slice(-6).toUpperCase();
    const shortSuffix = Math.floor(100 + Math.random() * 900);
    const returnInvoiceNumber = `${prefix}-${baseInv}-${shortSuffix}`;

    const resolvedPaidAmount =
      effectivePaymentMethod === 'credit'
        ? 0
        : netTotal > 0 && options?.tenderedAmount && options.tenderedAmount >= netTotal
          ? options.tenderedAmount
          : netTotal;

    const resolvedBalance =
      effectivePaymentMethod === 'credit' && netTotal > 0
        ? netTotal
        : 0;

    const returnSale: Sale = {
      id: crypto.randomUUID(),
      date: toISODatetime(),
      customer: originalSale.customer || null,
      customerId: originalSale.customer?.id || originalSale.customerId || originalSale.customer_id,
      customer_id: originalSale.customer?.id || originalSale.customer_id || originalSale.customerId,
      items: [...returnedCartItems, ...replacementCartItems],
      grandTotal: Number(netTotal.toFixed(2)),
      paymentMethod: effectivePaymentMethod,
      invoiceNumber: returnInvoiceNumber,
      paidAmount: Number(resolvedPaidAmount.toFixed(2)),
      balance: Number(resolvedBalance.toFixed(2)),
    };

    // Insert return/exchange record directly
    try {
      await supabase.from('sales').insert([{
        id: returnSale.id,
        date: returnSale.date,
        customer_id: returnSale.customer?.id || returnSale.customer_id || null,
        items: returnSale.items,
        grand_total: returnSale.grandTotal,
        payment_method: effectivePaymentMethod,
        paid_amount: returnSale.paidAmount,
        balance: returnSale.balance,
        invoice_number: returnSale.invoiceNumber,
        split_details: null,
      }]);
      setSales(prev => [returnSale, ...prev]);
      broadcastLiveSync('sale_created', { sale: returnSale });
    } catch (err) {
      console.error('Error recording return/exchange sale:', err);
      throw err;
    }

    // 3. Adjust customer outstanding balance if applicable
    const custId = originalSale.customer?.id || originalSale.customerId || originalSale.customer_id;
    if (custId && effectivePaymentMethod === 'credit' && netTotal !== 0) {
      try {
        await updateCustomerBalance(custId, netTotal);
      } catch (err) {
        console.warn('Could not adjust credit balance for return/exchange:', err);
      }
    }

    const currency = settings.shop?.currency || 'MVR';
    if (mode === 'exchange') {
      if (netTotal > 0) {
        showSuccess(`Exchange processed! Collected ${currency} ${netTotal.toFixed(2)} difference. Stock updated.`);
      } else if (netTotal < 0) {
        showSuccess(`Exchange processed! Refunded ${currency} ${Math.abs(netTotal).toFixed(2)} difference. Stock updated.`);
      } else {
        showSuccess(`Even exchange processed! Stock updated.`);
      }
    } else {
      showSuccess(`Return processed: ${currency} ${returnTotal.toFixed(2)} ${effectivePaymentMethod === 'credit' ? 'credited to customer account' : 'refunded'}. Stock restored.`);
    }

    return returnSale;
  };

  const loadSalesForDateRange = async (startDate: string, endDate: string) => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('sales')
        .select('*')
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: false });

      if (!error && data && data.length > 0) {
        setSales(prev => {
          const map = new Map(prev.map(s => [s.id, s]));
          data.forEach((s: any) => {
            let items = s.items;
            if (typeof items === 'string') {
              try { items = JSON.parse(items); } catch (e) { items = []; }
            }
            let splitDetails = s.split_details;
            if (typeof splitDetails === 'string') {
              try { splitDetails = JSON.parse(splitDetails); } catch (e) { splitDetails = null; }
            }
            map.set(s.id, {
              ...s,
              date: s.date,
              items: Array.isArray(items) ? items : [],
              customer: customers.find(c => c.id.toLowerCase() === s.customer_id?.toLowerCase()) || null,
              grandTotal: Number(s.grand_total || 0),
              paymentMethod: String(s.payment_method || 'cash').toLowerCase() as any,
              paidAmount: Number(s.paid_amount || 0),
              balance: Number(s.balance || 0),
              invoiceNumber: s.invoice_number || `INV-${String(s.id).slice(-6)}`,
              splitDetails: splitDetails
            });
          });
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          );
        });
      }
    } catch (e) {
      console.warn('Error loading sales for range:', e);
    }
  };

  const addCustomer = async (customer: Customer) => {
    try {
      // Strip settlement_history as it's a relation, not a column
      const { settlement_history, ...customerData } = customer;
      
      const insertPayload: any = {
        code: customerData.code,
        name_dv: customerData.name_dv,
        name_en: customerData.name_en,
        phone: customerData.phone,
        email: customerData.email || '',
        credit_limit: Number(customerData.credit_limit) || 0,
        loyalty_points: Number(customerData.loyalty_points) || 0,
        outstanding_balance: Number(customerData.outstanding_balance) || 0,
        allow_discount: customerData.allow_discount !== false,
        discount_percent: Math.max(0, Number(customerData.discount_percent || 0))
      };
      if (customerData.telegram_chat_id) {
        insertPayload.telegram_chat_id = customerData.telegram_chat_id;
      }
      
      let { data, error } = await supabase
        .from('customers')
        .insert(insertPayload)
        .select()
        .single();

      if (error && (error.message?.includes('allow_discount') || error.message?.includes('discount_percent'))) {
        const fallbackInsert = { ...insertPayload };
        delete fallbackInsert.allow_discount;
        delete fallbackInsert.discount_percent;
        const retryInsert = await supabase
          .from('customers')
          .insert(fallbackInsert)
          .select()
          .single();
        data = retryInsert.data;
        error = retryInsert.error;
      }

      if (error) {
        console.error('Supabase error adding customer:', error);
        throw error;
      }

      if (data) {
        setCustomers(prev => [...prev, data]);
        broadcastLiveSync('customer_created', { customer: data });
        showSuccess('Customer added successfully');
        return data;
      }
    } catch (err: any) {
      if (err.code === '23505') {
        // Customer already exists, fetch it with a simpler query first
        const { data: existing, error: fetchError } = await supabase
          .from('customers')
          .select('*')
          .eq('code', customer.code)
          .maybeSingle();
        
        if (existing) {
          // If we have history locally, preserve it or just set empty
          const fullCustomer = { ...existing, settlement_history: [] };
          
          setCustomers(prev => {
            if (prev.some(c => c.id === fullCustomer.id)) return prev;
            return [...prev, fullCustomer];
          });
          broadcastLiveSync('customer_created', { customer: fullCustomer });
          showSuccess('Customer already exists, using existing details');
          return fullCustomer;
        } else if (fetchError) {
           console.error('Fetch error after conflict:', fetchError);
        }
      }
      console.error('Detailed error adding customer:', err);
      showError('Failed to save customer: ' + (err.message || 'Unknown error'));
      return null;
    }
  };

  const updateCustomer = async (customer: Customer) => {
    try {
      if (!customer.id) {
        throw new Error('Customer ID is required');
      }

      const payload: any = {
        name_dv: customer.name_dv,
        name_en: customer.name_en,
        phone: customer.phone || '',
        email: customer.email || '',
        credit_limit: Number(customer.credit_limit) || 0,
        loyalty_points: Number(customer.loyalty_points) || 0,
        outstanding_balance: Number(customer.outstanding_balance) || 0,
        allow_discount: customer.allow_discount !== false,
        discount_percent: Math.max(0, Number(customer.discount_percent || 0)),
        updated_at: new Date().toISOString()
      };
      if (customer.code) {
        payload.code = customer.code;
      }
      if (customer.telegram_chat_id !== undefined) {
        payload.telegram_chat_id = customer.telegram_chat_id ? Number(customer.telegram_chat_id) : null;
      }

      let { error } = await supabase
        .from('customers')
        .update(payload)
        .eq('id', customer.id);

      // Defensive fallback if optional columns are not in schema cache yet
      if (error && (
        error.message?.includes('telegram_chat_id') ||
        error.message?.includes('allow_discount') ||
        error.message?.includes('discount_percent')
      )) {
        console.warn('customers schema cache warning, retrying without missing optional columns:', error);
        const fallbackPayload = { ...payload };
        if (error.message?.includes('telegram_chat_id')) delete fallbackPayload.telegram_chat_id;
        if (error.message?.includes('allow_discount')) delete fallbackPayload.allow_discount;
        if (error.message?.includes('discount_percent')) delete fallbackPayload.discount_percent;
        const retryResult = await supabase
          .from('customers')
          .update(fallbackPayload)
          .eq('id', customer.id);
        error = retryResult.error;
      }

      if (error) throw error;

      const merged = { ...customer, ...payload };
      setCustomers(prev => prev.map(c =>
        c.id === customer.id ? merged : c
      ));
      broadcastLiveSync('customer_updated', { customer: merged });
      showSuccess('Customer updated successfully');
    } catch (error: any) {
      console.error('Error updating customer:', error);
      showError('Failed to update customer: ' + (error.message || 'Unknown error'));
      throw error;
    }
  };

  const customersRef = React.useRef(customers);
  const salesRef = React.useRef(sales);
  const settingsRef = React.useRef(settings);

  useEffect(() => {
    customersRef.current = customers;
    salesRef.current = sales;
    settingsRef.current = settings;
  }, [customers, sales, settings]);

  // Background listener for incoming Telegram Bot commands (/start, /balance, /account, /help)
  useEffect(() => {
    let isMounted = true;
    let isChecking = false;

    const checkUpdates = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!isMounted || isChecking) return;
      const currentSettings = settingsRef.current;
      if (currentSettings.telegram?.enabled === false) return;

      try {
        isChecking = true;
        const currentCustomers = customersRef.current;
        const currentSales = salesRef.current;

        await processPendingTelegramUpdates({
          customers: currentCustomers,
          sales: currentSales,
          settlements: currentCustomers.flatMap(c => c.settlement_history || []),
          onCustomerLinked: async (customerId: string, chatId: number) => {
            if (!customerId || !chatId) return;
            try {
              if (supabase) {
                await supabase
                  .from('customers')
                  .update({ telegram_chat_id: chatId, updated_at: new Date().toISOString() })
                  .eq('id', customerId);
              }
              setCustomers(prev =>
                prev.map(c => (c.id === customerId ? { ...c, telegram_chat_id: chatId } : c))
              );
            } catch (err) {
              console.warn('Background link error:', err);
            }
          },
          onTransferSlipReceived: async (slipData: any) => {
            try {
              let savedSlip: TransferSlip = {
                id: `slip-${Date.now()}`,
                ...slipData,
              };
              if (supabase) {
                const { data, error } = await supabase
                  .from('transfer_slips')
                  .insert(slipData)
                  .select()
                  .maybeSingle();
                if (!error && data) {
                  savedSlip = data as TransferSlip;
                }
              }
              setTransferSlips(prev => {
                if (prev.some(s => s.file_id === savedSlip.file_id)) return prev;
                const next = [savedSlip, ...prev];
                try {
                  localStorage.setItem('pos_transfer_slips', JSON.stringify(next));
                } catch {}
                return next;
              });
              broadcastLiveSync('transfer_slip_changed', { slip: savedSlip });
              showSuccess(`💳 New transfer slip received from ${slipData.customer_name}!`);
            } catch (err) {
              console.warn('Error saving received slip:', err);
            }
          },
          shopSettings: currentSettings.shop,
          token: currentSettings.telegram?.botToken,
        });
      } catch (err) {
        // Silent background polling
      } finally {
        isChecking = false;
      }
    };

    // Initial check after 2 seconds, then poll gently every 15 seconds when tab is active
    const initialTimer = setTimeout(checkUpdates, 2000);
    const interval = setInterval(checkUpdates, 15000);

    return () => {
      isMounted = false;
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, []);

  // Automated Midnight Store Close Executive Briefing & 1st of Month Overdue Reminders Scheduler
  const isBriefingSendingRef = useRef(false);

  useEffect(() => {
    const runScheduledAutomations = async () => {
      // 0. Wait until initial data has finished loading so we NEVER compute on empty uninitialized state
      if (!isInitialDataLoaded) return;

      const now = new Date();
      const todayIso = toISODate(now);
      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const groupChat = settings.shop?.telegramGroupChatId || settings.telegram?.groupChatId || settings.telegram?.ownerChatId || '-1003102434685';

      // 1. Store Close Executive Briefing to B BACK Group (strictly at 23:58-23:59 of that day only)
      if (groupChat) {
        const isBriefingTime = (now.getHours() === 23 && now.getMinutes() >= 58);

        const briefingKey = `telegram_briefing_sent_${todayIso}`;
        const briefingSendingKey = `telegram_briefing_sending_${todayIso}`;

        // Send ONLY when it is exactly 23:59 of that day
        if (
          isBriefingTime &&
          !localStorage.getItem(briefingKey) &&
          settings.telegram?.lastNightlyBriefingDate !== todayIso &&
          !isBriefingSendingRef.current
        ) {
          // Centralized Cloud Lock: Always check Supabase settings table before dispatching!
          if (supabase) {
            try {
              const { data: cloudRow, error: cloudErr } = await supabase
                .from('settings')
                .select('id, settings')
                .eq('category', 'telegram')
                .maybeSingle();

              if (!cloudErr) {
                const cloudTelegram = cloudRow?.settings || {};

                // A. Check if ANY device already completed today's briefing in the cloud
                if (cloudTelegram.lastNightlyBriefingDate === todayIso) {
                  localStorage.setItem(briefingKey, Date.now().toString());
                  setSettings(prev => ({
                    ...prev,
                    telegram: { ...prev.telegram, lastNightlyBriefingDate: todayIso },
                  }));
                  return;
                }

                // B. Distributed Lock: Check if another device is currently sending (90s window)
                const claimTime = Number(cloudTelegram.briefingClaimTime || 0);
                if (cloudTelegram.briefingClaimDate === todayIso && (Date.now() - claimTime) < 90000) {
                  console.log('Another device is currently sending the nightly briefing (cloud lock active).');
                  return;
                }

                // C. Acquire distributed claim lock in Supabase BEFORE contacting Telegram
                isBriefingSendingRef.current = true;
                localStorage.setItem(briefingSendingKey, Date.now().toString());

                const claimPayload = {
                  category: 'telegram',
                  settings: {
                    ...cloudTelegram,
                    briefingClaimDate: todayIso,
                    briefingClaimTime: Date.now()
                  },
                  updated_at: new Date().toISOString()
                };

                if (cloudRow?.id) {
                  await supabase.from('settings').update(claimPayload).eq('id', cloudRow.id);
                } else {
                  await supabase.from('settings').insert({
                    ...claimPayload,
                    id: crypto.randomUUID(),
                    user_id: DEFAULT_SETTINGS_USER_ID
                  });
                }

                // D. Zero-Sales Guard: Ensure we have accurate sales data
                let activeSales = sales;
                const hasTodaySalesLocally = (activeSales || []).some(s => extractDateOnly(s.date) === todayIso);

                if (!hasTodaySalesLocally) {
                  // Double check with Supabase sales table to avoid sending empty 0-sales briefing
                  const { data: freshSales } = await supabase
                    .from('sales')
                    .select('*')
                    .order('date', { ascending: false })
                    .limit(1000);

                  if (freshSales && freshSales.length > 0) {
                    const linkedFresh = freshSales.map(s => {
                      let items = s.items;
                      if (typeof items === 'string') {
                        try { items = JSON.parse(items); } catch (e) { items = []; }
                      }
                      let splitDetails = s.split_details;
                      if (typeof splitDetails === 'string') {
                        try { splitDetails = JSON.parse(splitDetails); } catch (e) { splitDetails = null; }
                      }
                      return {
                        id: s.id,
                        date: s.date,
                        customer_id: s.customer_id,
                        items: Array.isArray(items) ? items : [],
                        grandTotal: Number(s.grand_total || 0),
                        paymentMethod: s.payment_method || 'cash',
                        paidAmount: s.paid_amount !== undefined ? Number(s.paid_amount) : null,
                        balance: s.balance !== undefined ? Number(s.balance) : null,
                        invoiceNumber: s.invoice_number,
                        splitDetails: splitDetails
                      };
                    });

                    const todayMatches = linkedFresh.filter(s => extractDateOnly(s.date) === todayIso);
                    if (todayMatches.length > 0) {
                      activeSales = linkedFresh;
                      setSales(linkedFresh);
                    }
                  }
                }

                // E. Send Briefing via Telegram
                const allSettlements = customers.flatMap(c => c.settlement_history || []);
                const res = await sendNightlyExecutiveBriefing({
                  chatId: groupChat,
                  sales: activeSales,
                  settlements: allSettlements,
                  shopSettings: settings.shop,
                  token: settings.telegram?.botToken,
                });

                if (res?.ok) {
                  localStorage.setItem(briefingKey, Date.now().toString());
                  setSettings(prev => ({
                    ...prev,
                    telegram: { ...prev.telegram, lastNightlyBriefingDate: todayIso },
                  }));
                  await updateSettings('telegram', {
                    lastNightlyBriefingDate: todayIso,
                    briefingSentAt: new Date().toISOString()
                  });
                  console.log('Nightly Store Close Briefing automatically sent to Telegram group at 23:59!');
                } else {
                  localStorage.removeItem(briefingSendingKey);
                }
              }
            } catch (e) {
              localStorage.removeItem(briefingSendingKey);
              console.warn('Auto briefing error:', e);
            } finally {
              isBriefingSendingRef.current = false;
            }
          }
        }
      }

      // 2. 1st of Every Month Automated Tab Overdue Reminders
      if (
        settings.telegram?.autoMonthlyCreditReminder !== false &&
        now.getDate() === 1 &&
        settings.telegram?.lastMonthlyReminderSentMonth !== currentMonth
      ) {
        const linkedDueCustomers = customers.filter(
          c => c.telegram_chat_id && Number(c.outstanding_balance || 0) > 0
        );

        if (linkedDueCustomers.length > 0) {
          console.log(`Sending 1st of month automated tab reminders to ${linkedDueCustomers.length} customers...`);
          for (const c of linkedDueCustomers) {
            try {
              await sendAutomatedCreditReminder({
                chatId: c.telegram_chat_id!,
                customer: c,
                shopSettings: settings.shop,
                balance: c.outstanding_balance,
                token: settings.telegram?.botToken,
              });
            } catch (err) {
              console.warn(`Error sending monthly reminder to ${c.name_en}:`, err);
            }
          }
          setSettings(prev => ({
            ...prev,
            telegram: { ...prev.telegram, lastMonthlyReminderSentMonth: currentMonth },
          }));
          await updateSettings('telegram', { lastMonthlyReminderSentMonth: currentMonth });
          showSuccess(`Monthly credit tab reminders sent to ${linkedDueCustomers.length} connected customers! 📅`);
        }
      }
    };

    const initialT = setTimeout(runScheduledAutomations, 5000);
    // Poll every 30 seconds so the 23:58-23:59 briefing window is reliably hit every night
    const intervalT = setInterval(runScheduledAutomations, 30 * 1000);

    return () => {
      clearTimeout(initialT);
      clearInterval(intervalT);
    };
  }, [isInitialDataLoaded, sales, customers, settings.telegram, settings.shop]);

  const addPendingTransfer = (transfer: any) => {
    const newTransfer = {
      ...transfer,
      id: transfer.id || `transfer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    };
    setPendingTransfers(prev => {
      const next = [...prev, newTransfer];
      syncPendingTransfersToCloud(next);
      broadcastLiveSync('pending_transfers_sync', { pendingTransfers: next });
      return next;
    });
  };

  const resolvePendingTransfer = async (
    id: string, 
    action: 'cash' | 'credit', 
    silent: boolean = false,
    isAutoResolved: boolean = false
  ) => {
    const transfer = pendingTransfers.find(t => t.id === id);
    if (!transfer) return;

    const saleDate = transfer.date
      ? (transfer.date.includes(' ') || transfer.date.includes('T') ? transfer.date : `${transfer.date}T23:59:59+05:00`)
      : toISODatetime();

    if (action === 'cash') {
      await addSale({
        ...transfer,
        id: crypto.randomUUID(),
        date: saleDate,
        paymentMethod: 'cash',
        paidAmount: transfer.grandTotal,
        balance: 0
      });

      if (transfer.customer && (settings.general.enableLoyaltyProgram ?? true)) {
        const loyaltyAmountPerPoint = settings.general.loyaltyAmountPerPoint || 20;
        const pointsEarned = Math.floor(transfer.grandTotal / loyaltyAmountPerPoint);
        if (pointsEarned > 0) {
          await awardLoyaltyPoints(transfer.customer.id, pointsEarned);
        }
      }
    } else {
      let customerToUse = transfer.customer;
      if (!customerToUse && transfer.tempCustomerName) {
        customerToUse = customers.find(c =>
          c.name_en?.toLowerCase() === transfer.tempCustomerName.trim().toLowerCase() ||
          c.name_dv === transfer.tempCustomerName.trim() ||
          c.phone === transfer.tempCustomerName.trim()
        );
      }
      if (!customerToUse) {
        customerToUse = customers.find(c => c.code === 'CUST-TRANSFER-GUEST' || c.code === 'CUST-GUEST');
      }
      if (!customerToUse) {
        customerToUse = customers.find(c =>
          c.name_en?.toLowerCase().includes('guest') ||
          c.name_en?.toLowerCase().includes('walk-in') ||
          c.name_dv?.includes('މެހުމާނު')
        );
      }
      if (!customerToUse) {
        try {
          const newGuest = await addCustomer({
            id: crypto.randomUUID(),
            code: 'CUST-TRANSFER-GUEST',
            name_en: transfer.tempCustomerName || 'Walk-in Transfer',
            name_dv: transfer.tempCustomerName || 'ޓްރާންސްފަރ މެހުމާނު',
            phone: '',
            email: '',
            credit_limit: 999999,
            loyalty_points: 0,
            outstanding_balance: 0,
            settlement_history: []
          });
          if (newGuest) customerToUse = newGuest;
        } catch (e) {
          console.error('Error creating fallback guest customer for transfer:', e);
        }
      }

      await addSale({
        ...transfer,
        id: crypto.randomUUID(),
        date: saleDate,
        customer: customerToUse || null,
        paymentMethod: 'credit',
        balance: transfer.grandTotal,
        paidAmount: 0
      });

      if (customerToUse) {
        await updateCustomerBalance(customerToUse.id, transfer.grandTotal);

        // If automatically converted by the system at the end of the day and customer is connected to Telegram, send update
        if (isAutoResolved && customerToUse.telegram_chat_id) {
          try {
            const currentBal = Number(customerToUse.outstanding_balance || 0);
            const newBal = currentBal + Number(transfer.grandTotal || 0);
            await sendAutoTransferToCreditNotification({
              chatId: customerToUse.telegram_chat_id,
              customer: customerToUse,
              amount: transfer.grandTotal,
              newBalance: newBal,
              shopSettings: settings.shop,
              token: settings.telegram?.botToken,
            });
            console.log(`Telegram notification sent to ${customerToUse.name_en || customerToUse.name_dv} for auto-converted awaiting transfer.`);
          } catch (tgErr) {
            console.warn('Failed to send auto-transfer credit notification to Telegram:', tgErr);
          }
        }
      }
    }

    setPendingTransfers(prev => {
      const next = prev.filter(t => t.id !== id);
      syncPendingTransfersToCloud(next);
      broadcastLiveSync('pending_transfers_sync', { pendingTransfers: next });
      return next;
    });
    if (!silent) {
      showSuccess(`Transfer resolved as ${action} sale`);
    }
  };

  const autoResolveExpiredPendingTransfers = async () => {
    if (isAutoResolvingRef.current) return;
    isAutoResolvingRef.current = true;

    try {
      let currentPending = pendingTransfers;
      try {
        const stored = localStorage.getItem('pending_transfers');
        if (stored) {
          currentPending = JSON.parse(stored);
        }
      } catch (e) {
        console.error('Error reading pending_transfers from storage:', e);
      }

      if (!currentPending || currentPending.length === 0) return;

      const today = toISODate();
      const expired = currentPending.filter((t: any) => {
        const transferDate = extractDateOnly(t.date);
        return transferDate && transferDate < today;
      });

      if (expired.length === 0) return;

      console.log(`Auto-resolving ${expired.length} expired pending transfer(s) to credit...`);
      let resolvedCount = 0;
      const resolvedIds = new Set<string>();

      for (const transfer of expired) {
        try {
          await resolvePendingTransfer(transfer.id, 'credit', true, true);
          resolvedIds.add(transfer.id);
          resolvedCount++;
        } catch (err) {
          console.error(`Failed to auto-resolve transfer ${transfer.id}:`, err);
        }
      }

      if (resolvedCount > 0) {
        setPendingTransfers(prev => {
          const next = prev.filter(t => !resolvedIds.has(t.id));
          syncPendingTransfersToCloud(next);
          broadcastLiveSync('pending_transfers_sync', { pendingTransfers: next });
          return next;
        });
        showSuccess(`${resolvedCount} unconfirmed awaiting transfer(s) from previous day automatically converted to credit`);
      }
    } finally {
      isAutoResolvingRef.current = false;
    }
  };

  const convertAllPendingToCredit = async () => {
    if (!pendingTransfers || pendingTransfers.length === 0) {
      showError('No pending transfers to convert');
      return;
    }

    const resolvedIds = new Set<string>();
    for (const transfer of pendingTransfers) {
      try {
        await resolvePendingTransfer(transfer.id, 'credit', true);
        resolvedIds.add(transfer.id);
      } catch (err) {
        console.error(`Failed to resolve transfer ${transfer.id}:`, err);
      }
    }

    if (resolvedIds.size > 0) {
      setPendingTransfers(prev => {
        const next = prev.filter(t => !resolvedIds.has(t.id));
        syncPendingTransfersToCloud(next);
        broadcastLiveSync('pending_transfers_sync', { pendingTransfers: next });
        return next;
      });
      showSuccess(`Successfully converted ${resolvedIds.size} pending transfer(s) to credit`);
    }
  };

  // Background check for expired pending transfers (end of day)
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      autoResolveExpiredPendingTransfers();
    }, 2500);

    const intervalId = setInterval(() => {
      autoResolveExpiredPendingTransfers();
    }, 60000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        autoResolveExpiredPendingTransfers();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const addSettlement = async (customerId: string, settlement: Settlement) => {
    try {
      const settlementDate = settlement.date || new Date().toISOString();
      const { error: settlementError } = await supabase
        .from('settlements')
        .insert({
          customer_id: customerId,
          amount_paid: settlement.amount_paid,
          date: settlementDate,
          previous_outstanding: settlement.previous_outstanding,
          new_outstanding: settlement.new_outstanding
        });

      if (settlementError) throw settlementError;

      const nowIso = new Date().toISOString();
      const { error: customerError } = await supabase
        .from('customers')
        .update({ outstanding_balance: settlement.new_outstanding, updated_at: nowIso })
        .eq('id', customerId);

      if (customerError) throw customerError;

      broadcastLiveSync('customer_balance_updated', { customerId, newBalance: settlement.new_outstanding, updatedAt: nowIso });

      if (settings.general.enableLoyaltyProgram ?? true) {
        const loyaltyAmountPerPoint = settings.general.loyaltyAmountPerPoint || 20;
        const pointsEarned = Math.floor(settlement.amount_paid / loyaltyAmountPerPoint);
        if (pointsEarned > 0) {
          await awardLoyaltyPoints(customerId, pointsEarned);
        }
      }

      const fullSettlement = { ...settlement, date: settlementDate };
      setCustomers(prev => prev.map(c =>
        c.id === customerId ? {
          ...c,
          outstanding_balance: settlement.new_outstanding,
          settlement_history: [...c.settlement_history, fullSettlement],
          updated_at: nowIso
        } : c
      ));
      broadcastLiveSync('settlement_created', { customerId, settlement: fullSettlement });
    } catch (error) {
      console.error('Error adding settlement:', error);
      showError('Failed to record settlement');
    }
  };

  const confirmTransferSlip = async (slipId: string, amountPaid: number): Promise<boolean> => {
    try {
      const slip = transferSlips.find(s => s.id === slipId);
      if (!slip) throw new Error('Slip not found');

      const customer = customers.find(c => 
        (slip.customer_id && c.id === slip.customer_id) || 
        (c.telegram_chat_id && String(c.telegram_chat_id) === String(slip.telegram_chat_id))
      );
      if (!customer) throw new Error('Customer account not found for this slip');

      const previousOutstanding = customer.outstanding_balance || 0;
      const newOutstanding = Math.max(0, previousOutstanding - amountPaid);
      const settlementId = `set-${Date.now()}`;
      const nowIso = new Date().toISOString();

      const settlement: Settlement = {
        id: settlementId,
        amount_paid: amountPaid,
        date: nowIso,
        previous_outstanding: previousOutstanding,
        new_outstanding: newOutstanding,
      };

      // 1. Record debt settlement
      await addSettlement(customer.id, settlement);

      // 2. Update transfer_slips record in Supabase
      if (supabase) {
        try {
          await supabase
            .from('transfer_slips')
            .update({
              status: 'confirmed',
              settled_amount: amountPaid,
              settlement_id: settlementId,
              updated_at: nowIso,
            })
            .eq('id', slipId);
        } catch (dbErr) {
          console.warn('Supabase update slip error:', dbErr);
        }
      }

      // 3. Update local state
      setTransferSlips(prev => {
        const next = prev.map(s => s.id === slipId ? {
          ...s,
          status: 'confirmed' as const,
          settled_amount: amountPaid,
          settlement_id: settlementId,
          updated_at: nowIso,
        } : s);
        try { localStorage.setItem('pos_transfer_slips', JSON.stringify(next)); } catch {}
        return next;
      });
      broadcastLiveSync('transfer_slip_changed', { slipId, status: 'confirmed' });

      // 4. Send Telegram confirmation receipt to customer
      if (slip.telegram_chat_id) {
        sendTelegramSlipApprovedMessage({
          chatId: slip.telegram_chat_id,
          customerName: customer.name_en || customer.name_dv || slip.customer_name,
          amountPaid,
          remainingBalance: newOutstanding,
          receiptNo: settlementId,
          shopSettings: settings.shop,
          token: settings.telegram?.botToken,
        }).catch(err => console.warn('Failed to send Telegram approved message:', err));
      }

      showSuccess(`Settlement of ${settings.shop.currency} ${amountPaid.toFixed(2)} recorded and receipt sent to customer!`);
      return true;
    } catch (err: any) {
      console.error('confirmTransferSlip error:', err);
      showError(err.message || 'Failed to confirm slip settlement');
      return false;
    }
  };

  const rejectTransferSlip = async (slipId: string, reason: string): Promise<boolean> => {
    try {
      const slip = transferSlips.find(s => s.id === slipId);
      if (!slip) throw new Error('Slip not found');

      const nowIso = new Date().toISOString();
      if (supabase) {
        try {
          await supabase
            .from('transfer_slips')
            .update({
              status: 'rejected',
              rejection_reason: reason,
              updated_at: nowIso,
            })
            .eq('id', slipId);
        } catch (dbErr) {
          console.warn('Supabase reject slip error:', dbErr);
        }
      }

      setTransferSlips(prev => {
        const next = prev.map(s => s.id === slipId ? {
          ...s,
          status: 'rejected' as const,
          rejection_reason: reason,
          updated_at: nowIso,
        } : s);
        try { localStorage.setItem('pos_transfer_slips', JSON.stringify(next)); } catch {}
        return next;
      });
      broadcastLiveSync('transfer_slip_changed', { slipId, status: 'rejected' });

      if (slip.telegram_chat_id) {
        sendTelegramSlipDeclinedMessage({
          chatId: slip.telegram_chat_id,
          customerName: slip.customer_name,
          reason,
          shopSettings: settings.shop,
          token: settings.telegram?.botToken,
        }).catch(err => console.warn('Failed to send Telegram declined message:', err));
      }

      showSuccess('Transfer slip declined and customer notified.');
      return true;
    } catch (err: any) {
      console.error('rejectTransferSlip error:', err);
      showError(err.message || 'Failed to reject slip');
      return false;
    }
  };

  const addTransferSlip = async (slip: Partial<TransferSlip>): Promise<TransferSlip | null> => {
    const newSlip: TransferSlip = {
      id: slip.id || `slip-${Date.now()}`,
      telegram_chat_id: slip.telegram_chat_id || 0,
      customer_name: slip.customer_name || 'Customer',
      file_id: slip.file_id || '',
      file_url: slip.file_url,
      caption: slip.caption,
      suggested_amount: slip.suggested_amount,
      status: 'pending',
      created_at: new Date().toISOString(),
      ...slip,
    };

    if (supabase) {
      try {
        const { data, error } = await supabase.from('transfer_slips').insert(newSlip).select().maybeSingle();
        if (!error && data) {
          setTransferSlips(prev => [data as TransferSlip, ...prev]);
          return data as TransferSlip;
        }
      } catch {}
    }

    setTransferSlips(prev => [newSlip, ...prev]);
    broadcastLiveSync('transfer_slip_changed', { slipId: newSlip.id, status: 'pending' });
    return newSlip;
  };

  useEffect(() => {
    if (settings?.software?.theme) {
      setTheme(settings.software.theme as any);
    }
  }, [settings?.software?.theme, setTheme]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__STORAGE_CDN_URL__ = settings?.software?.storageCdnUrl || '';
    }
  }, [settings?.software?.storageCdnUrl]);

  const updateSettings = async (category: keyof AppSettings, newSettings: any) => {
    setSettings(prev => ({
      ...prev,
      [category]: { ...prev[category], ...newSettings }
    }));
    try {
      const { data: existing } = await supabase.from('settings').select('id, settings').eq('category', category).maybeSingle();
      
      const existingDbSettings = (existing?.settings && typeof existing.settings === 'object') ? existing.settings : {};
      const payload = {
        category,
        settings: { ...existingDbSettings, ...settings[category], ...newSettings },
        updated_at: new Date().toISOString()
      };
      
      if (existing?.id) {
        await supabase.from('settings').update(payload).eq('id', existing.id);
      } else {
        await supabase.from('settings').insert({
          ...payload,
          id: crypto.randomUUID(),
          user_id: DEFAULT_SETTINGS_USER_ID
        });
      }
    } catch (error) {
      console.error('Error saving settings to cloud:', error);
    }
  };

  const getNextCustomerCode = () => {
    let lastNum = 0;
    customers.forEach(c => {
      const match = c.code.match(/\d+/);
      if (match) {
        const num = parseInt(match[0], 10);
        if (num > lastNum) lastNum = num;
      }
    });
    
    let nextNum = lastNum + 1;
    let nextCode = `CUST${String(nextNum).padStart(3, '0')}`;
    
    // Safety check against local state
    while (customers.some(c => c.code === nextCode)) {
      nextNum++;
      nextCode = `CUST${String(nextNum).padStart(3, '0')}`;
    }
    
    return nextCode;
  };

  const getNextProductCode = useCallback(() => {
    const MIN_CODE = 3206; // Start from 03206 (stored as number, displayed with leading zero)
    const lastItemCode = products.reduce((maxCode, product) => {
      // Extract digits only from code
      const rawCode = (product.item_code || '').trim();
      const digits = rawCode.replace(/\D/g, '');
      if (!digits || digits.length > 6) return maxCode;
      const codeNum = parseInt(digits, 10);
      return isNaN(codeNum) || codeNum > 99999 ? maxCode : Math.max(maxCode, codeNum);
    }, MIN_CODE - 1);
    const nextNum = Math.max(lastItemCode + 1, MIN_CODE);
    // Always pad to 5 digits to preserve leading zero (e.g. 03206)
    return String(nextNum).padStart(5, '0');
  }, [products]);

  // Helper function to get top N products by sales count
  const getTopProducts = (limit: number): Product[] => {
    // Calculate sales count for each product
    const productSalesCount = new Map<string, number>();

    sales.forEach(sale => {
      sale.items.forEach(item => {
        const currentCount = productSalesCount.get(item.id) || 0;
        productSalesCount.set(item.id, currentCount + item.qty);
      });
    });

    // Sort products by sales count (descending) and limit to top N
    const sortedProducts = [...products].sort((a, b) => {
      const aCount = productSalesCount.get(a.id) || 0;
      const bCount = productSalesCount.get(b.id) || 0;
      return bCount - aCount; // Descending order
    });

    return sortedProducts.slice(0, limit);
  };

  const updateProduct = async (updatedProduct: Product) => {
    try {
      console.log('Updating product in Supabase:', updatedProduct.id);
      
      const itemCode = updatedProduct.item_code !== undefined && updatedProduct.item_code !== null
        ? String(updatedProduct.item_code).trim()
        : '';
      const barcode = updatedProduct.barcode !== undefined && updatedProduct.barcode !== null
        ? String(updatedProduct.barcode).trim()
        : '';
      
      const cleanExtraBarcodes = Array.from(
        new Set(
          (updatedProduct.extra_barcodes || [])
            .map((b: string) => String(b).trim())
            .filter((b: string) => Boolean(b) && b !== barcode)
        )
      );

      const combinedUnits = [
        ...(updatedProduct.units || []).filter((u: any) => !u.is_flavour && !u.is_extra_barcode),
        ...(updatedProduct.flavours || []).map((f: any) => ({
          name: f.name,
          barcode: f.barcode || '',
          price: f.price !== undefined && f.price !== null && !isNaN(Number(f.price)) ? Number(f.price) : Number(updatedProduct.price || 0),
          conversion_factor: 1,
          is_flavour: true
        })),
        ...cleanExtraBarcodes.map((code: string) => ({
          name: '__extra_barcode__',
          barcode: code,
          price: Number(updatedProduct.price || 0),
          conversion_factor: 1,
          is_extra_barcode: true
        }))
      ];

      // Clean data for Supabase update - convert undefined to null and ensure numbers
      const cleanData: any = {
        name_dv: updatedProduct.name_dv,
        name_en: updatedProduct.name_en,
        price: Number(updatedProduct.price) || 0,
        stock_shop: Math.round(Number(updatedProduct.stock_shop)) || 0,
        stock_godown: Math.round(Number(updatedProduct.stock_godown)) || 0,
        barcode: barcode,
        item_code: itemCode,
        category: updatedProduct.category,
        is_zero_tax: !!updatedProduct.is_zero_tax,
        expiry_date: updatedProduct.expiry_date || null,
        image: updatedProduct.image || '',
        cost_price: updatedProduct.cost_price ? Number(updatedProduct.cost_price) : null,
        last_purchase_date: updatedProduct.last_purchase_date || null,
        units: combinedUnits.length > 0 ? combinedUnits : null,
        updated_at: new Date().toISOString()
      };

      if (!supabase) {
        showError('Supabase is not initialized');
        return;
      }

      let { data, error, count } = await supabase
        .from('products')
        .update(cleanData)
        .eq('id', updatedProduct.id)
        .select('id');

      // Gracefully handle if units column does not exist in Supabase schema
      if (error && (error.message?.includes('units') || error.message?.includes('column "units" does not exist'))) {
        console.warn('Supabase products table does not have units column, retrying update without units column:', error.message);
        const { units: _, ...dataWithoutUnits } = cleanData;
        const retryResult = await supabase
          .from('products')
          .update(dataWithoutUnits)
          .eq('id', updatedProduct.id)
          .select('id');
        data = retryResult.data;
        error = retryResult.error;
      }

      console.log('Update result:', { error, count, data });

      if (error) {
        console.error('Supabase product update error details:', error);
        showError(`DB Error: ${error.message}`);
        throw error;
      }

      if (!data || data.length === 0) {
        console.warn('No rows updated. Product ID might not exist in DB.');
        showError('Product not found in database');
      }

      const productToStore: Product = {
        ...updatedProduct,
        item_code: itemCode,
        barcode: barcode,
        extra_barcodes: cleanExtraBarcodes
      };

      setProducts(prev => prev.map(p =>
        p.id === updatedProduct.id ? productToStore : p
      ));
    } catch (error) {
      console.error('Error updating product:', error);
      throw error;
    }
  };

  const addProduct = async (product: Product) => {
    try {
      const isUuid = (val?: string) => Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
      const finalId = isUuid(product.id) ? product.id : (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : '00000000-0000-4000-8000-' + Date.now().toString(16).padStart(12, '0'));

      const itemCode = product.item_code !== undefined && product.item_code !== null && String(product.item_code).trim() !== ''
        ? String(product.item_code).trim()
        : getNextProductCode();
      const barcode = product.barcode !== undefined && product.barcode !== null
        ? String(product.barcode).trim()
        : itemCode;

      const cleanExtraBarcodes = Array.from(
        new Set(
          (product.extra_barcodes || [])
            .map((b: string) => String(b).trim())
            .filter((b: string) => Boolean(b) && b !== barcode)
        )
      );

      const productToStore: Product = {
        ...product,
        id: finalId,
        item_code: itemCode,
        barcode: barcode,
        extra_barcodes: cleanExtraBarcodes
      };

      const combinedUnits = [
        ...(productToStore.units || []).filter((u: any) => !u.is_flavour && !u.is_extra_barcode),
        ...(productToStore.flavours || []).map((f: any) => ({
          name: f.name,
          barcode: f.barcode || '',
          price: f.price !== undefined && f.price !== null && !isNaN(Number(f.price)) ? Number(f.price) : Number(productToStore.price || 0),
          conversion_factor: 1,
          is_flavour: true
        })),
        ...cleanExtraBarcodes.map((code: string) => ({
          name: '__extra_barcode__',
          barcode: code,
          price: Number(productToStore.price || 0),
          conversion_factor: 1,
          is_extra_barcode: true
        }))
      ];

      const cleanData: any = {
        id: finalId,
        name_dv: productToStore.name_dv,
        name_en: productToStore.name_en,
        price: Number(productToStore.price) || 0,
        stock_shop: Math.round(Number(productToStore.stock_shop)) || 0,
        stock_godown: Math.round(Number(productToStore.stock_godown)) || 0,
        barcode: barcode,
        item_code: itemCode,
        category: productToStore.category,
        is_zero_tax: !!productToStore.is_zero_tax,
        expiry_date: productToStore.expiry_date || null,
        image: productToStore.image || '',
        cost_price: productToStore.cost_price ? Number(productToStore.cost_price) : null,
        last_purchase_date: productToStore.last_purchase_date || null,
        units: combinedUnits.length > 0 ? combinedUnits : null
      };

      let { error } = await supabase
        .from('products')
        .insert(cleanData);

      // Gracefully handle if units column does not exist in Supabase schema
      if (error && (error.message?.includes('units') || error.message?.includes('column "units" does not exist'))) {
        console.warn('Supabase products table does not have units column, retrying insert without units column:', error.message);
        const { units: _, ...dataWithoutUnits } = cleanData;
        const retryResult = await supabase
          .from('products')
          .insert(dataWithoutUnits);
        error = retryResult.error;
      }

      if (error) throw error;

      setProducts(prev => [...prev, productToStore]);
      showSuccess(i18n.t('product_added_successfully', { defaultValue: 'Product added successfully.' }));
    } catch (error) {
      console.error('Error adding product:', error);
      showError('Failed to add product to database');
      throw error;
    }
  };

  const deleteProduct = async (productId: string) => {
    try {
      if (supabase) {
        const { error } = await supabase
          .from('products')
          .delete()
          .eq('id', productId);

        if (error) {
          console.warn('Supabase delete error:', error);
        }
      }

      setProducts(prev => prev.filter(p => p.id !== productId));
      showSuccess('Product deleted successfully');
    } catch (error) {
      console.error('Error deleting product:', error);
      setProducts(prev => prev.filter(p => p.id !== productId));
      showSuccess('Product deleted');
    }
  };

  const bulkUpdateProductNamesDv = async (updates: Array<{ id: string; name_dv: string }>): Promise<number> => {
    if (!updates || updates.length === 0) return 0;

    const updateMap = new Map<string, string>();
    updates.forEach(u => {
      if (u.id && u.name_dv && u.name_dv.trim()) {
        updateMap.set(u.id, u.name_dv.trim());
      }
    });
    if (updateMap.size === 0) return 0;

    // 1. Single local state update for the entire batch
    setProducts(prev => prev.map(p => {
      const nextDv = updateMap.get(p.id);
      return nextDv !== undefined ? { ...p, name_dv: nextDv } : p;
    }));

    // 2. Persist to Supabase in small parallel chunks without toast spam
    const entries = Array.from(updateMap.entries());
    const nowIso = new Date().toISOString();
    const chunkSize = 10;
    for (let i = 0; i < entries.length; i += chunkSize) {
      const chunk = entries.slice(i, i + chunkSize);
      await Promise.all(
        chunk.map(([id, name_dv]) =>
          supabase
            .from('products')
            .update({ name_dv, updated_at: nowIso })
            .eq('id', id)
            .then(({ error }) => {
              if (error) console.warn('Failed updating translated name_dv for', id, error.message);
            })
        )
      );
    }

    return updateMap.size;
  };

  const bulkDeleteProducts = async (productIds: string[]) => {
    try {
      if (!productIds || productIds.length === 0) return;

      if (supabase) {
        // PostgREST safe chunking (batches of 40)
        const chunkSize = 40;
        for (let i = 0; i < productIds.length; i += chunkSize) {
          const chunk = productIds.slice(i, i + chunkSize);
          try {
            const { error } = await supabase
              .from('products')
              .delete()
              .in('id', chunk);

            if (error) {
              console.warn('Batch chunk delete warning, executing individual deletes fallback:', error);
              for (const singleId of chunk) {
                try {
                  await supabase
                    .from('products')
                    .delete()
                    .eq('id', singleId);
                } catch (singleErr) {
                  console.warn(`Error deleting product ${singleId}:`, singleErr);
                }
              }
            }
          } catch (chunkErr) {
            console.warn('Chunk delete error:', chunkErr);
          }
        }
      }

      // Always update local products state
      setProducts(prev => prev.filter(p => !productIds.includes(p.id)));
      showSuccess(`Successfully deleted ${productIds.length} products (ޑިލީޓް ކުރެވިއްޖެ)`);
    } catch (error) {
      console.error('Error bulk deleting products:', error);
      setProducts(prev => prev.filter(p => !productIds.includes(p.id)));
      showSuccess(`Deleted ${productIds.length} products`);
    }
  };

  const bulkImportProducts = async (importedProducts: Product[], onProgress?: (percent: number, count: number) => void) => {
    try {
      if (!importedProducts || importedProducts.length === 0) return;

      const chunkSize = 500;
      const total = importedProducts.length;
      let insertedCount = 0;

      const parseSafeInt = (val: any): number => {
        if (val === null || val === undefined || val === '') return 0;
        const num = Number(val);
        if (isNaN(num)) return 0;
        return Math.round(num);
      };

      const parseSafeFloat = (val: any): number => {
        if (val === null || val === undefined || val === '') return 0;
        const num = Number(val);
        return isNaN(num) ? 0 : num;
      };

      // Clean products to match database schema while preserving EXACT code and barcode as in Excel
      const cleanProducts = importedProducts.map((p, index) => {
        const itemCode = p.item_code !== undefined && p.item_code !== null && String(p.item_code).trim() !== ''
          ? String(p.item_code).trim()
          : String(index + 1);
        const barcode = p.barcode !== undefined && p.barcode !== null && String(p.barcode).trim() !== ''
          ? String(p.barcode).trim()
          : itemCode;

        return {
          id: p.id || crypto.randomUUID(),
          name_dv: p.name_dv || p.name_en || 'Product',
          name_en: p.name_en || p.name_dv || 'Product',
          price: parseSafeFloat(p.price),
          stock_shop: parseSafeInt(p.stock_shop),
          stock_godown: parseSafeInt(p.stock_godown),
          barcode: barcode,
          item_code: itemCode,
          category: p.category || 'OTHER',
          is_zero_tax: !!p.is_zero_tax,
          expiry_date: p.expiry_date || null,
          image: p.image || '',
          cost_price: p.cost_price !== undefined && p.cost_price !== null && (p.cost_price as any) !== '' ? parseSafeFloat(p.cost_price) : null,
          last_purchase_date: p.last_purchase_date || null,
          units: p.units || null
        };
      });

      // Insert in chunks of 500 to support 10,000+ products smoothly
      if (supabase) {
        for (let i = 0; i < cleanProducts.length; i += chunkSize) {
          const chunk = cleanProducts.slice(i, i + chunkSize);
          const { error } = await supabase
            .from('products')
            .upsert(chunk, { onConflict: 'id' });

          if (error) {
            console.warn(`Supabase batch insert error on chunk starting at ${i}, falling back to single items:`, error);
            for (const item of chunk) {
              const { error: singleErr } = await supabase
                .from('products')
                .upsert([item], { onConflict: 'id' });
              if (singleErr) {
                console.error(`Failed to upsert product ${item.item_code} (${item.name_en || item.name_dv}):`, singleErr);
              } else {
                insertedCount++;
              }
            }
          } else {
            insertedCount += chunk.length;
          }

          if (onProgress) {
            const pct = Math.round((insertedCount / total) * 100);
            onProgress(pct, insertedCount);
          }
          // Yield to event loop
          await new Promise(resolve => setTimeout(resolve, 20));
        }
      }

      // Merge into local state
      setProducts(prev => {
        const map = new Map<string, Product>();
        prev.forEach(p => map.set(p.id, p));
        cleanProducts.forEach(p => map.set(p.id, p as Product));
        return Array.from(map.values());
      });

      showSuccess(`Successfully imported ${insertedCount.toLocaleString()} products into database! 🚀`);
    } catch (error: any) {
      console.error('Error in bulkImportProducts:', error);
      showError(error.message || 'Failed to import products to database');
      throw error;
    }
  };

  const addPurchase = async (purchase: Purchase, updateStock: boolean = true) => {
    try {
      // 1. Sanitize IDs (Postgres UUID validation) & Resolve Vendor Name
      const isUuid = (val?: string) => Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
      const validPurchaseId = isUuid(purchase.id) ? purchase.id : crypto.randomUUID();
      const matchedVendor = vendors.find(v => v.id === purchase.vendorId || (v.name_en && purchase.vendor && v.name_en.toLowerCase() === purchase.vendor.toLowerCase()) || (v.name_dv && purchase.vendor && v.name_dv === purchase.vendor));
      const vendorId = matchedVendor?.id || purchase.vendorId;
      const validVendorId = isUuid(vendorId) ? vendorId : null;
      const resolvedVendorName = purchase.vendor || matchedVendor?.name_en || matchedVendor?.name_dv || '';

      const fullPurchase: Purchase = {
        ...purchase,
        id: validPurchaseId,
        vendor: resolvedVendorName,
        vendorId: validVendorId || vendorId || undefined
      };

      // 2. Immediately persist to local state & storage (optimistic offline-resilient UI)
      setPurchases(prev => [fullPurchase, ...prev]);

      // 3. Update cost prices and stock quantities locally
      if (fullPurchase.items && fullPurchase.items.length > 0) {
        const productUpdates = new Map<string, { newStock: number | null; newCostPrice: number | null }>();
        fullPurchase.items.forEach((item) => {
          const product = products.find(p => p.id === item.product_id);
          const currentShopStock = product ? (Number(product.stock_shop) || 0) : 0;
          const addedQty = Number(item.quantity) || 0;
          const newShopStock = updateStock ? Math.round(currentShopStock + addedQty) : null;
          const newCostPrice = Number(item.unit_price) > 0 ? Number(item.unit_price) : (product?.cost_price || null);
          productUpdates.set(item.product_id, { newStock: newShopStock, newCostPrice });
        });

        setProducts(prev => prev.map(p => {
          const update = productUpdates.get(p.id);
          if (!update) return p;
          return {
            ...p,
            ...(update.newStock !== null ? { stock_shop: update.newStock } : {}),
            cost_price: update.newCostPrice || p.cost_price,
            last_purchase_date: fullPurchase.date
          };
        }));

        // Asynchronously update cloud database in background
        Promise.all(Array.from(productUpdates.entries()).map(async ([productId, data]) => {
          try {
            const updatePayload: any = {
              cost_price: data.newCostPrice,
              last_purchase_date: fullPurchase.date,
              updated_at: new Date().toISOString()
            };
            if (data.newStock !== null) {
              updatePayload.stock_shop = data.newStock;
            }
            await supabase
              .from('products')
              .update(updatePayload)
              .eq('id', productId);
          } catch (dbErr) {
            console.warn('Supabase product update note during purchase:', dbErr);
          }
        })).catch(() => {});
      }

      const purchasePayload = {
        id: fullPurchase.id,
        date: fullPurchase.date,
        vendor_id: validVendorId,
        bill_number: fullPurchase.billNumber,
        description: fullPurchase.description,
        amount: fullPurchase.amount,
        gst_amount: fullPurchase.gstAmount,
        items: fullPurchase.items
      };

      // 4. Persist to DB if online, else queue (handles 401/RLS gracefully)
      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          queueOfflineAction('insert_purchase', purchasePayload);
        } else {
          const { error } = await supabase
            .from('purchases')
            .insert([purchasePayload]);

          if (error) {
            console.warn('Cloud purchase insert note (stored locally & queued for sync):', error);
            queueOfflineAction('insert_purchase', purchasePayload);
          }
        }
      } catch (err) {
        console.warn('Network exception adding purchase, queuing for offline sync:', err);
        queueOfflineAction('insert_purchase', purchasePayload);
      }

      showSuccess(updateStock 
        ? 'Purchase bill saved & product inventory stock updated! 📦' 
        : 'Purchase bill saved & product cost prices updated (Stock unchanged)! 📦');
      broadcastLiveSync('purchase_created', { purchase: fullPurchase });
    } catch (error) {
      console.error('Error adding purchase:', error);
      showError('Failed to save purchase');
    }
  };

  const updatePurchase = async (purchase: Purchase, updateStock: boolean = true) => {
    try {
      const isUuid = (val?: string) => Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
      const validPurchaseId = purchase.id;
      const matchedVendor = vendors.find(v => v.id === purchase.vendorId || (v.name_en && purchase.vendor && v.name_en.toLowerCase() === purchase.vendor.toLowerCase()) || (v.name_dv && purchase.vendor && v.name_dv === purchase.vendor));
      const vendorId = matchedVendor?.id || purchase.vendorId;
      const validVendorId = isUuid(vendorId) ? vendorId : null;
      const resolvedVendorName = purchase.vendor || matchedVendor?.name_en || matchedVendor?.name_dv || '';

      const oldPurchase = purchases.find(p => p.id === purchase.id);

      const fullPurchase: Purchase = {
        ...purchase,
        id: validPurchaseId,
        vendor: resolvedVendorName,
        vendorId: validVendorId || vendorId || undefined
      };

      if (updateStock) {
        // 1. Calculate stock adjustments: (newQty - oldQty)
        const stockDiffMap = new Map<string, { deltaStock: number; costPrice: number | null }>();

        if (oldPurchase?.items && oldPurchase.items.length > 0) {
          oldPurchase.items.forEach(item => {
            if (!item.product_id) return;
            const current = stockDiffMap.get(item.product_id) || { deltaStock: 0, costPrice: null };
            stockDiffMap.set(item.product_id, {
              deltaStock: current.deltaStock - (Number(item.quantity) || 0),
              costPrice: current.costPrice
            });
          });
        }

        if (fullPurchase.items && fullPurchase.items.length > 0) {
          fullPurchase.items.forEach(item => {
            if (!item.product_id) return;
            const current = stockDiffMap.get(item.product_id) || { deltaStock: 0, costPrice: null };
            const newCostPrice = Number(item.unit_price) > 0 ? Number(item.unit_price) : current.costPrice;
            stockDiffMap.set(item.product_id, {
              deltaStock: current.deltaStock + (Number(item.quantity) || 0),
              costPrice: newCostPrice
            });
          });
        }

        // Update products state locally
        if (stockDiffMap.size > 0) {
          setProducts(prev => prev.map(p => {
            const diff = stockDiffMap.get(p.id);
            if (!diff) return p;
            const newStock = Math.round((Number(p.stock_shop) || 0) + diff.deltaStock);
            return {
              ...p,
              stock_shop: newStock,
              cost_price: diff.costPrice || p.cost_price,
              last_purchase_date: fullPurchase.date
            };
          }));

          // Async update cloud product stock
          Promise.all(Array.from(stockDiffMap.entries()).map(async ([productId, diff]) => {
            try {
              const product = products.find(p => p.id === productId);
              const currentStock = product ? (Number(product.stock_shop) || 0) : 0;
              const updatedStock = Math.round(currentStock + diff.deltaStock);
              await supabase
                .from('products')
                .update({
                  stock_shop: updatedStock,
                  cost_price: diff.costPrice || product?.cost_price,
                  last_purchase_date: fullPurchase.date,
                  updated_at: new Date().toISOString()
                })
                .eq('id', productId);
            } catch (dbErr) {
              console.warn('Supabase product stock update note during purchase update:', dbErr);
            }
          })).catch(() => {});
        }
      } else {
        // Stock untouched, only update cost prices and purchase date
        if (fullPurchase.items && fullPurchase.items.length > 0) {
          const costUpdates = new Map<string, number>();
          fullPurchase.items.forEach(item => {
            if (item.product_id && Number(item.unit_price) > 0) {
              costUpdates.set(item.product_id, Number(item.unit_price));
            }
          });
          if (costUpdates.size > 0) {
            setProducts(prev => prev.map(p => {
              const newCost = costUpdates.get(p.id);
              if (newCost === undefined) return p;
              return { ...p, cost_price: newCost, last_purchase_date: fullPurchase.date };
            }));

            Promise.all(Array.from(costUpdates.entries()).map(async ([productId, newCost]) => {
              try {
                await supabase
                  .from('products')
                  .update({
                    cost_price: newCost,
                    last_purchase_date: fullPurchase.date,
                    updated_at: new Date().toISOString()
                  })
                  .eq('id', productId);
              } catch (dbErr) {
                console.warn('Supabase cost update note during purchase update:', dbErr);
              }
            })).catch(() => {});
          }
        }
      }

      // 2. Update purchase in local state
      setPurchases(prev => prev.map(p => p.id === validPurchaseId ? fullPurchase : p));

      // 3. Persist to DB
      const purchasePayload = {
        id: validPurchaseId,
        date: fullPurchase.date,
        vendor_id: validVendorId,
        bill_number: fullPurchase.billNumber,
        description: fullPurchase.description,
        amount: fullPurchase.amount,
        gst_amount: fullPurchase.gstAmount,
        items: fullPurchase.items,
        subtotal: fullPurchase.subtotal || fullPurchase.amount
      };

      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          queueOfflineAction('update_purchase', purchasePayload);
        } else {
          const { error } = await supabase
            .from('purchases')
            .update(purchasePayload)
            .eq('id', validPurchaseId);

          if (error) {
            console.warn('Cloud purchase update note, queuing:', error);
            queueOfflineAction('update_purchase', purchasePayload);
          }
        }
      } catch (err) {
        console.warn('Network exception updating purchase, queuing for offline sync:', err);
        queueOfflineAction('update_purchase', purchasePayload);
      }

      showSuccess(updateStock 
        ? 'Purchase bill updated & inventory adjusted! 📦' 
        : 'Purchase bill updated & cost prices adjusted (Stock unchanged)! 📦');
      broadcastLiveSync('purchase_updated', { purchase: fullPurchase });
    } catch (error) {
      console.error('Error updating purchase:', error);
      showError('Failed to update purchase bill');
      throw error;
    }
  };

  const deletePurchase = async (purchaseId: string) => {
    try {
      const { error } = await supabase
        .from('purchases')
        .delete()
        .eq('id', purchaseId);

      if (error) throw error;

      setPurchases(prev => prev.filter(p => p.id !== purchaseId));
      broadcastLiveSync('purchase_deleted', { purchaseId });
      showSuccess('Purchase deleted successfully');
    } catch (error) {
      console.error('Error deleting purchase:', error);
      showError('Failed to delete purchase');
    }
  };

  const addVendor = async (vendor: Vendor) => {
    try {
      const { id, ...vendorData } = vendor as any;
      const isUuid = id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      const validId = isUuid ? id : crypto.randomUUID();

      const payload: any = {
        id: validId,
        code: vendorData.code,
        name_dv: vendorData.name_dv || '',
        name_en: vendorData.name_en || '',
        contact_person: vendorData.contact_person || '',
        phone: vendorData.phone || '',
        email: vendorData.email || '',
        tin_number: vendorData.tin_number || '',
        address: vendorData.address || '',
        notes: vendorData.notes || ''
      };

      const { data, error } = await supabase
        .from('vendors')
        .insert(payload)
        .select()
        .single();

      if (error) throw error;

      const createdVendor = data || payload;
      setVendors(prev => [...prev, createdVendor]);
      broadcastLiveSync('vendor_created', { vendor: createdVendor });
      return createdVendor;
    } catch (error) {
      console.error('Error adding vendor:', error);
      showError('Failed to add vendor');
      throw error;
    }
  };

  const updateVendor = async (vendor: Vendor) => {
    try {
      // Remove metadata fields that shouldn't be in the update payload
      const { id, created_at, ...updateData } = vendor as any;
      
      const { error } = await supabase
        .from('vendors')
        .update(updateData)
        .eq('id', vendor.id);

      if (error) throw error;

      setVendors(prev => prev.map(v => v.id === vendor.id ? vendor : v));
      broadcastLiveSync('vendor_updated', { vendor });
      console.log('Vendor updated successfully');
    } catch (error) {
      console.error('Error updating vendor:', error);
      showError('Failed to update vendor');
    }
  };

  const deleteVendor = async (vendorId: string) => {
    try {
      const { error } = await supabase
        .from('vendors')
        .delete()
        .eq('id', vendorId);

      if (error) throw error;

      setVendors(prev => prev.filter(v => v.id !== vendorId));
      broadcastLiveSync('vendor_deleted', { vendorId });
    } catch (error) {
      console.error('Error deleting vendor:', error);
      showError('Failed to delete vendor');
    }
  };

  const updateSale = async (updatedSale: Sale) => {
    const oldSale = sales.find(s => s.id === updatedSale.id);

    const method = String(updatedSale.paymentMethod || 'cash').toLowerCase() as any;
    const grandTotal = Number(updatedSale.grandTotal || 0);
    const paidAmount = updatedSale.paidAmount !== undefined ? Number(updatedSale.paidAmount) : 0;
    const splitDetails = updatedSale.splitDetails || (updatedSale as any).split_details || undefined;

    let computedBalance = Number(updatedSale.balance || 0);
    if (method === 'credit') {
      computedBalance = Math.max(0, grandTotal - paidAmount);
    } else if (method === 'split' && Array.isArray(splitDetails) && splitDetails.length > 0) {
      computedBalance = splitDetails
        .filter((e: any) => String(e.method || '').toLowerCase() === 'credit')
        .reduce((sum: number, e: any) => sum + Number(e.amount || 0), 0);
    } else {
      computedBalance = 0;
    }

    const resolvedCustomer = updatedSale.customer || null;
    const resolvedCustId = resolvedCustomer?.id || updatedSale.customerId || updatedSale.customer_id || undefined;

    const finalSale: Sale = {
      ...updatedSale,
      date: updatedSale.date || oldSale?.date || new Date().toISOString(),
      customer: resolvedCustomer,
      customerId: resolvedCustId,
      customer_id: resolvedCustId,
      items: Array.isArray(updatedSale.items) ? updatedSale.items : [],
      grandTotal,
      paymentMethod: method,
      paidAmount,
      balance: computedBalance,
      splitDetails
    };

    // 1. Update local sales state & cache immediately
    setSales(prev => {
      const next = prev.map(s => s.id === finalSale.id ? finalSale : s);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('cached_pos_sales', JSON.stringify(next));
        } catch {}
      }
      putStoreBatch(STORES.SALES, next).catch(() => {});
      return next;
    });

    // 2. Adjust product shop stock based on item quantity differences (oldQty - newQty)
    if (oldSale && String(oldSale.paymentMethod).toLowerCase() !== 'return' && String(finalSale.paymentMethod).toLowerCase() !== 'return') {
      const stockDiffMap = new Map<string, number>();

      (oldSale.items || []).forEach((item: any) => {
        if (!item?.id) return;
        const oldDeducted = Number(item.qty || 0) * Number(item.unit_conversion || 1);
        stockDiffMap.set(item.id, (stockDiffMap.get(item.id) || 0) + oldDeducted);
      });

      (finalSale.items || []).forEach((item: any) => {
        if (!item?.id) return;
        const newDeducted = Number(item.qty || 0) * Number(item.unit_conversion || 1);
        stockDiffMap.set(item.id, (stockDiffMap.get(item.id) || 0) - newDeducted);
      });

      const nonZeroStockDiffs = Array.from(stockDiffMap.entries()).filter(([, delta]) => Math.abs(delta) > 0.0001);
      if (nonZeroStockDiffs.length > 0) {
        setProducts(prev => prev.map(p => {
          const delta = stockDiffMap.get(p.id);
          if (delta !== undefined && Math.abs(delta) > 0.0001) {
            return { ...p, stock_shop: Math.round((p.stock_shop || 0) + delta) };
          }
          return p;
        }));

        Promise.all(nonZeroStockDiffs.map(async ([productId, delta]) => {
          const prod = products.find(p => p.id === productId);
          if (prod && supabase) {
            const intStock = Math.round((prod.stock_shop || 0) + delta);
            const nowIso = new Date().toISOString();
            await supabase.from('products').update({ stock_shop: intStock, updated_at: nowIso }).eq('id', productId).catch(() => {});
          }
        })).catch(() => {});
      }
    }

    // 3. Adjust customer outstanding credit balance based on credit amount differences
    const extractCreditByCustomer = (s?: Sale | null): Map<string, number> => {
      const map = new Map<string, number>();
      if (!s) return map;
      const sSplit = s.splitDetails || (s as any).split_details;
      if (Array.isArray(sSplit) && sSplit.length > 0) {
        sSplit.forEach((entry: any) => {
          if (String(entry.method || '').toLowerCase() === 'credit' && entry.customerId && Number(entry.amount) > 0) {
            map.set(entry.customerId, (map.get(entry.customerId) || 0) + Number(entry.amount));
          }
        });
      } else {
        const sMethod = String(s.paymentMethod || (s as any).payment_method || '').toLowerCase();
        const sCustId = s.customer?.id || s.customerId || s.customer_id;
        if (sCustId) {
          if (sMethod === 'credit') {
            const amt = Math.max(0, Number(s.grandTotal || 0) - Number(s.paidAmount || 0));
            if (amt > 0) map.set(sCustId, amt);
          } else if (Number(s.balance || 0) > 0 && sMethod === 'split') {
            map.set(sCustId, Number(s.balance || 0));
          }
        }
      }
      return map;
    };

    const oldCredits = extractCreditByCustomer(oldSale);
    const newCredits = extractCreditByCustomer(finalSale);
    const allAffectedCustomerIds = new Set<string>([...oldCredits.keys(), ...newCredits.keys()]);

    for (const custId of allAffectedCustomerIds) {
      const oldAmt = oldCredits.get(custId) || 0;
      const newAmt = newCredits.get(custId) || 0;
      const creditDelta = newAmt - oldAmt;
      if (Math.abs(creditDelta) > 0.009) {
        await updateCustomerBalance(custId, creditDelta);
      }
    }

    // 4. Persist updated sale to Supabase cloud (with fallback for schema differences & offline queue)
    const saleUpdatePayload: any = {
      date: finalSale.date,
      customer_id: resolvedCustId || null,
      items: finalSale.items,
      grand_total: Number(finalSale.grandTotal),
      payment_method: String(finalSale.paymentMethod).toLowerCase(),
      paid_amount: finalSale.paidAmount !== undefined ? Number(finalSale.paidAmount) : null,
      balance: finalSale.balance !== undefined ? Number(finalSale.balance) : null,
      invoice_number: finalSale.invoiceNumber,
      split_details: finalSale.splitDetails || null
    };

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        queueOfflineAction('update_sale', { id: finalSale.id, ...saleUpdatePayload });
      } else if (supabase) {
        let { data, error } = await supabase
          .from('sales')
          .update(saleUpdatePayload)
          .eq('id', finalSale.id)
          .select('id');

        if (error && (error.message?.includes('invoice_number') || error.message?.includes('split_details') || error.message?.includes('column'))) {
          const { invoice_number: _inv, split_details: _split, ...corePayload } = saleUpdatePayload;
          const retryRes = await supabase
            .from('sales')
            .update(corePayload)
            .eq('id', finalSale.id)
            .select('id');
          data = retryRes.data;
          error = retryRes.error;
        }

        if (error) {
          console.warn('Error updating sale in cloud, trying upsert fallback:', error);
          const { error: upsertErr } = await supabase
            .from('sales')
            .upsert([{ id: finalSale.id, ...saleUpdatePayload }]);
          if (upsertErr) {
            queueOfflineAction('update_sale', { id: finalSale.id, ...saleUpdatePayload });
          }
        } else if (!data || data.length === 0) {
          // If row was not yet in cloud or RLS blocked update, try upsert
          await supabase
            .from('sales')
            .upsert([{ id: finalSale.id, ...saleUpdatePayload }]);
        }
      }
    } catch (err) {
      console.warn('Error saving updated sale to cloud, queuing offline:', err);
      queueOfflineAction('update_sale', { id: finalSale.id, ...saleUpdatePayload });
    }

    broadcastLiveSync('sale_updated', { sale: finalSale });
    showSuccess('Invoice updated successfully (ބިލް އަދާހަމަކުރެވިއްޖެ)');
  };

  const deleteSale = async (saleId: string) => {
    const targetSale = sales.find(s => s.id === saleId);
    setSales(prev => prev.filter(s => s.id !== saleId));

    // Restore product shop stock if applicable
    if (targetSale && Array.isArray(targetSale.items) && String(targetSale.paymentMethod).toLowerCase() !== 'return' && Number(targetSale.grandTotal) >= 0) {
      const stockRestorations = new Map<string, number>();
      targetSale.items.forEach((item: any) => {
        const qtyToRestore = Number(item.qty || 1) * Number(item.unit_conversion || 1);
        if (item.id && qtyToRestore > 0) {
          stockRestorations.set(item.id, (stockRestorations.get(item.id) || 0) + qtyToRestore);
        }
      });

      if (stockRestorations.size > 0) {
        setProducts(prev => prev.map(p => {
          const restore = stockRestorations.get(p.id);
          if (restore !== undefined) {
            return { ...p, stock_shop: Math.round((p.stock_shop || 0) + restore) };
          }
          return p;
        }));

        Promise.all(Array.from(stockRestorations.entries()).map(async ([productId, restore]) => {
          const prod = products.find(p => p.id === productId);
          if (prod) {
            const intStock = Math.round((prod.stock_shop || 0) + restore);
            const nowIso = new Date().toISOString();
            await supabase.from('products').update({ stock_shop: intStock, updated_at: nowIso }).eq('id', productId).catch(() => {});
          }
        })).catch(() => {});
      }
    }

    // Reverse customer outstanding balance if credit or split-credit sale
    if (targetSale) {
      const splitDetails = targetSale.splitDetails || (targetSale as any).split_details;
      if (Array.isArray(splitDetails) && splitDetails.length > 0) {
        for (const entry of splitDetails) {
          if (String(entry.method || '').toLowerCase() === 'credit' && entry.customerId && Number(entry.amount) > 0) {
            await updateCustomerBalance(entry.customerId, -Math.abs(Number(entry.amount)));
          }
        }
      } else {
        const method = String(targetSale.paymentMethod || (targetSale as any).payment_method || '').toLowerCase();
        const isCredit = method === 'credit' || (method === 'split' && Number(targetSale.balance || 0) > 0);
        const custId = targetSale.customer?.id || (targetSale as any).customer_id || (targetSale as any).customerId;
        if (isCredit && custId) {
          const creditAmount = method === 'credit' ? Number(targetSale.grandTotal || 0) : Number(targetSale.balance || 0);
          if (creditAmount > 0) {
            await updateCustomerBalance(custId, -Math.abs(creditAmount));
          }
        }
      }
    }

    try {
      if (supabase) {
        await supabase.from('sales').delete().eq('id', saleId);
      }
    } catch (err) {
      console.warn('Error deleting sale from cloud:', err);
    }

    broadcastLiveSync('sale_deleted', { saleId });
    showSuccess('Sale deleted successfully (ވިޔަފާރި ފޮހެލެވިއްޖެ)');
  };

  const clearAllData = async () => {
    try {
      // Delete in correct order to respect potential foreign keys
      const tables = ['sales', 'purchases', 'settlements', 'products', 'customers', 'vendors'];

      for (const table of tables) {
        const { error } = await supabase
          .from(table)
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete everything

        if (error) throw error;
      }

      // Reset local state
      setProducts([]);
      setCustomers([]);
      setSales([]);
      setPurchases([]);
      setVendors([]);
      setExpenses([]);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('app_expenses');
      }
      showSuccess('All data cleared successfully');
    } catch (error) {
      console.error('Error clearing data:', error);
      showError('Failed to clear data from database');
      throw error;
    }
  };

  const addExpense = async (expense: Expense) => {
    try {
      setExpenses(prev => [expense, ...prev]);

      // Attempt Supabase insert if table exists
      try {
        if (supabase) {
          await supabase.from('expenses').insert([{
            id: expense.id,
            date: expense.date,
            category: expense.category,
            title: expense.title,
            amount: expense.amount,
            payment_method: expense.paymentMethod,
            reference_number: expense.referenceNumber || null,
            notes: expense.notes || null,
            recorded_by: expense.recordedBy || null
          }]);
        }
      } catch (dbErr) {
        console.log('Expense saved locally (Supabase sync silent):', dbErr);
      }
    } catch (error) {
      console.error('Error adding expense:', error);
      showError('Failed to record expense');
      throw error;
    }
  };

  const updateExpense = async (expense: Expense) => {
    try {
      setExpenses(prev => prev.map(e => e.id === expense.id ? expense : e));

      try {
        if (supabase) {
          await supabase.from('expenses').update({
            date: expense.date,
            category: expense.category,
            title: expense.title,
            amount: expense.amount,
            payment_method: expense.paymentMethod,
            reference_number: expense.referenceNumber || null,
            notes: expense.notes || null,
            recorded_by: expense.recordedBy || null
          }).eq('id', expense.id);
        }
      } catch (dbErr) {
        console.log('Expense updated locally:', dbErr);
      }
    } catch (error) {
      console.error('Error updating expense:', error);
      showError('Failed to update expense');
      throw error;
    }
  };

  const deleteExpense = async (expenseId: string) => {
    try {
      setExpenses(prev => prev.filter(e => e.id !== expenseId));

      try {
        if (supabase) {
          await supabase.from('expenses').delete().eq('id', expenseId);
        }
      } catch (dbErr) {
        console.log('Expense deleted locally:', dbErr);
      }
    } catch (error) {
      console.error('Error deleting expense:', error);
      showError('Failed to delete expense');
      throw error;
    }
  };

  const getNextVendorCode = () => {
    const lastVendorCode = vendors.reduce((maxCode, vendor) => {
      const codeNum = parseInt(vendor.code.replace('VEN', ''), 10);
      return isNaN(codeNum) ? maxCode : Math.max(maxCode, codeNum);
    }, 0);
    return `VEN${String(lastVendorCode + 1).padStart(3, '0')}`;
  };

  const updateProductCostPrice = async (productId: string, newCost: number, purchaseDate: string) => {
    try {
      const product = products.find(p => p.id === productId);
      if (!product) return;

      const shouldUpdate = !product.cost_price || newCost !== product.cost_price;
      if (!shouldUpdate) return;

      const minSellingPrice = newCost * 1.2;

      const { error } = await supabase
        .from('products')
        .update({
          cost_price: newCost,
          last_purchase_date: purchaseDate
        })
        .eq('id', productId);

      if (error) throw error;

      setProducts(prev => prev.map(p => {
        if (p.id !== productId) return p;
        return { ...p, cost_price: newCost, last_purchase_date: purchaseDate };
      }));

      if (product.price < minSellingPrice) {
        setTimeout(() => {
          showError(`${product.name_en}: Selling price (MVR ${product.price.toFixed(2)}) is below minimum recommended price (MVR ${minSellingPrice.toFixed(2)}).`);
        }, 100);
      }
    } catch (error) {
      console.error('Error updating product cost price:', error);
    }
  };

  const calculateProfitMargin = (product: Product): number => {
    if (!product.cost_price || product.cost_price === 0) return 0;
    return ((product.price - product.cost_price) / product.cost_price) * 100;
  };

  return (
    <AppContext.Provider value={{
      products,
      setProducts,
      customers,
      setCustomers,
      sales,
      setSales,
      favoriteProductIds,
      setFavoriteProductIds,
      toggleFavoriteProduct,
      isFavoriteProduct,
      syncFavoritesToCloud,
      getTopProducts,
      settings,
      updateSettings,
      getNextCustomerCode,
      getNextProductCode,
      clearCart,
      updateStock,
      updateProduct,
      bulkUpdateProductNamesDv,
      addProduct,
      deleteProduct,
      bulkDeleteProducts,
      bulkImportProducts,
      openCarts,
      setOpenCarts,
      activeCartId,
      setActiveCartId,
      awardLoyaltyPoints,
      redeemLoyaltyPoints,
      updateCustomerBalance,
      addSettlement,
      transferStock,
      purchases,
      addPurchase,
      updatePurchase,
      deletePurchase,
      editingPurchase,
      setEditingPurchase,
      vendors,
      setVendors,
      addVendor,
      updateVendor,
      deleteVendor,
      clearAllData,
      getNextVendorCode,
      updateProductCostPrice,
      calculateProfitMargin,
      addSale,
      updateSale,
      deleteSale,
      broadcastLiveSync,
      processReturn,
      addCustomer,
      updateCustomer,
      pendingTransfers,
      addPendingTransfer,
      resolvePendingTransfer,
      autoResolveExpiredPendingTransfers,
      convertAllPendingToCredit,
      sidebarCollapsed,
      setSidebarCollapsed,
      isPurchaseWindowOpen,
      setIsPurchaseWindowOpen,
      isPurchaseWindowMinimized,
      setIsPurchaseWindowMinimized,
      refreshCustomers,
      refreshProducts,
      refreshGSTData,
      expenses,
      setExpenses,
      addExpense,
      updateExpense,
      deleteExpense,
      transferSlips,
      pendingSlipsCount,
      fetchTransferSlips,
      confirmTransferSlip,
      rejectTransferSlip,
      addTransferSlip,
      loadSalesForDateRange,
      bankNotifications,
      activeTopBankAlert,
      unclaimedBankNotificationsCount,
      verifyBankNotification,
      dismissBankNotification,
      clearVerifiedBankNotifications,
      simulateBankNotification,
      syncBankWebhooksFromCloud,
      quotations,
      addQuotation,
      updateQuotation,
      deleteQuotation
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppContextProvider');
  }
  return context;
};