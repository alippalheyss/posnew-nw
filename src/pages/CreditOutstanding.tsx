import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, History, DollarSign, ShoppingBag, PlusCircle, Download, FileText, User, Activity, TrendingDown, Clock, CheckCircle2, AlertCircle, Edit, Trash2, X, Filter, ArrowUpDown, RotateCw, Printer, Eye, EyeOff, LayoutGrid, List } from 'lucide-react';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import SaleEditDialog from '@/components/SaleEditDialog';
import { supabase } from '@/lib/supabase';
import { useAppContext, Product, Sale, Customer } from '@/context/AppContext';
import { usePersistedState } from '@/hooks/usePersistedState';
import { printContent } from '@/utils/printHelper';
import { cn } from '@/lib/utils';
import { showSuccess, showError } from '@/utils/toast';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Badge } from '@/components/ui/badge';
import { Progress } from "@/components/ui/progress";
import { formatDate, formatTime, formatCurrency, toISODate, toISODatetime } from '@/utils/formatters';
import { formatCreditStatementViberMessage, shareViaViber } from '@/utils/viberHelper';
import { TelegramConnectDialog } from '@/components/TelegramConnectDialog';
import { TransferSlipsDialog } from '@/components/TransferSlipsDialog';
import { 
  sendTelegramPaymentReceipt, 
  sendTelegramOutstandingStatement,
  sendAutomatedCreditReminder,
  formatPoliteCreditReminderMessage,
} from '@/services/telegramService';
import { Checkbox } from '@/components/ui/checkbox';
import { QrCode, Send, Loader2, CreditCard, BellRing, MessageSquareQuote } from 'lucide-react';

interface Settlement {
  id: string;
  amount_paid: number;
  date: string;
  previous_outstanding: number;
  new_outstanding: number;
}

const CreditOutstanding = () => {
  const { t } = useTranslation();
  const { customers, sales, setSales, updateSale, deleteSale, settings, addSettlement, updateCustomerBalance, addSale, pendingSlipsCount, refreshCustomers } = useAppContext();
  const [searchTerm, setSearchTerm] = useState('');
  const [visibleCount, setVisibleCount] = useState(24);
  const [isOutstandingVisible, setIsOutstandingVisible] = useState(false);
  const [isTransferSlipsDialogOpen, setIsTransferSlipsDialogOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Defer cloud customer balance refresh slightly so tab switch renders immediately
  React.useEffect(() => {
    const timer = setTimeout(() => {
      refreshCustomers(false).catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isOutstandingVisible) {
      timer = setTimeout(() => {
        setIsOutstandingVisible(false);
      }, 60000); 
    }
    return () => clearTimeout(timer);
  }, [isOutstandingVisible]);

  const [isSettlePaymentDialogOpen, setIsSettlePaymentDialogOpen] = useState(false);
  const [isSettlementHistoryDialogOpen, setIsSettlementHistoryDialogOpen] = useState(false);
  const [isCreditPurchasesDialogOpen, setIsCreditPurchasesDialogOpen] = useState(false);
  const [revealedTotals, setRevealedTotals] = useState<Set<string>>(new Set());
  const [telegramCustomer, setTelegramCustomer] = useState<Customer | null>(null);
  const [isTelegramDialogOpen, setIsTelegramDialogOpen] = useState(false);
  const [isSendingTelegram, setIsSendingTelegram] = useState<string | null>(null);
  const [isSendingReminder, setIsSendingReminder] = useState<string | null>(null);
  const [isBatchRemindersDialogOpen, setIsBatchRemindersDialogOpen] = useState(false);
  const [selectedCustomerIdsForReminder, setSelectedCustomerIdsForReminder] = useState<string[]>([]);
  const [isSendingBatch, setIsSendingBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ sent: number; total: number }>({ sent: 0, total: 0 });

  const toggleTotalReveal = (customerId: string) => {
    setRevealedTotals(prev => {
      const next = new Set(prev);
      if (next.has(customerId)) next.delete(customerId);
      else next.add(customerId);
      return next;
    });
  };
  const [selectedCustomerForAction, setSelectedCustomerForAction] = useState<Customer | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number | ''>('');
  
  const [isEditSaleDialogOpen, setIsEditSaleDialogOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [pdfPreviewCustomer, setPdfPreviewCustomer] = useState<Customer | null>(null);
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfPreviewMode, setPdfPreviewMode] = useState<'statement' | 'pdf'>('statement');

  const handleEditSale = (sale: Sale) => {
    setEditingSale(sale);
    setIsEditSaleDialogOpen(true);
  };

  const handleSaveSaleUpdate = async (updatedSale: Sale) => {
    try {
      await updateSale(updatedSale);
      showSuccess(t('sale_updated_successfully') || 'Sale updated successfully');
      setIsEditSaleDialogOpen(false);
      setEditingSale(null);
    } catch (error) {
      console.error('Error updating sale:', error);
      showError(t('error_updating_sale') || 'Failed to update sale');
    }
  };

  // --- Dedicated Filters for Credit Outstanding: Unified Search, Credit Amount, Sorting ---
  const [searchQuery, setSearchQuery] = usePersistedState<string>('credit_outstanding_search', '');
  const [amountFilter, setAmountFilter] = usePersistedState<'has_due' | 'all' | 'gt_500' | 'gt_1000' | 'gt_5000' | 'zero_balance' | 'custom'>('credit_outstanding_amount_filter', 'has_due');
  const [customMinAmount, setCustomMinAmount] = usePersistedState<string>('credit_outstanding_min_amount', '');
  const [customMaxAmount, setCustomMaxAmount] = usePersistedState<string>('credit_outstanding_max_amount', '');
  const [sortBy, setSortBy] = usePersistedState<'due_desc' | 'due_asc' | 'name_asc' | 'code_asc'>('credit_outstanding_sort_by', 'due_desc');
  const [viewMode, setViewMode] = usePersistedState<'cards' | 'list'>('credit_outstanding_view_mode', 'cards');

  const filteredCustomers = useMemo(() => {
    return customers.filter(customer => {
      // 1. Unified Search: English Name, Dhivehi Name, and Customer Code ONLY (No mobile numbers)
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        
        // Match English Name or Dhivehi Name
        const matchName = (customer.name_en && customer.name_en.toLowerCase().includes(q)) ||
                          (customer.name_dv && customer.name_dv.toLowerCase().includes(q));

        // Match Customer Code (e.g. "C01", "01", "1", etc.)
        const custCode = (customer.code || '').toLowerCase();
        const codeDigits = custCode.replace(/\D/g, '');
        const qDigits = q.replace(/\D/g, '');
        
        const matchCode = custCode.includes(q) || 
                          (qDigits !== '' && (codeDigits === qDigits || codeDigits.endsWith(qDigits)));

        // Strictly do NOT match mobile / phone numbers
        if (!matchName && !matchCode) return false;
      }

      // 2. Filter by Credit Amount
      const balance = Number(customer.outstanding_balance || 0);
      if (amountFilter === 'has_due') {
        if (balance <= 0 && !searchQuery.trim()) return false;
      } else if (amountFilter === 'gt_500') {
        if (balance < 500) return false;
      } else if (amountFilter === 'gt_1000') {
        if (balance < 1000) return false;
      } else if (amountFilter === 'gt_5000') {
        if (balance < 5000) return false;
      } else if (amountFilter === 'zero_balance') {
        if (balance > 0) return false;
      } else if (amountFilter === 'custom') {
        const min = customMinAmount ? parseFloat(customMinAmount) : 0;
        const max = customMaxAmount ? parseFloat(customMaxAmount) : Infinity;
        if (balance < min || balance > max) return false;
      }
      // 'all' includes everyone

      return true;
    }).sort((a, b) => {
      const balA = Number(a.outstanding_balance || 0);
      const balB = Number(b.outstanding_balance || 0);
      if (sortBy === 'due_desc') return balB - balA;
      if (sortBy === 'due_asc') return balA - balB;
      if (sortBy === 'name_asc') return (a.name_en || a.name_dv).localeCompare(b.name_en || b.name_dv);
      if (sortBy === 'code_asc') return a.code.localeCompare(b.code, undefined, { numeric: true });
      return 0;
    });
  }, [customers, searchQuery, amountFilter, customMinAmount, customMaxAmount, sortBy]);

  const getCustomerCreditSales = (customer: Customer | null): Sale[] => {
    if (!customer) return [];
    const targetId = String(customer.id || '').toLowerCase();
    const targetCode = String(customer.code || '').trim().toLowerCase();

    return sales
      .filter(s => {
        const sCustId = String(s.customer?.id || (s as any).customerId || (s as any).customer_id || '').toLowerCase();
        const sCustCode = String(s.customer?.code || '').trim().toLowerCase();
        const isCustomerMatch = (targetId && sCustId === targetId) || (targetCode && sCustCode && sCustCode === targetCode);
        const method = String(s.paymentMethod || (s as any).payment_method || '').toLowerCase();

        const isDirectCredit = isCustomerMatch && (
          method === 'credit' ||
          (method === 'split' && Number(s.balance ?? 0) > 0 && (!s.splitDetails || s.splitDetails.length === 0))
        );
        const isSplitCredit = Array.isArray(s.splitDetails) && s.splitDetails.some(
          (d: any) => String(d.method || '').toLowerCase() === 'credit' && String(d.customerId || '').toLowerCase() === targetId
        );
        return isDirectCredit || isSplitCredit;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  };

  const selectedCustomerCreditSales = getCustomerCreditSales(selectedCustomerForAction);

  const handleSettlePaymentClick = (customer: Customer) => {
    setSelectedCustomerForAction(customer);
    setPaymentAmount('');
    setIsSettlePaymentDialogOpen(true);
  };

  const handleViewSettlementHistory = (customer: Customer) => {
    setSelectedCustomerForAction(customer);
    setIsSettlementHistoryDialogOpen(true);
  };

  const handleViewCreditPurchases = (customer: Customer) => {
    setSelectedCustomerForAction(customer);
    setIsCreditPurchasesDialogOpen(true);
  };

  const processSettlement = () => {
    if (selectedCustomerForAction && typeof paymentAmount === 'number' && paymentAmount > 0) {
      const previousOutstanding = selectedCustomerForAction.outstanding_balance;
      const newOutstanding = Math.max(0, previousOutstanding - paymentAmount);
      const settlement: Settlement = {
        id: `set-${Date.now()}`,
        amount_paid: paymentAmount,
        date: toISODatetime(),
        previous_outstanding: previousOutstanding,
        new_outstanding: newOutstanding,
      };

      addSettlement(selectedCustomerForAction.id, settlement);

      // Automated Telegram payment receipt if customer is linked
      if (selectedCustomerForAction.telegram_chat_id && settings.telegram?.autoSendPaymentReceipts !== false) {
        sendTelegramPaymentReceipt({
          chatId: selectedCustomerForAction.telegram_chat_id,
          customerName: selectedCustomerForAction.name_en || selectedCustomerForAction.name_dv,
          customerCode: selectedCustomerForAction.code,
          paidAmount: paymentAmount,
          previousOutstanding: previousOutstanding,
          remainingBalance: newOutstanding,
          receiptNo: settlement.id,
          shopSettings: settings.shop,
          token: settings.telegram?.botToken,
        }).then(res => {
          if (res?.ok) {
            showSuccess('Payment receipt sent to Telegram! 🧾');
          }
        }).catch(err => console.warn('Failed to send Telegram receipt:', err));
      }

      setIsSettlePaymentDialogOpen(false);
      setSelectedCustomerForAction(null);
      setPaymentAmount('');
      showSuccess(t('settlement_successful'));
    } else {
      showError(t('invalid_payment_amount'));
    }
  };



  const handleDownloadCreditReport = (customer: Customer) => {
    const customerSales = sales.filter(s => s.customer?.id === customer.id && s.paymentMethod?.toLowerCase() === 'credit');
    if (customerSales.length === 0) {
      showError(t('no_credit_purchases'));
      return;
    }

    const data = [];
    data.push([
      t('customer_name', { lng: 'en' }),
      t('customer_code', { lng: 'en' }),
      t('transaction_date', { lng: 'en' }),
      t('item_code', { lng: 'en' }),
      t('product_name_en', { lng: 'en' }),
      t('qty', { lng: 'en' }),
      t('price', { lng: 'en' }),
      t('total', { lng: 'en' }),
    ]);

    customerSales.forEach(transaction => {
      transaction.items.forEach(item => {
        data.push([
          customer.name_en,
          customer.code,
          transaction.date,
          item.item_code,
          item.name_en,
          item.qty,
          item.price.toFixed(2),
          (item.qty * item.price).toFixed(2),
        ]);
      });
      data.push(['', '', '', '', '', '', t('grand_total', { lng: 'en' }), transaction.grandTotal.toFixed(2)]);
      data.push([]);
    });

    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Credit Purchases Report");
    XLSX.writeFile(wb, `${customer.name_en}_Credit_Purchases_Report.xlsx`);
    showSuccess(t('download_report_successful'));
  };

  const exportAllOutstanding = () => {
    const data = [
      ["Credit Outstanding Report", settings.shop.shopName],
      ["Generated Date", new Date().toLocaleDateString()],
      [],
      ["Customer Code", "Customer Name", "Total Outstanding"]
    ];

    customers.filter(c => c.outstanding_balance > 0).forEach(c => {
      data.push([c.code, c.name_en, c.outstanding_balance.toFixed(2)]);
    });

    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Outstanding Report");
    XLSX.writeFile(wb, `Credit_Outstanding_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const currentOutstandingAfterPayment = selectedCustomerForAction 
    ? Math.max(0, selectedCustomerForAction.outstanding_balance - (typeof paymentAmount === 'number' ? paymentAmount : 0))
    : 0;

  const handlePrintCustomerTotal = (customer: Customer) => {
    const currency = settings.shop.currency || 'MVR';
    const printerWidth = settings.printing?.thermalPrinterWidth === '58mm' ? '58mm' : '80mm';

    const logoHtml = settings.shop.logo ? `
      <div style="margin-bottom: 8px; text-align: center;">
        <img src="${settings.shop.logo}" style="max-height: 55px; object-fit: contain;" />
      </div>
    ` : '';

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Customer Balance Slip - ${customer.code}</title>
          <style>
            @page { margin: 0; }
            html, body {
              margin: 0 !important;
              padding: 4px 6px !important;
              width: ${printerWidth} !important;
              box-sizing: border-box !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              color: #000 !important;
              background: #fff !important;
              text-align: center;
            }
            * { box-sizing: border-box !important; }
          </style>
        </head>
        <body>
          ${logoHtml}
          <div style="font-weight: bold; font-size: 15px;">${settings.shop.shopName}</div>
          <div style="font-size: 11px;">${settings.shop.shopAddress}</div>
          <div style="font-size: 10px; margin-top: 2px;">Tel: ${settings.shop.shopPhone}</div>
          <div style="margin: 6px auto; display: inline-block; padding: 2px 8px; border: 1.5px solid #000; font-weight: 900; font-size: 11px; letter-spacing: 0.5px;">
            CREDIT STATEMENT
          </div>
          <div style="font-size: 10px; margin-top: 2px; color: #555;">
            ${formatDate(new Date())} ${formatTime(new Date())}
          </div>
          
          <div style="font-size: 11px; margin-top: 6px; text-align: left; border: 1px dashed #777; padding: 5px; border-radius: 4px;">
            <div><strong>Customer:</strong> ${customer.name_en || customer.name_dv || ''}</div>
            <div><strong>Code:</strong> #${customer.code}</div>
            ${customer.phone ? `<div><strong>Phone:</strong> ${customer.phone}</div>` : ''}
          </div>

          <div style="border: 2px solid #000; border-radius: 6px; padding: 8px 4px; margin: 8px 0; background: #fafafa;">
            <div style="font-size: 10px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase;">
              TOTAL OUTSTANDING
            </div>
            <div style="font-size: 22px; font-weight: 900; margin-top: 4px; color: #000;">
              ${currency} ${(customer.outstanding_balance || 0).toFixed(2)}
            </div>
          </div>

          <div style="font-size: 10px; margin-top: 8px; font-style: italic;">
            Please settle outstanding balance promptly.<br/>
            Thank you for your business!
          </div>
          <div style="margin-top: 15px; border-top: 1px dotted #888; padding-top: 4px; font-size: 9px; display: flex; justify-content: space-between;">
            <span>Cashier Signature: ________________</span>
          </div>
        </body>
      </html>
    `;

    printContent(htmlContent, settings);
    showSuccess(`Printing total slip for ${customer.name_en || customer.code} (#${customer.code})`);
  };

  const getCustomerStatementData = (customer: Customer | null) => {
    if (!customer) {
      return {
        customerSales: [] as Sale[],
        itemRows: [] as Array<{
          saleId: string;
          invoiceNumber: string;
          date: string;
          formattedDate: string;
          formattedTime: string;
          itemCode: string;
          nameEn: string;
          nameDv: string;
          unit: string;
          qty: number;
          price: number;
          lineTotal: number;
          isSplit: boolean;
        }>,
        totalQty: 0,
        outstandingBalance: 0,
      };
    }

    const allCustomerSalesDesc = getCustomerCreditSales(customer);

    // Find the most recent full settlement (where new_outstanding <= 0) if any,
    // so sales on or before that timestamp are guaranteed settled.
    const settlements = Array.isArray(customer.settlement_history) ? customer.settlement_history : [];
    let lastFullSettlementTime = 0;
    settlements.forEach(st => {
      if (Number(st.new_outstanding ?? 0) <= 0.009 && st.date) {
        const t = new Date(st.date).getTime();
        if (!isNaN(t) && t > lastFullSettlementTime) {
          lastFullSettlementTime = t;
        }
      }
    });

    // Keep only credit sales after the last full settlement, sorted newest-first
    const candidateSalesDesc = allCustomerSalesDesc.filter(sale => {
      if (!lastFullSettlementTime) return true;
      const saleTime = new Date(sale.date).getTime();
      return isNaN(saleTime) || saleTime > lastFullSettlementTime;
    });

    // Flatten candidate sales into itemized rows (newest-first)
    const allCandidateRowsNewestFirst: Array<{
      saleId: string;
      invoiceNumber: string;
      date: string;
      formattedDate: string;
      formattedTime: string;
      itemCode: string;
      nameEn: string;
      nameDv: string;
      unit: string;
      qty: number;
      price: number;
      lineTotal: number;
      isSplit: boolean;
    }> = [];

    candidateSalesDesc.forEach(sale => {
      const splitEntry = sale.splitDetails?.find(
        (d: any) => String(d.customerId || '').toLowerCase() === String(customer.id || '').toLowerCase() && String(d.method || '').toLowerCase() === 'credit'
      );
      const isSplit = !!splitEntry;

      const invRaw = sale.invoiceNumber || (sale as any).invoice_number;
      let invoiceNumber = invRaw;
      if (!invoiceNumber || (invoiceNumber.includes('-') && invoiceNumber.length > 24)) {
        const d = new Date(sale.date || Date.now());
        const yr = isNaN(d.getTime()) ? '26' : d.getFullYear().toString().slice(-2);
        const mo = isNaN(d.getTime()) ? '11' : (d.getMonth() + 1).toString().padStart(2, '0');
        const seq = String(sale.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '001';
        invoiceNumber = `CRINV/${yr}/${mo}/${seq}`;
      }

      const items = Array.isArray(sale.items) ? sale.items : [];
      if (items.length > 0 && !isSplit) {
        items.forEach((item: any) => {
          const qty = Number(item.qty || 1);
          const price = Number(item.price || 0);
          const lineTotal = qty * price;
          allCandidateRowsNewestFirst.push({
            saleId: sale.id,
            invoiceNumber,
            date: sale.date,
            formattedDate: formatDate(sale.date),
            formattedTime: formatTime(sale.date),
            itemCode: item.item_code || '-',
            nameEn: item.name_en || item.name_dv || 'Item',
            nameDv: item.name_dv || item.name_en || 'Item',
            unit: item.selected_unit && item.selected_unit !== 'Piece' ? ` (${item.selected_unit})` : '',
            qty,
            price,
            lineTotal,
            isSplit,
          });
        });
      } else {
        const fallbackTotal = isSplit ? Number(splitEntry.amount || 0) : Number(sale.grandTotal || 0);
        const itemSummaryEn = items.length > 0 ? items.map((i: any) => `${i.name_en || i.name_dv} x${i.qty}`).join(', ') : 'Credit Purchase';
        const itemSummaryDv = items.length > 0 ? items.map((i: any) => `${i.name_dv || i.name_en} x${i.qty}`).join('، ') : 'ކްރެޑިޓް ވިޔަފާރި';
        allCandidateRowsNewestFirst.push({
          saleId: sale.id,
          invoiceNumber,
          date: sale.date,
          formattedDate: formatDate(sale.date),
          formattedTime: formatTime(sale.date),
          itemCode: '-',
          nameEn: itemSummaryEn,
          nameDv: itemSummaryDv,
          unit: '',
          qty: 1,
          price: fallbackTotal,
          lineTotal: fallbackTotal,
          isSplit,
        });
      }
    });

    const outstandingBalance = Math.max(0, Number(customer.outstanding_balance || 0));

    // Select only the UNSETTLED items (FIFO: oldest purchases were settled first,
    // so the newest purchases up to `outstandingBalance` are the unsettled items).
    const unsettledRows: typeof allCandidateRowsNewestFirst = [];
    let remainingUnsettledToMatch = outstandingBalance;

    if (remainingUnsettledToMatch > 0.009) {
      for (const row of allCandidateRowsNewestFirst) {
        if (remainingUnsettledToMatch <= 0.009) break;
        if (row.lineTotal <= remainingUnsettledToMatch + 0.009) {
          unsettledRows.push(row);
          remainingUnsettledToMatch -= row.lineTotal;
        } else {
          // Partially settled item at the boundary: include only the unsettled portion
          unsettledRows.push({
            ...row,
            nameEn: `${row.nameEn} (Balance Due)`,
            nameDv: `${row.nameDv} (ބާކީ)`,
            qty: 1,
            price: remainingUnsettledToMatch,
            lineTotal: remainingUnsettledToMatch,
          });
          remainingUnsettledToMatch = 0;
        }
      }
    }

    const totalQty = unsettledRows.reduce((sum, r) => sum + r.qty, 0);

    return {
      customerSales: candidateSalesDesc,
      itemRows: unsettledRows,
      totalQty,
      outstandingBalance,
    };
  };

  const buildCustomerOutstandingPdf = (customer: Customer) => {
    const { itemRows, totalQty, outstandingBalance } = getCustomerStatementData(customer);
    const currency = settings.shop.currency || 'MVR';
    const doc = new jsPDF();
    let yPos = 16;

    if (settings.reports?.showLogo && settings.shop.logo) {
      try {
        doc.addImage(settings.shop.logo, 'PNG', 88, yPos, 34, 18);
        yPos += 22;
      } catch (e) {
        // Ignore logo error if format unsupported
      }
    }

    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(settings.shop.shopName || 'SHOP', 105, yPos, { align: 'center' });
    yPos += 6;

    if (settings.shop.shopAddress || settings.shop.shopPhone) {
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      if (settings.shop.shopAddress) {
        doc.text(settings.shop.shopAddress, 105, yPos, { align: 'center' });
        yPos += 4.5;
      }
      doc.text(
        `Tel: ${settings.shop.shopPhone || '-'}${settings.shop.shopEmail ? ` | Email: ${settings.shop.shopEmail}` : ''}`,
        105,
        yPos,
        { align: 'center' }
      );
      yPos += 7;
    }

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 64, 175);
    doc.text('CUSTOMER OUTSTANDING STATEMENT', 105, yPos, { align: 'center' });
    yPos += 8;

    // Customer & Summary Box
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, yPos, 182, 24, 2, 2, 'FD');

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`Customer: ${customer.name_en || customer.name_dv || 'Customer'}`, 18, yPos + 7);
    doc.setFont('helvetica', 'normal');
    doc.text(`Customer Code: #${customer.code || '-'}`, 18, yPos + 13);
    doc.text(`Phone: ${customer.phone || '-'}`, 18, yPos + 19);

    doc.setFont('helvetica', 'normal');
    doc.text(`Statement Date: ${formatDate(new Date())} ${formatTime(new Date())}`, 192, yPos + 7, { align: 'right' });
    doc.text(`Unsettled Items: ${totalQty}`, 192, yPos + 13, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(220, 38, 38);
    doc.text(`Total Outstanding: ${currency} ${outstandingBalance.toFixed(2)}`, 192, yPos + 19, { align: 'right' });

    yPos += 30;

    // Unsettled Items Table
    if (itemRows.length > 0) {
      const tableBody = itemRows.map((row, idx) => [
        (idx + 1).toString(),
        `${row.formattedDate}${row.formattedTime ? ` ${row.formattedTime}` : ''}`,
        row.invoiceNumber,
        `${row.nameEn}${row.unit}${row.itemCode && row.itemCode !== '-' ? ` [${row.itemCode}]` : ''}`,
        row.qty.toString(),
        `${currency} ${row.price.toFixed(2)}`,
        `${currency} ${row.lineTotal.toFixed(2)}`,
      ]);

      const tableFoot: string[][] = [
        ['', '', '', 'TOTAL OUTSTANDING', totalQty.toString(), '', `${currency} ${outstandingBalance.toFixed(2)}`],
      ];

      autoTable(doc, {
        startY: yPos,
        head: [['#', 'Date & Time', 'Invoice #', 'Unsettled Item', 'Qty', 'Price', 'Total']],
        body: tableBody,
        foot: tableFoot,
        theme: 'grid',
        headStyles: {
          fillColor: [37, 99, 235],
          textColor: [255, 255, 255],
          fontSize: 8.5,
          fontStyle: 'bold',
          halign: 'center',
        },
        bodyStyles: {
          fontSize: 8,
          font: 'helvetica',
          textColor: [30, 41, 59],
        },
        footStyles: {
          fillColor: [254, 242, 242],
          textColor: [185, 28, 28],
          fontSize: 9,
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 32, halign: 'center' },
          2: { cellWidth: 28, halign: 'center' },
          3: { cellWidth: 54, halign: 'left' },
          4: { cellWidth: 14, halign: 'center' },
          5: { cellWidth: 22, halign: 'right' },
          6: { cellWidth: 22, halign: 'right' },
        },
        margin: { left: 14, right: 14 },
      });

      yPos = (doc as any).lastAutoTable.finalY + 10;
    } else {
      doc.setFontSize(10);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(100, 116, 139);
      doc.text('No unsettled credit items found for this customer.', 14, yPos + 6);
      yPos += 16;
    }

    if (yPos > 255) {
      doc.addPage();
      yPos = 20;
    }

    // Final Total Outstanding Highlight Box
    doc.setDrawColor(220, 38, 38);
    doc.setFillColor(254, 242, 242);
    doc.roundedRect(14, yPos, 182, 14, 2, 2, 'FD');
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(185, 28, 28);
    doc.text('TOTAL OUTSTANDING:', 20, yPos + 9);
    doc.text(`${currency} ${outstandingBalance.toFixed(2)}`, 190, yPos + 9, { align: 'right' });
    yPos += 22;

    if (settings.reports?.customerOutstandingFooter) {
      doc.setFontSize(8);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(120, 120, 120);
      doc.text(settings.reports.customerOutstandingFooter, 105, yPos, { align: 'center', maxWidth: 180 });
    }

    return doc;
  };

  const handleOpenPdfPreview = (customer: Customer) => {
    setPdfPreviewCustomer(customer);
    setPdfPreviewMode('statement');
    try {
      const doc = buildCustomerOutstandingPdf(customer);
      const blob = doc.output('blob');
      if (pdfPreviewUrl) {
        URL.revokeObjectURL(pdfPreviewUrl);
      }
      const url = URL.createObjectURL(blob);
      setPdfPreviewUrl(url);
    } catch (err) {
      console.error('Error building PDF preview:', err);
      setPdfPreviewUrl(null);
    }
    setIsPdfPreviewOpen(true);
  };

  const handleDownloadPdfReport = (customer: Customer) => {
    try {
      const doc = buildCustomerOutstandingPdf(customer);
      const safeName = (customer.name_en || customer.code || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save(`${safeName}_${customer.code}_Outstanding_Statement.pdf`);
      showSuccess(t('download_report_successful') || `Downloaded PDF statement for ${customer.name_en || customer.name_dv}`);
    } catch (error) {
      console.error('PDF generation error:', error);
      showError(t('error_generating_pdf_report') || 'Failed to generate PDF report');
    }
  };

  const handlePrintA4CustomerStatement = (customer: Customer) => {
    const { itemRows, totalQty, outstandingBalance } = getCustomerStatementData(customer);
    const currency = settings.shop.currency || 'MVR';
    const logoHtml = settings.reports?.showLogo && settings.shop.logo ? `
      <div style="margin-bottom: 10px; text-align: center;">
        <img src="${settings.shop.logo}" style="max-height: 65px; object-fit: contain;" />
      </div>
    ` : '';

    const rowsHtml = itemRows.length > 0
      ? itemRows.map((row, idx) => `
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 7px 6px; text-align: center; font-size: 11px;">${idx + 1}</td>
            <td style="padding: 7px 6px; text-align: center; font-size: 11px; white-space: nowrap;">${row.formattedDate}<br/><span style="color:#64748b;font-size:10px;">${row.formattedTime}</span></td>
            <td style="padding: 7px 6px; text-align: center; font-size: 11px; font-family: monospace;">${row.invoiceNumber}</td>
            <td style="padding: 7px 8px; text-align: left; font-size: 11px;">
              <div style="font-weight: 700;">${row.nameEn}${row.unit} ${row.itemCode !== '-' ? `<span style="color: #64748b; font-size: 10px; font-weight: 400;">[${row.itemCode}]</span>` : ''}</div>
            </td>
            <td style="padding: 7px 6px; text-align: center; font-size: 11px; font-weight: 700;">${row.qty}</td>
            <td style="padding: 7px 6px; text-align: right; font-size: 11px; font-family: monospace;">${currency} ${row.price.toFixed(2)}</td>
            <td style="padding: 7px 8px; text-align: right; font-size: 11px; font-weight: 700; font-family: monospace;">${currency} ${row.lineTotal.toFixed(2)}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="7" style="padding: 20px; text-align: center; color: #64748b;">No unsettled credit items found.</td></tr>`;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Outstanding Statement - ${customer.name_en || customer.code}</title>
          <style>
            @page { size: A4 portrait; margin: 12mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 16px; }
            table { width: 100%; border-collapse: collapse; margin-top: 14px; }
            th { background: #1d4ed8; color: #fff; font-size: 11px; padding: 8px 6px; text-transform: uppercase; letter-spacing: 0.4px; }
          </style>
        </head>
        <body>
          <div style="text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px;">
            ${logoHtml}
            <h1 style="margin: 0; font-size: 20px;">${settings.shop.shopName}</h1>
            <div style="font-size: 11px; color: #475569; margin-top: 3px;">${settings.shop.shopAddress || ''} | Tel: ${settings.shop.shopPhone || ''}</div>
            <div style="margin-top: 8px; display: inline-block; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; padding: 4px 14px; border-radius: 6px; font-weight: 800; font-size: 12px;">
              CUSTOMER OUTSTANDING STATEMENT
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-top: 14px; font-size: 12px;">
            <div>
              <div><strong>Customer:</strong> ${customer.name_en || customer.name_dv || ''}</div>
              <div style="margin-top: 3px;"><strong>Code:</strong> #${customer.code}</div>
              <div style="margin-top: 3px;"><strong>Phone:</strong> ${customer.phone || '-'}</div>
            </div>
            <div style="text-align: right;">
              <div><strong>Date:</strong> ${formatDate(new Date())} ${formatTime(new Date())}</div>
              <div style="margin-top: 3px;"><strong>Unsettled Items:</strong> ${totalQty}</div>
              <div style="margin-top: 3px; color: #dc2626; font-size: 14px; font-weight: 900;"><strong>Total Outstanding:</strong> ${currency} ${outstandingBalance.toFixed(2)}</div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Date & Time</th>
                <th>Invoice #</th>
                <th style="text-align: left;">Unsettled Item</th>
                <th>Qty</th>
                <th style="text-align: right;">Price</th>
                <th style="text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
            <tfoot>
              <tr style="background: #fef2f2; font-weight: 900; font-size: 13px; color: #dc2626; border-top: 2px solid #dc2626;">
                <td colspan="4" style="padding: 10px 8px; text-align: right;">TOTAL OUTSTANDING:</td>
                <td style="padding: 10px 8px; text-align: center;">${totalQty}</td>
                <td></td>
                <td style="padding: 10px 8px; text-align: right; font-family: monospace;">${currency} ${outstandingBalance.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </body>
      </html>
    `;
    printContent(htmlContent, settings);
  };


  const TelegramIcon = ({ className }: { className?: string }) => (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
    </svg>
  );

  const ViberIcon = ({ className }: { className?: string }) => (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M19.39 3.55C17.43 1.95 14.54 1.25 11.53 1.25c-4.48 0-8.23 2.5-9.84 6.37C.71 9.98.67 12.38 1.57 14.67c.69 1.76 1.83 3.32 3.33 4.54l-.56 2.37c-.16.66.42 1.25 1.07 1.07l2.84-.79c1.17.44 2.42.69 3.73.69 4.47 0 8.22-2.5 9.83-6.37.98-2.36 1.02-4.76.12-7.05-.68-1.76-1.83-3.32-3.33-4.54l.79-1.04zm-1.85 11.83c-1.28 3.08-4.32 5.07-7.96 5.07-1.06 0-2.08-.18-3.04-.53l-2.09.58.42-1.78c-1.22-1-2.15-2.27-2.7-3.7-.72-1.84-.69-3.77.1-5.67 1.28-3.08 4.31-5.07 7.95-5.07 2.47 0 4.83.58 6.43 1.89 1.23 1 2.16 2.27 2.71 3.7.72 1.85.69 3.78-.1 5.68l-.72-.17z" />
      <path d="M13.2 7.74c-.2-.04-.41.08-.45.28-.05.2.07.41.28.45 1.48.27 2.65 1.44 2.92 2.92.03.18.18.31.36.31.03 0 .06 0 .09-.02.2-.04.33-.24.29-.45-.33-1.81-1.77-3.25-3.49-3.49zm-.52-1.85c-.2-.04-.4.08-.44.28-.04.2.08.4.28.44 2.44.46 4.37 2.39 4.83 4.83.03.18.18.31.36.31.03 0 .05 0 .08-.01.2-.04.33-.24.29-.44-.52-2.82-2.76-5.05-5.4-5.41zm-1.7 6.47c-.24-.31-.59-.44-.9-.35-.34.1-.73.44-1.09.82-.41-.24-.87-.58-1.33-1.04-.46-.46-.8-.92-1.04-1.33.38-.36.72-.75.82-1.09.09-.31-.04-.66-.35-.9L7.4 8.04c-.32-.25-.76-.23-1.04.06l-.76.77c-.4.4-.55.98-.37 1.52.48 1.43 1.5 3.32 3.03 4.85 1.53 1.53 3.42 2.55 4.85 3.03.54.18 1.12.03 1.52-.37l.77-.76c.29-.28.31-.72.06-1.04l-1.48-1.69z" />
    </svg>
  );

  const handleOpenTelegramConnect = (customer: Customer) => {
    setTelegramCustomer(customer);
    setIsTelegramDialogOpen(true);
  };

  const handleSendCustomerTelegram = async (customer: Customer) => {
    if (!customer.telegram_chat_id) {
      handleOpenTelegramConnect(customer);
      return;
    }

    let balance = Number(customer.outstanding_balance || 0);
    if (!balance || balance <= 0) {
      const custCreditSales = sales.filter(s =>
        (s.customer?.id === customer.id) &&
        (s.paymentMethod?.toLowerCase() === 'credit' || (s.paymentMethod?.toLowerCase() === 'split' && s.splitDetails?.some((d: any) => d.method?.toLowerCase() === 'credit' && d.customerId === customer.id)))
      );
      const totalCredit = custCreditSales.reduce((sum, s) => {
        if (s.paymentMethod?.toLowerCase() === 'credit') return sum + (s.grandTotal || 0);
        const splitCredit = s.splitDetails?.filter((d: any) => d.method?.toLowerCase() === 'credit' && d.customerId === customer.id).reduce((ss: number, dd: any) => ss + dd.amount, 0) || 0;
        return sum + splitCredit;
      }, 0);
      const totalSettled = customer.settlement_history?.reduce((sum, s) => sum + (s.amount_paid || 0), 0) || 0;
      if (totalCredit > 0) {
        balance = Math.max(0, totalCredit - totalSettled);
      }
    }

    try {
      setIsSendingTelegram(customer.id);
      const res = await sendTelegramOutstandingStatement({
        chatId: customer.telegram_chat_id,
        customer,
        shopSettings: settings.shop,
        overrideBalance: balance,
        token: settings.telegram?.botToken,
      });

      if (res?.ok) {
        showSuccess(`Statement sent to ${customer.name_en || customer.name_dv} via Telegram! 🚀`);
      } else {
        showError(res?.description || 'Failed to send Telegram statement');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to send Telegram statement');
    } finally {
      setIsSendingTelegram(null);
    }
  };

  const handleShareCustomerViber = (customer: Customer) => {
    let balance = Number(customer.outstanding_balance || 0);
    if (!balance || balance <= 0) {
      const custCreditSales = sales.filter(s =>
        (s.customer?.id === customer.id) &&
        (s.paymentMethod?.toLowerCase() === 'credit' || (s.paymentMethod?.toLowerCase() === 'split' && s.splitDetails?.some((d: any) => d.method?.toLowerCase() === 'credit' && d.customerId === customer.id)))
      );
      const totalCredit = custCreditSales.reduce((sum, s) => {
        if (s.paymentMethod?.toLowerCase() === 'credit') return sum + (s.grandTotal || 0);
        const splitCredit = s.splitDetails?.filter((d: any) => d.method?.toLowerCase() === 'credit' && d.customerId === customer.id).reduce((ss: number, dd: any) => ss + dd.amount, 0) || 0;
        return sum + splitCredit;
      }, 0);
      const totalSettled = customer.settlement_history?.reduce((sum, s) => sum + (s.amount_paid || 0), 0) || 0;
      if (totalCredit > 0) {
        balance = Math.max(0, totalCredit - totalSettled);
      }
    }

    const message = formatCreditStatementViberMessage(customer, settings.shop, balance);
    shareViaViber({
      phone: customer.phone,
      text: message
    });
  };

  const handleSendPoliteReminder = async (customer: Customer) => {
    if (!customer.telegram_chat_id) {
      handleOpenTelegramConnect(customer);
      return;
    }

    let balance = Number(customer.outstanding_balance || 0);
    const limit = Number(customer.credit_limit || 0);
    const isThreshold = limit > 0 && balance >= limit * 0.9;
    const thresholdPct = limit > 0 ? Math.round((balance / limit) * 100) : undefined;

    try {
      setIsSendingReminder(customer.id);
      const res = await sendAutomatedCreditReminder({
        chatId: customer.telegram_chat_id,
        customer,
        shopSettings: settings.shop,
        balance,
        isThreshold,
        thresholdPct,
        creditLimit: limit,
        token: settings.telegram?.botToken,
      });

      if (res?.ok) {
        showSuccess(`Polite reminder sent to ${customer.name_en || customer.name_dv}! 📤`);
      } else {
        showError(res?.description || 'Failed to send reminder via Telegram');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to send reminder');
    } finally {
      setIsSendingReminder(null);
    }
  };

  const linkedCustomersWithDue = customers.filter(
    c => Boolean(c.telegram_chat_id) && Number(c.outstanding_balance || 0) > 0
  );

  const handleOpenBatchRemindersDialog = () => {
    setSelectedCustomerIdsForReminder(linkedCustomersWithDue.map(c => c.id));
    setIsBatchRemindersDialogOpen(true);
  };

  const handleSendBatchReminders = async () => {
    const targets = linkedCustomersWithDue.filter(c => selectedCustomerIdsForReminder.includes(c.id));
    if (targets.length === 0) {
      showError('Please select at least one customer');
      return;
    }

    setIsSendingBatch(true);
    setBatchProgress({ sent: 0, total: targets.length });

    let successCount = 0;
    for (let i = 0; i < targets.length; i++) {
      const cust = targets[i];
      try {
        const balance = Number(cust.outstanding_balance || 0);
        const limit = Number(cust.credit_limit || 0);
        const isThreshold = limit > 0 && balance >= limit * 0.9;
        const thresholdPct = limit > 0 ? Math.round((balance / limit) * 100) : undefined;

        const res = await sendAutomatedCreditReminder({
          chatId: cust.telegram_chat_id!,
          customer: cust,
          shopSettings: settings.shop,
          balance,
          isThreshold,
          thresholdPct,
          creditLimit: limit,
          token: settings.telegram?.botToken,
        });
        if (res?.ok) successCount++;
      } catch (e) {
        console.warn('Batch reminder error for customer:', cust.name_en, e);
      }
      setBatchProgress({ sent: i + 1, total: targets.length });
    }

    setIsSendingBatch(false);
    setIsBatchRemindersDialogOpen(false);
    showSuccess(`Sent automated reminders to ${successCount} customers! 🎉`);
  };

  const renderBoth = (key: string, options?: any) => (
    <>
      {t(key, options)} ({t(key, { ...options, lng: 'en' })})
    </>
  );

  const renderBothString = (key: string, options?: any) => {
    return `${t(key, options)} (${t(key, { ...options, lng: 'en' })})`;
  };

  const allSettlements = customers.flatMap(c =>
    (c.settlement_history || []).map(s => ({
      ...s,
      customerName: c.name_dv || c.name_en,
      customerEn: c.name_en
    }))
  ).sort((a, b) => {
    const timeA = new Date(a.date).getTime() || 0;
    const timeB = new Date(b.date).getTime() || 0;
    return timeB - timeA;
  }).slice(0, 15);

  // --- Presentational derived values (Solid Pro redesign) ---
  const debtMeta = useMemo(() => {
    const map = new Map<string, { count: number; oldestDays: number | null }>();
    const now = Date.now();
    customers.forEach((c) => {
      if (Number(c.outstanding_balance || 0) <= 0) return;
      const cs = getCustomerCreditSales(c);
      let oldest: number | null = null;
      cs.forEach((s) => {
        const tm = new Date(s.date).getTime();
        if (!isNaN(tm) && (oldest === null || tm < oldest)) oldest = tm;
      });
      map.set(c.id, {
        count: cs.length,
        oldestDays: oldest === null ? null : Math.max(0, Math.floor((now - oldest) / 86400000)),
      });
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customers, sales]);

  const totalOutstandingAmount = customers.reduce((sum, c) => sum + (c.outstanding_balance || 0), 0);
  const debtorsCount = customers.filter((c) => Number(c.outstanding_balance || 0) > 0).length;
  const overdueCustomers = customers.filter((c) => {
    const m = debtMeta.get(c.id);
    return Number(c.outstanding_balance || 0) > 0 && m && m.oldestDays !== null && m.oldestDays > 30;
  });
  const overdueAmount = overdueCustomers.reduce((sum, c) => sum + (c.outstanding_balance || 0), 0);
  const totalCollected = allSettlements.reduce((sum, s) => sum + (Number(s.amount_paid) || 0), 0);
  const fmtMoney = (n: number) =>
    n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const kpiTiles = [
    {
      label: 'Total Outstanding',
      value: `${settings.shop.currency} ${fmtMoney(totalOutstandingAmount)}`,
      sub: `${filteredCustomers.length} shown`,
      icon: AlertCircle,
      chip: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
      sensitive: true,
    },
    {
      label: 'Debtors',
      value: String(debtorsCount),
      sub: `of ${customers.length} customers`,
      icon: User,
      chip: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
      sensitive: false,
    },
    {
      label: 'Overdue (30d+)',
      value: String(overdueCustomers.length),
      sub: `${settings.shop.currency} ${fmtMoney(overdueAmount)}`,
      icon: Clock,
      chip: 'bg-red-500/10 text-red-600 dark:text-red-400',
      sensitive: false,
      subSensitive: true,
    },
    {
      label: 'Collected',
      value: `${settings.shop.currency} ${fmtMoney(totalCollected)}`,
      sub: `${allSettlements.length} payments`,
      icon: CheckCircle2,
      chip: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      sensitive: true,
    },
  ];

  return (
    <div className="p-4 sm:p-6 font-faruma flex flex-col h-full bg-background text-foreground overflow-hidden" dir="rtl">
      {/* Header + KPI strip + toolbar */}
      <div className="shrink-0 mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-right">
            <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-foreground leading-tight">
                {renderBoth('credit_outstanding')}
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5" dir="ltr">
                Manage receivables &amp; track customer credit history
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2" dir="ltr">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
              onClick={() => setIsOutstandingVisible(!isOutstandingVisible)}
              title={isOutstandingVisible ? "Hide total outstanding" : "Show total outstanding"}
            >
              {isOutstandingVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>

            <Button
              onClick={() => setIsTransferSlipsDialogOpen(true)}
              variant="outline"
              className="gap-2 h-9 px-3 rounded-xl font-bold text-xs border-border relative bg-card hover:bg-muted"
            >
              <CreditCard className="h-4 w-4 text-primary" />
              <span>TRANSFER SLIPS</span>
              {pendingSlipsCount > 0 && (
                <Badge className="bg-amber-500 text-black font-black text-[10px] animate-pulse ml-0.5 px-1.5 py-0">
                  {pendingSlipsCount} NEW
                </Badge>
              )}
            </Button>

            <Button
              onClick={handleOpenBatchRemindersDialog}
              className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs gap-1.5 transition-all flex items-center active:scale-[0.98]"
            >
              <BellRing className="h-4 w-4" />
              <span>REMINDERS</span>
              {linkedCustomersWithDue.length > 0 && (
                <Badge className="bg-white/20 text-white border-none text-[10px] px-1.5 py-0 rounded-full font-mono font-bold">
                  {linkedCustomersWithDue.length}
                </Badge>
              )}
            </Button>

            <Button
              onClick={exportAllOutstanding}
              variant="outline"
              className="h-9 px-3 rounded-xl border-border bg-card hover:bg-muted gap-1.5 font-bold text-xs"
            >
              <Download className="h-4 w-4" />
              <span className="hidden xl:inline">EXPORT</span>
            </Button>

            <Button
              onClick={async () => {
                setIsSyncing(true);
                try {
                  await refreshCustomers(true);
                } finally {
                  setIsSyncing(false);
                }
              }}
              disabled={isSyncing}
              variant="outline"
              className="h-9 px-3 rounded-xl border-border bg-card hover:bg-muted gap-1.5 font-bold text-xs"
              title="Sync customers and credit balances directly from cloud"
            >
              <RotateCw className={cn("h-4 w-4 text-primary", isSyncing && "animate-spin")} />
              <span className="hidden xl:inline">SYNC</span>
            </Button>
          </div>
        </div>

        {/* KPI summary strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" dir="ltr">
          {kpiTiles.map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="bg-card border border-border rounded-xl p-4 flex items-center gap-3.5">
                <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center shrink-0", k.chip)}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 text-left">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{k.label}</p>
                  <p
                    className={cn(
                      "text-lg sm:text-xl font-black tabular-nums text-foreground leading-tight truncate transition-all",
                      k.sensitive && !isOutstandingVisible && "blur-md select-none"
                    )}
                  >
                    {k.value}
                  </p>
                  <p
                    className={cn(
                      "text-[11px] text-muted-foreground tabular-nums truncate",
                      (k as any).subSensitive && !isOutstandingVisible && "blur-sm select-none"
                    )}
                  >
                    {k.sub}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pending Transfer Slips Alert Banner */}
        {pendingSlipsCount > 0 && (
          <div
            onClick={() => setIsTransferSlipsDialogOpen(true)}
            className="p-3 px-4 rounded-xl bg-card border border-amber-500/40 border-l-4 border-l-amber-500 flex items-center justify-between cursor-pointer hover:bg-muted/50 transition-all group"
            dir="ltr"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-black animate-pulse shrink-0">
                <CreditCard className="h-4 w-4" />
              </div>
              <div>
                <p className="font-black text-foreground text-xs sm:text-sm flex items-center gap-2">
                  <span>{pendingSlipsCount} Bank Transfer Slip(s) Awaiting Cashier Verification</span>
                  <Badge className="bg-amber-500 text-black text-[10px] font-bold">ACTION REQUIRED</Badge>
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Customer submitted transfer slips via Telegram bot. Click here to verify and settle their tabs.
                </p>
              </div>
            </div>
            <Button size="sm" className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl gap-1 h-8 text-xs shrink-0">
              Review &amp; Settle Slips
            </Button>
          </div>
        )}

        {/* Recent Settlements Strip */}
        {allSettlements.length > 0 && (
          <ScrollArea className="w-full whitespace-nowrap rounded-xl" dir="ltr">
            <div className="flex items-center gap-2.5 pb-2">
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-wider shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Recent Settlements</span>
              </div>
              {allSettlements.slice(0, 12).map((s) => (
                <div
                  key={s.id}
                  className="inline-flex items-center gap-3 px-3.5 py-2 bg-card border border-border hover:border-emerald-500/40 rounded-xl text-left transition-all shrink-0"
                >
                  <div>
                    <p className="font-bold text-foreground text-xs truncate max-w-[140px]" dir="rtl">
                      {s.customerName}
                    </p>
                    <p className="text-[9px] font-medium text-muted-foreground tabular-nums">
                      {formatDate(s.date)} {formatTime(s.date)}
                    </p>
                  </div>
                  <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-mono font-bold text-xs px-2 py-0.5 tabular-nums">
                    +{settings.shop.currency} {s.amount_paid.toFixed(0)}
                  </Badge>
                </div>
              ))}
            </div>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        )}

        {/* Toolbar: search, filter, sort */}
        <div className="bg-card border border-border rounded-xl p-2.5 flex flex-col gap-2.5" dir="ltr">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/60 pointer-events-none" />
              <Input
                dir="ltr"
                placeholder="Search customer by name or code (e.g. Ali, C01, 01)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-background border-border rounded-lg pl-10 pr-9 h-10 text-left font-medium transition-all text-xs sm:text-sm"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted"
                  title="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="w-full sm:w-52">
              <Select value={amountFilter} onValueChange={(val: any) => setAmountFilter(val)}>
                <SelectTrigger className="h-10 rounded-lg bg-background border-border font-bold text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <Filter className="h-3.5 w-3.5 text-primary shrink-0" />
                    <SelectValue placeholder="Credit Amount" />
                  </div>
                </SelectTrigger>
                <SelectContent className="z-[120]">
                  <SelectItem value="has_due" className="text-xs font-bold">Active Debts (Due &gt; 0)</SelectItem>
                  <SelectItem value="all" className="text-xs font-bold">All Customers (Any Balance)</SelectItem>
                  <SelectItem value="gt_500" className="text-xs font-bold">Due &gt; MVR 500</SelectItem>
                  <SelectItem value="gt_1000" className="text-xs font-bold">Due &gt; MVR 1,000</SelectItem>
                  <SelectItem value="gt_5000" className="text-xs font-bold">Due &gt; MVR 5,000</SelectItem>
                  <SelectItem value="zero_balance" className="text-xs font-bold">Zero Balance (Settled)</SelectItem>
                  <SelectItem value="custom" className="text-xs font-bold">Custom Min/Max Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-48">
              <Select value={sortBy} onValueChange={(val: any) => setSortBy(val)}>
                <SelectTrigger className="h-10 rounded-lg bg-background border-border font-bold text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <SelectValue placeholder="Sort By" />
                  </div>
                </SelectTrigger>
                <SelectContent className="z-[120]">
                  <SelectItem value="due_desc" className="text-xs font-bold">Highest Due First</SelectItem>
                  <SelectItem value="due_asc" className="text-xs font-bold">Lowest Due First</SelectItem>
                  <SelectItem value="name_asc" className="text-xs font-bold">Name (A to Z)</SelectItem>
                  <SelectItem value="code_asc" className="text-xs font-bold">Customer Code</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(searchQuery || amountFilter !== 'has_due' || customMinAmount || customMaxAmount) && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearchQuery('');
                  setAmountFilter('has_due');
                  setCustomMinAmount('');
                  setCustomMaxAmount('');
                  setSortBy('due_desc');
                }}
                className="h-10 px-3 rounded-lg text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted"
                title="Reset all filters"
              >
                <X className="h-3.5 w-3.5 mr-1" /> Reset
              </Button>
            )}

            <div className="flex items-center gap-2 ml-auto pl-2 text-xs text-muted-foreground">
              <span className="hidden md:inline">
                Showing <strong className="text-foreground tabular-nums">{filteredCustomers.length}</strong> /{' '}
                <strong className="text-foreground tabular-nums">{customers.length}</strong>
              </span>
              {amountFilter !== 'all' && (
                <span className="hidden md:inline text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-md font-bold uppercase tracking-wider">
                  {amountFilter === 'has_due' ? 'Active Due > 0' : amountFilter.toUpperCase()}
                </span>
              )}
              <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors",
                    viewMode === 'cards'
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="Cards View"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors",
                    viewMode === 'list'
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  title="List View"
                >
                  <List className="h-3.5 w-3.5" />
                  <span>List</span>
                </button>
              </div>
            </div>
          </div>

          {amountFilter === 'custom' && (
            <div className="flex items-center gap-3 bg-muted/40 p-2.5 rounded-lg border border-border text-xs font-bold">
              <Filter className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Custom Credit Amount:</span>
              <Input
                type="number"
                placeholder="Min MVR..."
                value={customMinAmount}
                onChange={(e) => setCustomMinAmount(e.target.value)}
                className="w-32 h-8 rounded-lg text-xs font-mono"
              />
              <span>to</span>
              <Input
                type="number"
                placeholder="Max MVR..."
                value={customMaxAmount}
                onChange={(e) => setCustomMaxAmount(e.target.value)}
                className="w-32 h-8 rounded-lg text-xs font-mono"
              />
            </div>
          )}
        </div>
      </div>

      {/* Customers List */}
      <ScrollArea className="flex-1 custom-scrollbar">
        {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 pb-8" dir="ltr">
          {filteredCustomers.slice(0, visibleCount).map((customer) => {
            const due = Number(customer.outstanding_balance || 0);
            const limit = Number(customer.credit_limit || 0);
            const usagePct = limit > 0 ? Math.round((due / limit) * 100) : 0;
            const isOverLimit = limit > 0 && due > limit;
            const isNearLimit = limit > 0 && due >= limit * 0.9;
            const isRevealed = revealedTotals.has(customer.id);
            const lastSettlement =
              customer.settlement_history && customer.settlement_history.length > 0
                ? customer.settlement_history[customer.settlement_history.length - 1]
                : null;
            const initials = (customer.name_en || customer.name_dv || 'C')
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join('')
              .toUpperCase();
            const meta = debtMeta.get(customer.id);
            const oldestDays = meta ? meta.oldestDays : null;
            const invoiceCount = meta ? meta.count : 0;
            const sev =
              due <= 0
                ? { border: 'border-l-emerald-500', chip: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', label: 'Settled' }
                : oldestDays === null || oldestDays <= 14
                  ? { border: 'border-l-blue-500', chip: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', label: 'Current' }
                  : oldestDays <= 30
                    ? { border: 'border-l-amber-500', chip: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', label: 'Aging' }
                    : oldestDays <= 60
                      ? { border: 'border-l-orange-500', chip: 'bg-orange-500/10 text-orange-600 dark:text-orange-400', label: 'Overdue' }
                      : { border: 'border-l-red-500', chip: 'bg-red-500/10 text-red-600 dark:text-red-400', label: 'Critical' };

            return (
              <Card
                key={customer.id}
                className={cn(
                  "bg-card border border-border border-l-4 rounded-xl overflow-hidden group transition-colors hover:border-primary/40 flex flex-col shadow-none",
                  sev.border
                )}
              >
                <CardContent className="p-4 flex flex-col gap-3.5">
                  {/* Header: avatar, name, phone, utilities */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={cn(
                          "w-11 h-11 rounded-lg flex items-center justify-center font-black text-sm shrink-0",
                          sev.chip
                        )}
                      >
                        {initials || <User className="h-5 w-5" />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] font-bold text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md uppercase tracking-wider shrink-0">
                            #{customer.code}
                          </span>
                          <span className={cn("text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md", sev.chip)}>
                            {sev.label}
                          </span>
                          {isNearLimit && (
                            <Badge className="bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-[10px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wider flex items-center gap-1">
                              <AlertCircle className="h-3 w-3" />
                              {usagePct}% LIMIT
                            </Badge>
                          )}
                        </div>
                        <h3 className="text-base font-black text-foreground leading-snug truncate mt-1" title={customer.name_en || customer.name_dv}>
                          {customer.name_en || customer.name_dv}
                        </h3>
                        {customer.name_dv && (
                          <p className="text-xs font-medium text-muted-foreground truncate font-faruma" dir="rtl">
                            {customer.name_dv}
                          </p>
                        )}
                        {customer.phone && (
                          <p className="text-[11px] font-mono text-muted-foreground tabular-nums mt-0.5">📞 {customer.phone}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenPdfPreview(customer);
                        }}
                        className="h-8 w-8 rounded-lg bg-amber-500/10 hover:bg-amber-500 hover:text-white transition-all text-amber-600 dark:text-amber-400"
                        title="View & Download Customer Outstanding PDF (ޕީޑީއެފް ސްޓޭޓްމަންޓް)"
                      >
                        <FileText className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePrintCustomerTotal(customer);
                        }}
                        className="h-8 w-8 rounded-lg bg-muted hover:bg-primary hover:text-primary-foreground transition-all text-muted-foreground"
                        title="Print Customer Total Slip (ކަސްޓަމަރުގެ ދަރަނި ސްލިޕް ޕްރިންޓްކުރައްވާ)"
                      >
                        <Printer className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Huge due amount + limit */}
                  <div
                    onClick={() => toggleTotalReveal(customer.id)}
                    className="cursor-pointer select-none rounded-lg bg-muted/40 border border-border p-3.5 hover:bg-muted/60 transition-colors"
                    title={isRevealed ? "Click to hide balance" : "Click to reveal balance"}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <span>TOTAL DUE</span>
                        {isRevealed ? (
                          <EyeOff className="h-3 w-3 text-muted-foreground/70" />
                        ) : (
                          <Eye className="h-3 w-3 text-muted-foreground/70" />
                        )}
                      </span>
                      <span className={cn(
                        "text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-md",
                        isOverLimit
                          ? "bg-red-500/10 text-red-600 dark:text-red-400"
                          : usagePct >= 75
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            : "bg-muted text-muted-foreground"
                      )}>
                        {usagePct}% Used
                      </span>
                    </div>
                    <span
                      className={cn(
                        "block text-3xl font-black tabular-nums tracking-tight transition-all duration-200 leading-tight",
                        isOverLimit ? "text-red-600 dark:text-red-400" : due > 0 ? "text-foreground" : "text-emerald-600 dark:text-emerald-400",
                        !isRevealed && "blur-md select-none"
                      )}
                    >
                      <span className="text-sm font-bold text-muted-foreground mr-1.5">{settings.shop.currency}</span>
                      {due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <div className="mt-2.5 space-y-1.5">
                      <Progress
                        value={Math.min(100, (due / (limit || 1)) * 100)}
                        className="h-1.5 bg-background rounded-full"
                      />
                      <div className="text-[11px] font-medium text-muted-foreground">
                        Credit Limit: <strong className="font-mono tabular-nums text-foreground">{settings.shop.currency} {limit.toFixed(0)}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Mini stats row */}
                  <div className="grid grid-cols-3 divide-x divide-border border border-border rounded-lg overflow-hidden text-center">
                    <div className="py-2 px-1">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Invoices</p>
                      <p className="text-sm font-black tabular-nums text-foreground">{invoiceCount}</p>
                    </div>
                    <div className="py-2 px-1">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Oldest</p>
                      <p className="text-sm font-black tabular-nums text-foreground">
                        {oldestDays === null ? '—' : `${oldestDays}d`}
                      </p>
                    </div>
                    <div className="py-2 px-1">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Last Paid</p>
                      <p className="text-[11px] font-bold tabular-nums text-foreground leading-[1.9]">
                        {lastSettlement ? formatDate(lastSettlement.date) : '—'}
                      </p>
                    </div>
                  </div>

                  {/* Action row */}
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      onClick={() => handleSettlePaymentClick(customer)}
                      className="col-span-3 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-black h-10 rounded-lg transition-all uppercase px-2 gap-1.5"
                    >
                      <DollarSign className="h-4 w-4 shrink-0" />
                      <span>Settle</span>
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleViewSettlementHistory(customer)}
                      className="col-span-1 bg-card hover:bg-muted text-foreground text-xs font-bold h-9 rounded-lg border-border transition-all uppercase px-2"
                    >
                      History
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleViewCreditPurchases(customer)}
                      className="col-span-2 bg-card hover:bg-muted text-foreground text-xs font-bold h-9 rounded-lg border-border transition-all uppercase px-2 gap-1.5"
                    >
                      <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                      <span>Details</span>
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border">
                    <Button
                      type="button"
                      onClick={() => handleOpenPdfPreview(customer)}
                      className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/25 text-[11px] font-bold h-9 rounded-lg transition-all gap-1.5 flex items-center justify-center px-2 active:scale-95"
                      title="View & Download PDF Statement (ޕީޑީއެފް ސްޓޭޓްމަންޓް)"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">PDF</span>
                    </Button>

                    <Button
                      type="button"
                      onClick={() => handleSendCustomerTelegram(customer)}
                      disabled={isSendingTelegram === customer.id}
                      className="bg-[#229ED9]/10 hover:bg-[#229ED9]/20 text-[#229ED9] border border-[#229ED9]/25 text-[11px] font-bold h-9 rounded-lg transition-all gap-1.5 flex items-center justify-center px-2 active:scale-95"
                      title={customer.telegram_chat_id ? 'Send Statement via Telegram' : 'Link Telegram to Send Statement'}
                    >
                      {isSendingTelegram === customer.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      ) : (
                        <TelegramIcon className="h-3.5 w-3.5 fill-current shrink-0" />
                      )}
                      <span className="truncate">{customer.telegram_chat_id ? 'Telegram' : 'Link TG'}</span>
                    </Button>

                    <Button
                      type="button"
                      onClick={() => handleShareCustomerViber(customer)}
                      className="bg-[#7360F2]/10 hover:bg-[#7360F2]/20 text-[#7360F2] border border-[#7360F2]/25 text-[11px] font-bold h-9 rounded-lg transition-all gap-1.5 flex items-center justify-center px-2 active:scale-95"
                      title="Send Statement via Viber (ވައިބަރ)"
                    >
                      <ViberIcon className="h-3.5 w-3.5 fill-current shrink-0" />
                      <span className="truncate">Viber</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden divide-y divide-border mb-8" dir="ltr">
          {filteredCustomers.slice(0, visibleCount).map((customer) => {
            const due = Number(customer.outstanding_balance || 0);
            const limit = Number(customer.credit_limit || 0);
            const usagePct = limit > 0 ? Math.round((due / limit) * 100) : 0;
            const isOverLimit = limit > 0 && due > limit;
            const isNearLimit = limit > 0 && due >= limit * 0.9;
            const isRevealed = revealedTotals.has(customer.id);
            const initials = (customer.name_en || customer.name_dv || 'C')
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join('')
              .toUpperCase();
            const meta = debtMeta.get(customer.id);
            const oldestDays = meta ? meta.oldestDays : null;
            const invoiceCount = meta ? meta.count : 0;
            const sev =
              due <= 0
                ? { border: 'border-l-emerald-500', chip: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', label: 'Settled' }
                : oldestDays === null || oldestDays <= 14
                  ? { border: 'border-l-blue-500', chip: 'bg-blue-500/10 text-blue-600 dark:text-blue-400', label: 'Current' }
                  : oldestDays <= 30
                    ? { border: 'border-l-amber-500', chip: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', label: 'Aging' }
                    : oldestDays <= 60
                      ? { border: 'border-l-orange-500', chip: 'bg-orange-500/10 text-orange-600 dark:text-orange-400', label: 'Overdue' }
                      : { border: 'border-l-red-500', chip: 'bg-red-500/10 text-red-600 dark:text-red-400', label: 'Critical' };

            return (
              <div
                key={customer.id}
                className={cn(
                  "flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 border-l-4 hover:bg-muted/40 transition-colors",
                  sev.border
                )}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center font-black text-xs shrink-0", sev.chip)}>
                    {initials || <User className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[10px] font-bold text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md uppercase tracking-wider shrink-0">
                        #{customer.code}
                      </span>
                      <span className={cn("text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md", sev.chip)}>
                        {sev.label}
                      </span>
                      {isNearLimit && (
                        <Badge className="bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-[10px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wider flex items-center gap-1">
                          <AlertCircle className="h-3 w-3" />
                          {usagePct}% LIMIT
                        </Badge>
                      )}
                      <span className="text-[11px] text-muted-foreground font-medium ml-1">
                        {invoiceCount} inv{oldestDays !== null ? ` • ${oldestDays}d` : ''}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 flex-wrap mt-0.5">
                      <span className="text-sm font-black text-foreground truncate">{customer.name_en || customer.name_dv}</span>
                      {customer.name_dv && (
                        <span className="text-xs text-muted-foreground font-faruma truncate" dir="rtl">{customer.name_dv}</span>
                      )}
                      {customer.phone && (
                        <span className="text-[11px] font-mono text-muted-foreground tabular-nums">📞 {customer.phone}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                  <div
                    onClick={() => toggleTotalReveal(customer.id)}
                    className="cursor-pointer select-none px-3 py-1.5 rounded-lg bg-muted/40 border border-border hover:bg-muted/60 transition-colors min-w-[145px]"
                    title={isRevealed ? "Click to hide balance" : "Click to reveal balance"}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      <span>Due</span>
                      {isRevealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    </div>
                    <div
                      className={cn(
                        "text-base font-black tabular-nums tracking-tight",
                        isOverLimit ? "text-red-600 dark:text-red-400" : due > 0 ? "text-foreground" : "text-emerald-600 dark:text-emerald-400",
                        !isRevealed && "blur-sm select-none"
                      )}
                    >
                      {settings.shop.currency} {due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      Limit: {settings.shop.currency} {limit.toFixed(0)} ({usagePct}%)
                    </div>
                  </div>

                  <div className="flex items-center flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      onClick={() => handleSettlePaymentClick(customer)}
                      className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-black h-8 rounded-lg uppercase px-2.5 gap-1"
                    >
                      <DollarSign className="h-3.5 w-3.5" />
                      <span>Settle</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleViewSettlementHistory(customer)}
                      className="bg-card hover:bg-muted text-foreground text-xs font-bold h-8 rounded-lg border-border uppercase px-2.5"
                    >
                      History
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleViewCreditPurchases(customer)}
                      className="bg-card hover:bg-muted text-foreground text-xs font-bold h-8 rounded-lg border-border uppercase px-2.5 gap-1"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>Details</span>
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => handleOpenPdfPreview(customer)}
                      className="h-8 w-8 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400"
                      title="PDF Statement"
                    >
                      <FileText className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => handlePrintCustomerTotal(customer)}
                      className="h-8 w-8 rounded-lg bg-muted hover:bg-primary hover:text-primary-foreground text-muted-foreground"
                      title="Print Total Slip"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => handleSendCustomerTelegram(customer)}
                      disabled={isSendingTelegram === customer.id}
                      className="h-8 w-8 rounded-lg bg-[#229ED9]/10 hover:bg-[#229ED9]/20 text-[#229ED9]"
                      title={customer.telegram_chat_id ? 'Send via Telegram' : 'Link Telegram'}
                    >
                      {isSendingTelegram === customer.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <TelegramIcon className="h-3.5 w-3.5 fill-current" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => handleShareCustomerViber(customer)}
                      className="h-8 w-8 rounded-lg bg-[#7360F2]/10 hover:bg-[#7360F2]/20 text-[#7360F2]"
                      title="Send via Viber"
                    >
                      <ViberIcon className="h-3.5 w-3.5 fill-current" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}
        {filteredCustomers.length > visibleCount && (
          <div className="flex justify-center pb-8">
            <Button
              variant="outline"
              onClick={() => setVisibleCount(prev => prev + 36)}
              className="rounded-xl px-8 h-11 font-bold text-xs uppercase tracking-widest border-border hover:bg-muted"
            >
              Load More Customers ({filteredCustomers.length - visibleCount} remaining)
            </Button>
          </div>
        )}
      </ScrollArea>

      {/* Dialogs updated with Solid Pro styling (Settle Payment, Settlement History, Credit Purchases) */}
      <Dialog open={isSettlePaymentDialogOpen} onOpenChange={setIsSettlePaymentDialogOpen}>
        <DialogContent className="sm:max-w-[32rem] 2xl:max-w-[38rem] w-[calc(100vw-2rem)] font-faruma bg-card border-white/20 dark:border-white/10 text-foreground p-6 sm:p-7 shadow-2xl rounded-xl overflow-hidden box-border [&>button]:left-4 [&>button]:right-auto" dir="rtl">
          <DialogHeader className="text-right pb-3 border-b border-white/10 dark:border-white/5">
            <div className="flex items-start justify-between gap-3 pl-8">
              <Badge variant="outline" className="bg-primary/15 text-primary border-primary/30 text-[11px] font-mono font-bold mt-1 rounded-xl px-2.5 py-0.5">
                {selectedCustomerForAction?.code}
              </Badge>
              <div className="text-right flex-1 min-w-0">
                <DialogTitle className="text-xl font-black text-foreground flex items-center justify-end gap-2">
                  <span>{t('settle_payment')}</span>
                  <DollarSign className="h-5 w-5 text-emerald-500 shrink-0" />
                </DialogTitle>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider mt-0.5 truncate">
                  {selectedCustomerForAction?.name_dv} ({selectedCustomerForAction?.name_en})
                </p>
              </div>
            </div>
          </DialogHeader>

          <div className="py-3 space-y-4 text-right">
            {/* Balance Overview Cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-right space-y-1">
                <p className="text-[9px] font-black uppercase tracking-wider text-red-600 dark:text-red-400">
                  {renderBoth('current_outstanding')}
                </p>
                <p className="text-xl font-black text-red-600 dark:text-red-400 font-mono">
                  {settings.shop.currency} {(selectedCustomerForAction?.outstanding_balance || 0).toFixed(2)}
                </p>
              </div>

              <div className={cn(
                "p-3.5 rounded-2xl border text-right space-y-1 transition-all",
                currentOutstandingAfterPayment > 0 
                  ? "bg-orange-500/10 border-orange-500/20 text-orange-600 dark:text-orange-400" 
                  : "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
              )}>
                <p className="text-[9px] font-black uppercase tracking-wider">
                  {renderBoth('new_outstanding')}
                </p>
                <p className="text-xl font-black font-mono">
                  {settings.shop.currency} {currentOutstandingAfterPayment.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Payment Input */}
            <div className="space-y-2.5 bg-black/10 dark:bg-white/5 p-4 rounded-2xl border border-white/15 dark:border-white/10">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-bold text-muted-foreground uppercase font-mono">
                  Enter Amount
                </span>
                <Label className="text-right block text-[10px] font-black uppercase text-muted-foreground tracking-widest">
                  {renderBoth('amount_to_pay')}
                </Label>
              </div>

              <div className="relative w-full">
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max={selectedCustomerForAction?.outstanding_balance || undefined}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value === '' ? '' : (parseFloat(e.target.value) || 0))}
                  onFocus={(e) => e.target.select()}
                  dir="ltr"
                  className="text-left h-12 bg-background text-2xl font-black text-foreground font-mono pl-14 pr-4 rounded-2xl w-full"
                  autoFocus
                  placeholder="0.00"
                />
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-black text-primary font-mono">
                  {settings.shop.currency}
                </span>
              </div>

              {/* Quick Preset Buttons */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <Button 
                  type="button"
                  variant="outline" 
                  size="sm" 
                  onClick={() => {
                    const bal = selectedCustomerForAction?.outstanding_balance || 0;
                    setPaymentAmount(Math.round((bal * 0.25) * 100) / 100);
                  }}
                  className="text-[10px] font-black h-8 rounded-xl border-white/20 dark:border-white/10 hover:bg-white/10 font-mono active:scale-95 transition-all"
                >
                  25%
                </Button>
                <Button 
                  type="button"
                  variant="outline" 
                  size="sm" 
                  onClick={() => {
                    const bal = selectedCustomerForAction?.outstanding_balance || 0;
                    setPaymentAmount(Math.round((bal * 0.5) * 100) / 100);
                  }}
                  className="text-[10px] font-black h-8 rounded-xl border-white/20 dark:border-white/10 hover:bg-white/10 font-mono active:scale-95 transition-all"
                >
                  50%
                </Button>
                <Button 
                  type="button"
                  variant="outline" 
                  size="sm" 
                  onClick={() => setPaymentAmount(selectedCustomerForAction?.outstanding_balance || 0)}
                  className="text-[10px] font-black h-8 rounded-xl bg-primary/15 hover:bg-primary/25 text-primary border-primary/30 active:scale-95 transition-all"
                >
                  {renderBoth('pay_all_outstanding')}
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter className="flex sm:flex-row flex-row-reverse gap-2.5 pt-4 border-t border-white/10 dark:border-white/5 space-x-0 sm:space-x-0 w-full">
            <Button 
              onClick={processSettlement} 
              disabled={!paymentAmount || paymentAmount <= 0} 
              className="flex-1 h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-black text-xs uppercase rounded-2xl shadow-lg shadow-primary/25 active:scale-[0.98] transition-all"
            >
              {renderBoth('confirm_settlement')}
            </Button>
            <Button 
              variant="outline" 
              onClick={() => setIsSettlePaymentDialogOpen(false)} 
              className="flex-1 h-11 border-white/20 dark:border-white/10 hover:bg-white/10 text-foreground text-xs font-bold rounded-2xl active:scale-[0.98] transition-all"
            >
              {renderBoth('cancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Settlement History Dialog */}
      <Dialog open={isSettlementHistoryDialogOpen} onOpenChange={setIsSettlementHistoryDialogOpen}>
        <DialogContent className="sm:max-w-[36rem] 2xl:max-w-[42rem] w-[calc(100vw-2rem)] font-faruma bg-card border-white/20 dark:border-white/10 text-foreground p-6 sm:p-7 shadow-2xl rounded-xl overflow-hidden box-border [&>button]:left-4 [&>button]:right-auto" dir="rtl">
          <DialogHeader className="text-right pb-3 border-b border-white/10 dark:border-white/5">
            <div className="pl-8">
              <DialogTitle className="text-xl font-black flex items-center justify-end gap-2">
                <span>{renderBoth('settlement_history')}</span>
                <History className="h-5 w-5 text-primary shrink-0" />
              </DialogTitle>
              <DialogDescription className="text-right text-muted-foreground text-xs mt-0.5">
                {selectedCustomerForAction?.name_dv} ({selectedCustomerForAction?.name_en})
              </DialogDescription>
            </div>
          </DialogHeader>
          <ScrollArea className="h-[400px] mt-4 pr-2 custom-scrollbar">
            <div className="space-y-3">
              {selectedCustomerForAction?.settlement_history && selectedCustomerForAction.settlement_history.length > 0 ? (
                [...selectedCustomerForAction.settlement_history]
                  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                  .map((settlement, idx) => (
                  <div key={settlement.id || idx} className="p-4 rounded-2xl bg-card border border-white/20 dark:border-white/10 text-right relative overflow-hidden group">
                    <div className="flex justify-between items-center mb-2">
                       <span className="text-[10px] font-mono text-muted-foreground/80">{formatDate(settlement.date)} {formatTime(settlement.date)}</span>
                       <span className="text-sm font-black text-green-500 font-mono">+{settings.shop.currency} {settlement.amount_paid.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground font-mono">
                       <span>NEW: {settlement.new_outstanding.toFixed(2)}</span>
                       <span>PREV: {settlement.previous_outstanding.toFixed(2)}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center h-40 opacity-30">
                  <Clock className="h-10 w-10 mb-2" />
                  <p className="font-black uppercase tracking-widest">{renderBothString('no_settlement_history')}</p>
                </div>
              )}
            </div>
          </ScrollArea>
          <DialogFooter className="pt-4 border-t border-white/10 dark:border-white/5">
            <Button onClick={() => setIsSettlementHistoryDialogOpen(false)} className="w-full h-11 rounded-2xl border-white/20 dark:border-white/10 hover:bg-white/10 text-foreground font-bold active:scale-[0.98] transition-all" variant="outline">
              {renderBoth('close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Credit Purchases (Details) Dialog */}
      <Dialog open={isCreditPurchasesDialogOpen} onOpenChange={setIsCreditPurchasesDialogOpen}>
        <DialogContent className="sm:max-w-[42rem] 2xl:max-w-[50rem] w-[calc(100vw-2rem)] font-faruma bg-card border-white/20 dark:border-white/10 text-foreground p-6 sm:p-7 shadow-2xl rounded-xl overflow-hidden box-border [&>button]:left-4 [&>button]:right-auto" dir="rtl">
          <DialogHeader className="text-right pb-3 border-b border-white/10 dark:border-white/5">
            <div className="pl-8">
              <DialogTitle className="text-xl font-black flex items-center justify-end gap-2">
                <span>{renderBoth('credit_purchases')}</span>
                <ShoppingBag className="h-5 w-5 text-orange-500 shrink-0" />
              </DialogTitle>
              <DialogDescription className="text-right text-muted-foreground text-xs mt-0.5">
                {selectedCustomerForAction?.name_dv} ({selectedCustomerForAction?.name_en})
              </DialogDescription>
            </div>
          </DialogHeader>
          <ScrollArea className="h-[450px] mt-4 pr-3 custom-scrollbar">
            <div className="space-y-3">
              {selectedCustomerCreditSales.length > 0 ? (
                [...selectedCustomerCreditSales]
                  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                  .map((sale) => {
                  const splitEntry = sale.splitDetails?.find((d: any) => d.customerId === selectedCustomerForAction?.id && d.method?.toLowerCase() === 'credit');
                  const isSplit = !!splitEntry;
                  const displayAmount = isSplit ? splitEntry.amount : sale.grandTotal;

                  return (
                    <div key={sale.id} className="p-4 rounded-2xl bg-card border border-white/20 dark:border-white/10 text-right relative overflow-hidden group">
                      {isSplit && (
                        <div className="absolute top-0 left-0 bg-blue-500/20 text-blue-500 text-[8px] font-black px-3 py-1 rounded-br-xl uppercase tracking-widest z-10">
                          Split Bill
                        </div>
                      )}
                      <div className="flex justify-between items-center mb-3">
                         <div className="flex items-center gap-1.5">
                           <Badge variant="outline" className="border-orange-500/30 text-orange-500 text-[8px] font-black rounded-lg">{sale.invoiceNumber || sale.id}</Badge>
                           <Button variant="ghost" size="icon" title="Edit Credit Sale" className="h-6 w-6 text-muted-foreground hover:text-foreground hover:bg-white/10 rounded-full" onClick={(e) => { e.stopPropagation(); handleEditSale(sale); }}>
                             <Edit className="h-3 w-3" />
                           </Button>
                           <Button
                             variant="ghost"
                             size="icon"
                             title="Delete Credit Sale"
                             className="h-6 w-6 text-red-500/70 hover:text-red-500 hover:bg-red-500/10 rounded-full"
                             onClick={async (e) => {
                               e.stopPropagation();
                               if (window.confirm(`Delete credit invoice ${sale.invoiceNumber || sale.id} (${settings.shop.currency} ${displayAmount.toFixed(2)})?`)) {
                                 await deleteSale(sale.id);
                               }
                             }}
                           >
                             <Trash2 className="h-3 w-3" />
                           </Button>
                         </div>
                         <span className="text-[10px] font-mono text-muted-foreground">{formatDate(sale.date)} {formatTime(sale.date)}</span>
                      </div>
                      <div className="space-y-2 mb-3">
                        {sale.items.map((item: any, i: number) => (
                          <div key={i} className="flex justify-between items-center text-xs">
                            <span className="text-muted-foreground font-mono">{item.qty} x {item.price.toFixed(2)}</span>
                            <span className="font-bold">{item.name_dv}</span>
                          </div>
                        ))}
                      </div>
                      <div className="pt-3 border-t border-white/10 dark:border-white/5 flex justify-between items-center">
                         <span className="text-sm font-black text-foreground font-mono">{settings.shop.currency} {displayAmount.toFixed(2)}</span>
                         <span className="text-[10px] font-black text-muted-foreground/70 uppercase">
                           {isSplit ? 'Your Portion' : 'Total Invoice'}
                         </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="flex flex-col items-center justify-center h-40 opacity-30">
                  <FileText className="h-10 w-10 mb-2" />
                  <p className="font-black uppercase tracking-widest">No credit purchases found</p>
                </div>
              )}
            </div>
          </ScrollArea>
          <DialogFooter className="pt-4 border-t border-white/10 dark:border-white/5 flex gap-2">
            {selectedCustomerForAction && (
              <Button
                type="button"
                onClick={() => {
                  setIsCreditPurchasesDialogOpen(false);
                  handleOpenPdfPreview(selectedCustomerForAction);
                }}
                className="flex-1 h-11 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs gap-2 active:scale-[0.98] transition-all"
              >
                <FileText className="h-4 w-4" />
                <span>View & Download PDF</span>
              </Button>
            )}
            <Button onClick={() => setIsCreditPurchasesDialogOpen(false)} variant="outline" className="flex-1 h-11 rounded-2xl border-white/20 dark:border-white/10 hover:bg-white/10 text-foreground font-bold active:scale-[0.98] transition-all">
              {renderBoth('close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Customer Outstanding PDF Preview & Download Dialog */}
      <Dialog
        open={isPdfPreviewOpen}
        onOpenChange={(open) => {
          setIsPdfPreviewOpen(open);
          if (!open && pdfPreviewUrl) {
            URL.revokeObjectURL(pdfPreviewUrl);
            setPdfPreviewUrl(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[56rem] 2xl:max-w-[66rem] w-[calc(100vw-2rem)] max-h-[92vh] flex flex-col font-faruma bg-card border-white/20 dark:border-white/10 text-foreground p-5 sm:p-6 shadow-2xl rounded-xl overflow-hidden box-border [&>button]:left-4 [&>button]:right-auto" dir="rtl">
          <DialogHeader className="text-right pb-3 border-b border-white/10 dark:border-white/5">
            <div className="flex flex-wrap items-center justify-between gap-3 pl-8">
              <div className="flex items-center gap-2">
                <div className="bg-muted/80 p-1 rounded-xl border border-border flex items-center gap-1" dir="ltr">
                  <Button
                    type="button"
                    size="sm"
                    variant={pdfPreviewMode === 'statement' ? 'default' : 'ghost'}
                    onClick={() => setPdfPreviewMode('statement')}
                    className="h-8 px-3 rounded-lg text-xs font-black gap-1.5"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Statement View</span>
                  </Button>
                  {pdfPreviewUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant={pdfPreviewMode === 'pdf' ? 'default' : 'ghost'}
                      onClick={() => setPdfPreviewMode('pdf')}
                      className="h-8 px-3 rounded-lg text-xs font-black gap-1.5"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>PDF Viewer</span>
                    </Button>
                  )}
                </div>
                {pdfPreviewCustomer && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleDownloadPdfReport(pdfPreviewCustomer)}
                    className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs gap-1.5 shadow-md shadow-amber-500/20"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download PDF</span>
                  </Button>
                )}
              </div>

              <div className="text-right">
                <DialogTitle className="text-xl font-black flex items-center justify-end gap-2">
                  <span>Customer Outstanding PDF Preview (ޕީޑީއެފް ސްޓޭޓްމަންޓް)</span>
                  <FileText className="h-5 w-5 text-amber-500 shrink-0" />
                </DialogTitle>
                <DialogDescription className="text-right text-muted-foreground text-xs mt-0.5">
                  {pdfPreviewCustomer?.name_dv} ({pdfPreviewCustomer?.name_en}) — #{pdfPreviewCustomer?.code}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {pdfPreviewCustomer && (() => {
            const { itemRows, totalQty, outstandingBalance } = getCustomerStatementData(pdfPreviewCustomer);
            const currency = settings.shop.currency || 'MVR';

            return (
              <>
                <div className="flex-1 overflow-y-auto my-3 pr-1 custom-scrollbar" dir="ltr">
                  {pdfPreviewMode === 'pdf' && pdfPreviewUrl ? (
                    <iframe
                      src={pdfPreviewUrl}
                      title="Customer Outstanding PDF Preview"
                      className="w-full h-[62vh] rounded-2xl border border-border bg-white"
                    />
                  ) : (
                    <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-inner p-6 sm:p-8 mx-auto max-w-4xl">
                      {/* Document Header */}
                      <div className="text-center border-b-2 border-slate-200 pb-4 mb-5">
                        {settings.reports?.showLogo && settings.shop.logo && (
                          <img
                            src={settings.shop.logo}
                            alt="Shop Logo"
                            className="max-h-14 mx-auto mb-2 object-contain"
                          />
                        )}
                        <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">
                          {settings.shop.shopName}
                        </h2>
                        {(settings.shop.shopAddress || settings.shop.shopPhone) && (
                          <p className="text-xs text-slate-500 mt-1">
                            {settings.shop.shopAddress}
                            {settings.shop.shopPhone ? ` • Tel: ${settings.shop.shopPhone}` : ''}
                            {settings.shop.shopEmail ? ` • ${settings.shop.shopEmail}` : ''}
                          </p>
                        )}
                        <div className="mt-3 inline-block bg-blue-50 text-blue-700 border border-blue-200 px-4 py-1 rounded-lg text-xs font-black tracking-wider uppercase">
                          Customer Outstanding Statement
                        </div>
                      </div>

                      {/* Customer & Balance Summary Banner */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 mb-5 text-xs">
                        <div className="space-y-1 text-left">
                          <div>
                            <span className="text-slate-500 font-semibold">Customer Name: </span>
                            <span className="font-black text-slate-900">
                              {pdfPreviewCustomer.name_en || pdfPreviewCustomer.name_dv}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 font-semibold">Customer Code: </span>
                            <span className="font-mono font-bold text-slate-800">#{pdfPreviewCustomer.code}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 font-semibold">Phone: </span>
                            <span className="font-mono text-slate-800">{pdfPreviewCustomer.phone || '-'}</span>
                          </div>
                        </div>

                        <div className="space-y-1 text-left sm:text-right">
                          <div>
                            <span className="text-slate-500 font-semibold">Statement Date: </span>
                            <span className="font-mono text-slate-800">
                              {formatDate(new Date())} {formatTime(new Date())}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 font-semibold">Unsettled Items: </span>
                            <span className="font-mono font-bold text-slate-900">
                              {totalQty}
                            </span>
                          </div>
                          <div className="pt-1">
                            <span className="text-red-600 font-black uppercase">Total Outstanding: </span>
                            <span className="font-mono text-sm font-black text-red-600">
                              {currency} {outstandingBalance.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Unsettled Items Table */}
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-blue-600 text-white uppercase text-[10px] tracking-wider">
                              <th className="py-2.5 px-2 text-center w-9">#</th>
                              <th className="py-2.5 px-3 text-left">Date & Time</th>
                              <th className="py-2.5 px-3 text-left">Invoice #</th>
                              <th className="py-2.5 px-3 text-left">Unsettled Item</th>
                              <th className="py-2.5 px-2 text-center">Qty</th>
                              <th className="py-2.5 px-3 text-right">Price</th>
                              <th className="py-2.5 px-3 text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {itemRows.length > 0 ? (
                              itemRows.map((row, idx) => (
                                <tr key={`${row.saleId}-${idx}`} className="hover:bg-slate-50">
                                  <td className="py-2 px-2 text-center text-slate-500 font-mono">{idx + 1}</td>
                                  <td className="py-2 px-3 whitespace-nowrap font-mono text-[11px] text-slate-700">
                                    <div>{row.formattedDate}</div>
                                    {row.formattedTime && (
                                      <div className="text-[10px] text-slate-400">{row.formattedTime}</div>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                                    {row.invoiceNumber}
                                    {row.isSplit && (
                                      <span className="ml-1 text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">
                                        SPLIT
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3">
                                    <div className="font-bold text-slate-900">
                                      {row.nameEn}
                                      {row.unit}{' '}
                                      {row.itemCode !== '-' ? (
                                        <span className="text-[10px] font-normal text-slate-400">[{row.itemCode}]</span>
                                      ) : null}
                                    </div>
                                  </td>
                                  <td className="py-2 px-2 text-center font-mono font-bold text-slate-800">
                                    {row.qty}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                                    {currency} {row.price.toFixed(2)}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                    {currency} {row.lineTotal.toFixed(2)}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={7} className="py-10 text-center text-slate-400 italic">
                                  No unsettled credit items found for this customer.
                                </td>
                              </tr>
                            )}
                          </tbody>
                          <tfoot>
                            <tr className="bg-red-50 font-black text-red-700 border-t-2 border-red-500 text-sm">
                              <td colSpan={4} className="py-3 px-3 text-right uppercase">
                                Total Outstanding:
                              </td>
                              <td className="py-3 px-2 text-center font-mono">{totalQty}</td>
                              <td></td>
                              <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                                {currency} {outstandingBalance.toFixed(2)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>

                      {settings.reports?.customerOutstandingFooter && (
                        <p className="text-[11px] text-center text-slate-400 italic mt-5">
                          {settings.reports.customerOutstandingFooter}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <DialogFooter className="pt-3 border-t border-white/10 dark:border-white/5 flex flex-wrap gap-2 justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsPdfPreviewOpen(false)}
                    className="h-11 px-6 rounded-2xl border-white/20 dark:border-white/10 hover:bg-white/10 text-foreground font-bold"
                  >
                    Close
                  </Button>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handlePrintA4CustomerStatement(pdfPreviewCustomer)}
                      className="h-11 px-5 rounded-2xl border-border hover:bg-muted font-black text-xs gap-2"
                    >
                      <Printer className="h-4 w-4" />
                      <span>Print A4 Statement</span>
                    </Button>
                    <Button
                      type="button"
                      onClick={() => handleDownloadPdfReport(pdfPreviewCustomer)}
                      className="h-11 px-6 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs gap-2 shadow-lg shadow-amber-500/25"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download PDF File (ޑައުންލޯޑް ޕީޑީއެފް)</span>
                    </Button>
                  </div>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <TransferSlipsDialog
        open={isTransferSlipsDialogOpen}
        onOpenChange={setIsTransferSlipsDialogOpen}
      />

      {editingSale && (
        <SaleEditDialog
          isOpen={isEditSaleDialogOpen}
          onClose={() => setIsEditSaleDialogOpen(false)}
          sale={editingSale}
          onSave={handleSaveSaleUpdate}
        />
      )}

      {/* Telegram Connect Dialog */}
      <TelegramConnectDialog
        customer={telegramCustomer}
        isOpen={isTelegramDialogOpen}
        onClose={() => {
          setIsTelegramDialogOpen(false);
          setTelegramCustomer(null);
        }}
      />

      {/* Batch Automated Overdue Reminders Dialog */}
      <Dialog open={isBatchRemindersDialogOpen} onOpenChange={setIsBatchRemindersDialogOpen}>
        <DialogContent className="sm:max-w-[44rem] 2xl:max-w-[52rem] w-[calc(100vw-2rem)] font-faruma bg-card border-white/20 dark:border-white/10 text-foreground p-6 sm:p-7 shadow-2xl rounded-xl overflow-hidden box-border [&>button]:left-4 [&>button]:right-auto max-h-[90vh] flex flex-col" dir="rtl">
          <DialogHeader className="text-right pb-4 border-b border-white/10 dark:border-white/5">
            <div className="flex items-center justify-between pl-8">
              <Badge className="bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 text-xs font-mono font-bold rounded-xl px-2.5 py-1">
                {linkedCustomersWithDue.length} Connected
              </Badge>
              <div className="text-right">
                <DialogTitle className="text-xl font-black text-foreground flex items-center justify-end gap-2">
                  <span>Automated Tab Overdue Reminders</span>
                  <BellRing className="h-5 w-5 text-emerald-500" />
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Send polite, automated Telegram reminders with instant [ 📤 Send Transfer Slip ] buttons.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-4 space-y-4 text-right custom-scrollbar">
            {/* Summary Banner */}
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
              <div className="text-left">
                <p className="text-[10px] uppercase font-black tracking-wider text-muted-foreground">Selected Total Due</p>
                <p className="text-xl font-black text-emerald-500 font-mono">
                  {settings.shop.currency} {linkedCustomersWithDue
                    .filter(c => selectedCustomerIdsForReminder.includes(c.id))
                    .reduce((sum, c) => sum + (c.outstanding_balance || 0), 0)
                    .toFixed(2)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-black text-foreground">
                  {selectedCustomerIdsForReminder.length} of {linkedCustomersWithDue.length} Customers Selected
                </p>
                <div className="flex gap-2 mt-1 justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedCustomerIdsForReminder(linkedCustomersWithDue.map(c => c.id))}
                    className="text-[11px] font-bold text-emerald-500 hover:underline"
                  >
                    Select All
                  </button>
                  <span className="text-muted-foreground/40">•</span>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomerIdsForReminder([])}
                    className="text-[11px] font-bold text-muted-foreground hover:underline"
                  >
                    Deselect All
                  </button>
                </div>
              </div>
            </div>

            {/* Customer Selection List */}
            <div className="space-y-2">
              <Label className="text-xs font-black text-muted-foreground uppercase tracking-wider block text-right">
                Select Recipients:
              </Label>
              <div className="max-h-[220px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {linkedCustomersWithDue.length === 0 ? (
                  <div className="p-6 text-center text-muted-foreground text-xs font-bold bg-white/5 rounded-2xl border border-dashed border-white/10">
                    No customers with outstanding balances are currently linked to Telegram.
                  </div>
                ) : (
                  linkedCustomersWithDue.map(c => {
                    const isSelected = selectedCustomerIdsForReminder.includes(c.id);
                    const isThreshold = c.credit_limit > 0 && c.outstanding_balance >= c.credit_limit * 0.9;
                    const pct = c.credit_limit > 0 ? Math.round((c.outstanding_balance / c.credit_limit) * 100) : 0;
                    return (
                      <div
                        key={c.id}
                        onClick={() => {
                          setSelectedCustomerIdsForReminder(prev =>
                            prev.includes(c.id) ? prev.filter(id => id !== c.id) : [...prev, c.id]
                          );
                        }}
                        className={cn(
                          "p-3 rounded-2xl border transition-all duration-200 cursor-pointer flex items-center justify-between gap-3 active:scale-[0.99]",
                          isSelected ? "bg-card bg-emerald-500/10 border-emerald-500/30" : "bg-card border-white/15 dark:border-white/10 hover:bg-white/10"
                        )}
                      >
                        <div className="text-left font-mono">
                          <p className="text-sm font-black text-red-500">
                            {settings.shop.currency} {Number(c.outstanding_balance || 0).toFixed(2)}
                          </p>
                          {isThreshold && (
                            <Badge className="bg-red-500/15 text-red-500 border-none text-[8px] font-black px-1.5 py-0 rounded-md">
                              {pct}% LIMIT
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-right">
                          <div>
                            <p className="text-sm font-black text-foreground">{c.name_en || c.name_dv}</p>
                            <p className="text-[10px] font-mono text-muted-foreground">{c.code}</p>
                          </div>
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => {}}
                            className="h-4 w-4"
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Message Preview */}
            <div className="p-4 rounded-2xl bg-black/10 dark:bg-white/5 border border-white/15 dark:border-white/10 text-right space-y-2">
              <div className="flex items-center justify-between text-xs font-black text-muted-foreground pb-2 border-b border-white/10 dark:border-white/5">
                <span className="text-[10px] font-mono text-emerald-500 bg-emerald-500/15 px-2 py-0.5 rounded-lg border border-emerald-500/30">
                  Interactive Telegram Template
                </span>
                <span className="flex items-center gap-1">
                  <MessageSquareQuote className="h-3.5 w-3.5" />
                  Message Draft Preview
                </span>
              </div>
              <div className="text-xs font-mono leading-relaxed text-foreground/80 whitespace-pre-line text-left bg-background/40 p-3 rounded-xl border border-white/10" dir="ltr">
                {`🌙 As-salamu alaykum [Customer Name],

🏪 ${settings.shop.shopName || 'B BACK'} — (Automated Reminder)

This is a gentle automated reminder regarding your store credit tab:
💰 Outstanding Balance: MVR [Amount]

To settle your tab comfortably, you may transfer to our bank account:
🏦 Bank: ${settings.shop.bankName || 'Bank of Maldives (BML)'}
👤 Account Name: ${settings.shop.accountName || settings.shop.shopName || 'B BACK'}
💳 Account Number: ${settings.shop.accountNumber || '7730000442060'}

Once transferred, tap the button below to submit your payment slip directly in this chat!

[ 📤 Send Transfer Slip ]`}
              </div>
            </div>
          </div>

          <DialogFooter className="pt-4 border-t border-white/10 dark:border-white/5 flex gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsBatchRemindersDialogOpen(false)}
              disabled={isSendingBatch}
              className="flex-1 h-12 rounded-2xl border-white/20 dark:border-white/10 hover:bg-white/10 text-foreground font-bold active:scale-[0.98] transition-all"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSendBatchReminders}
              disabled={isSendingBatch || selectedCustomerIdsForReminder.length === 0}
              className="flex-[2] h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs gap-2 shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition-all"
            >
              {isSendingBatch ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending ({batchProgress.sent} / {batchProgress.total})...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Send Reminders ({selectedCustomerIdsForReminder.length})</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CreditOutstanding;