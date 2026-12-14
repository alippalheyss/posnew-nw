"use client";

import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Download, PlusCircle, Receipt, Building2, Calculator, ArrowUpRight, ArrowDownLeft, Landmark, X, ShoppingCart, Archive, Play, Trash2, Save, Package, FileText, Info, TrendingDown, TrendingUp, Smartphone, Pencil, RefreshCw, Search, ArrowUpDown, Filter } from 'lucide-react';
import { useAppContext, Purchase, Vendor, PurchaseItem, Product } from '@/context/AppContext';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Badge } from '@/components/ui/badge';
import { showSuccess, showError } from '@/utils/toast';
import { formatDate, extractDateOnly } from '@/utils/formatters';
import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';

const GSTReports = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { sales, purchases, vendors, settings, setIsPurchaseWindowOpen, deletePurchase, setEditingPurchase, refreshGSTData } = useAppContext();
    const [timeRange, setTimeRange] = usePersistedState<string>('gst_reports_time_range', 'this_month');
    const [purchaseSearch, setPurchaseSearch] = useState('');
    const [vendorFilter, setVendorFilter] = useState<string>('all');
    const [purchaseSortBy, setPurchaseSortBy] = usePersistedState<
        'date_desc' | 'date_asc' | 'total_desc' | 'total_asc' | 'gst_desc' | 'vendor_asc' | 'bill_asc'
    >('gst_reports_purchase_sort', 'date_desc');
    const [purchaseToDelete, setPurchaseToDelete] = useState<Purchase | null>(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    
    const renderBoth = (key: string, options?: any) => (
        <>
            {t(key, options)} ({t(key, { ...options, lng: 'en' })})
        </>
    );

    const handleFocus = (event: React.FocusEvent<HTMLInputElement>) => {
        event.target.select();
    };

    const filterByRange = (dateStr: string) => {
        const pureDateStr = extractDateOnly(dateStr);
        if (!pureDateStr) return false;
        const date = new Date(pureDateStr);
        const now = new Date();
        
        // Use local date parts for comparison to avoid timezone shifts
        const dYear = date.getFullYear();
        const dMonth = date.getMonth();
        const dDay = date.getDate();
        
        const nYear = now.getFullYear();
        const nMonth = now.getMonth();
        const nDay = now.getDate();

        if (timeRange === 'today') return dYear === nYear && dMonth === nMonth && dDay === nDay;
        if (timeRange === 'this_month') return dMonth === nMonth && dYear === nYear;
        if (timeRange === 'this_year') return dYear === nYear;

        if (timeRange.startsWith('q')) {
            const quarter = parseInt(timeRange.substring(1));
            const startMonth = (quarter - 1) * 3;
            const endMonth = startMonth + 2;
            return dYear === nYear && dMonth >= startMonth && dMonth <= endMonth;
        }

        return true;
    };




    const filteredSales = sales.filter(s => filterByRange(s.date));
    const filteredPurchases = purchases.filter(p => filterByRange(p.date));

    const availablePurchaseVendors = useMemo(() => {
        const names = new Set<string>();
        filteredPurchases.forEach(p => {
            const name = (p.vendorName || p.vendor || '').trim();
            if (name) names.add(name);
        });
        return Array.from(names).sort((a, b) => a.localeCompare(b));
    }, [filteredPurchases]);

    const displayedPurchases = useMemo(() => {
        const q = purchaseSearch.trim().toLowerCase();
        const list = filteredPurchases.filter(p => {
            const vendorDisplay = (p.vendorName || p.vendor || '').trim();
            if (vendorFilter !== 'all' && vendorDisplay !== vendorFilter) return false;
            if (!q) return true;
            const matchedVendor = vendors.find(v =>
                (p.vendorId && v.id === p.vendorId) ||
                (v.name_en && p.vendor && v.name_en.trim().toLowerCase() === p.vendor.trim().toLowerCase()) ||
                (v.name_dv && p.vendor && v.name_dv.trim().toLowerCase() === p.vendor.trim().toLowerCase())
            );
            return (
                (p.billNumber || '').toLowerCase().includes(q) ||
                vendorDisplay.toLowerCase().includes(q) ||
                (p.description || '').toLowerCase().includes(q) ||
                (matchedVendor?.tin_number || '').toLowerCase().includes(q)
            );
        });

        return [...list].sort((a, b) => {
            const aTime = new Date(extractDateOnly(a.date) || a.date || 0).getTime();
            const bTime = new Date(extractDateOnly(b.date) || b.date || 0).getTime();
            const aTotal = (a.amount || 0) + (a.gstAmount || 0);
            const bTotal = (b.amount || 0) + (b.gstAmount || 0);
            const aVendor = (a.vendorName || a.vendor || '').toLowerCase();
            const bVendor = (b.vendorName || b.vendor || '').toLowerCase();
            const aBill = (a.billNumber || '').toLowerCase();
            const bBill = (b.billNumber || '').toLowerCase();

            if (purchaseSortBy === 'date_asc') return aTime - bTime;
            if (purchaseSortBy === 'total_desc') return bTotal - aTotal;
            if (purchaseSortBy === 'total_asc') return aTotal - bTotal;
            if (purchaseSortBy === 'gst_desc') return (b.gstAmount || 0) - (a.gstAmount || 0);
            if (purchaseSortBy === 'vendor_asc') return aVendor.localeCompare(bVendor);
            if (purchaseSortBy === 'bill_asc') return aBill.localeCompare(bBill, undefined, { numeric: true });
            return bTime - aTime; // date_desc default
        });
    }, [filteredPurchases, purchaseSearch, vendorFilter, purchaseSortBy, vendors]);

    const outputGST = filteredSales.reduce((sum, s) => {
        if (!Array.isArray(s.items)) return sum;
        const taxableTotal = s.items.filter(i => !i.is_zero_tax).reduce((itemSum, i) => itemSum + (i.price * i.qty), 0);
        const taxRate = settings.shop.taxRate / 100;
        // Formula for tax-inclusive amount
        const gstAmount = taxableTotal - (taxableTotal / (1 + taxRate));
        return sum + gstAmount;
    }, 0);

    const inputGST = filteredPurchases.reduce((sum, p) => sum + p.gstAmount, 0);
    const netGST = outputGST - inputGST;

    const totalTaxableSales = filteredSales.reduce((sum, s) => {
        if (!Array.isArray(s.items)) return sum;
        const taxableTotal = s.items.filter(i => !i.is_zero_tax).reduce((itemSum, i) => itemSum + (i.price * i.qty), 0);
        const taxRate = settings.shop.taxRate / 100;
        return sum + (taxableTotal / (1 + taxRate));
    }, 0);

    const totalPurchases = filteredPurchases.reduce((sum, p) => sum + p.amount, 0);


    const exportToExcel = () => {
        const headers = [
            "#",
            "Supplier TIN",
            "Supplier Name",
            "Supplier Invoice Number",
            "Invoice Date",
            "Invoice Total (excluding GST)",
            "GST Charged at 6%",
            "GST Charged at 8%",
            "GST Charged at 12%",
            "GST Charged at 16%",
            "GST Charged at 17%",
            "Your Taxable Activity Number",
            "Revenue / Capital"
        ];

        const rows = displayedPurchases.map((p, index) => {
            const matchedVendor = vendors.find(v =>
                (p.vendorId && v.id === p.vendorId) ||
                (v.name_en && p.vendor && v.name_en.trim().toLowerCase() === p.vendor.trim().toLowerCase()) ||
                (v.name_dv && p.vendor && v.name_dv.trim().toLowerCase() === p.vendor.trim().toLowerCase()) ||
                (v.name_en && (p as any).vendorName && v.name_en.trim().toLowerCase() === (p as any).vendorName.trim().toLowerCase()) ||
                (v.name_dv && (p as any).vendorName && v.name_dv.trim().toLowerCase() === (p as any).vendorName.trim().toLowerCase())
            );

            const supplierTin = matchedVendor?.tin_number || '';
            const supplierName = matchedVendor?.name_en || matchedVendor?.name_dv || (p as any).vendorName || p.vendor || '';
            const supplierInvoiceNumber = p.billNumber || '';
            const rawDateStr = extractDateOnly(p.date) || p.date || '';
            let invoiceDate = rawDateStr;
            if (rawDateStr) {
                const dateParts = rawDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
                const parsedDate = dateParts
                    ? new Date(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))
                    : new Date(rawDateStr);
                if (!isNaN(parsedDate.getTime())) {
                    invoiceDate = parsedDate.toLocaleDateString('en-US', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric'
                    });
                }
            }
            const invoiceTotalExclGst = Number((p.amount || 0).toFixed(2));
            const gstChargedAt6 = 0;
            const gstChargedAt8 = Number((p.gstAmount || 0).toFixed(2));
            const gstChargedAt12 = 0;
            const gstChargedAt16 = 0;
            const gstChargedAt17 = 0;
            const taxableActivityNumber = 1;
            const revenueCapital = "Revenue";

            return [
                index + 1,
                supplierTin,
                supplierName,
                supplierInvoiceNumber,
                invoiceDate,
                invoiceTotalExclGst,
                gstChargedAt6,
                gstChargedAt8,
                gstChargedAt12,
                gstChargedAt16,
                gstChargedAt17,
                taxableActivityNumber,
                revenueCapital
            ];
        });

        const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

        ws['!cols'] = [
            { wch: 6 },  // #
            { wch: 18 }, // Supplier TIN
            { wch: 30 }, // Supplier Name
            { wch: 25 }, // Supplier Invoice Number
            { wch: 28 }, // Invoice Date
            { wch: 30 }, // Invoice Total (excluding GST)
            { wch: 18 }, // GST Charged at 6%
            { wch: 18 }, // GST Charged at 8%
            { wch: 18 }, // GST Charged at 12%
            { wch: 18 }, // GST Charged at 16%
            { wch: 18 }, // GST Charged at 17%
            { wch: 28 }, // Your Taxable Activity Number
            { wch: 20 }  // Revenue / Capital
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Input Tax Statement");
        XLSX.writeFile(wb, `MIRA_Input_Tax_Statement_${timeRange}.xlsx`);
        showSuccess('MIRA Input Tax Statement downloaded successfully');
    };

    const handleRefresh = async () => {
        setIsRefreshing(true);
        try {
            await refreshGSTData(true);
        } finally {
            setIsRefreshing(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 font-faruma flex flex-col h-full bg-background text-foreground overflow-hidden" dir="rtl">
            {/* Unified Top Header Bar */}
            <div className="shrink-0 mb-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4 apple-glass-card border border-white/20 dark:border-white/10 rounded-3xl p-4 sm:px-6 shadow-sm">
                    {/* Title & Subtitle (Right side in RTL) */}
                    <div className="flex items-center gap-3.5 text-right">
                        <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0 shadow-xs">
                            <Landmark className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-black text-foreground leading-tight">
                                {renderBoth('gst_reports')}
                            </h1>
                            <p className="text-xs text-muted-foreground mt-0.5" dir="ltr">
                                {renderBoth('gst_reports_description')}
                            </p>
                        </div>
                    </div>

                    {/* Net GST Summary + Action Buttons (Left side in RTL) */}
                    <div className="flex flex-wrap items-center gap-2.5 mr-auto sm:mr-0" dir="ltr">
                        {/* Compact Net GST Summary Card */}
                        <div className={cn(
                            "flex items-center gap-3 px-4 py-2 rounded-2xl border transition-all",
                            netGST >= 0 ? "bg-red-500/10 border-red-500/30" : "bg-emerald-500/10 border-emerald-500/30"
                        )}>
                            <div className={cn(
                                "w-8 h-8 rounded-xl flex items-center justify-center shrink-0",
                                netGST >= 0 ? "bg-red-500/20 text-red-500" : "bg-emerald-500/20 text-emerald-500"
                            )}>
                                <Calculator className="h-4 w-4" />
                            </div>
                            <div className="text-left">
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">
                                        {netGST >= 0 ? 'Net GST Payable' : 'GST Tax Credit'}
                                    </span>
                                    <span className={cn(
                                        "text-[9px] font-black px-1.5 py-0.2 rounded-md font-mono",
                                        netGST >= 0 ? "bg-red-500/20 text-red-500" : "bg-emerald-500/20 text-emerald-500"
                                    )}>
                                        {settings.shop.taxRate}% MIRA
                                    </span>
                                </div>
                                <p className={cn(
                                    "text-base sm:text-lg font-black font-mono leading-tight",
                                    netGST >= 0 ? "text-red-500" : "text-emerald-500"
                                )}>
                                    {settings.shop.currency} {Math.abs(netGST).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </p>
                            </div>
                        </div>

                        {/* Action Toolbar */}
                        <div className="flex flex-wrap items-center gap-2">
                            <Button 
                                onClick={handleRefresh} 
                                variant="outline" 
                                disabled={isRefreshing}
                                className="gap-1.5 h-10 px-3.5 rounded-xl font-black text-xs border-border bg-card hover:bg-muted"
                                title="Refresh GST and Purchases data from cloud / އައުކުރުން"
                            >
                                <RefreshCw className={cn("h-4 w-4 text-primary", isRefreshing && "animate-spin")} />
                                <span className="hidden xl:inline">Refresh</span>
                            </Button>

                            <Button 
                                onClick={exportToExcel} 
                                variant="outline" 
                                className="gap-1.5 h-10 px-3.5 rounded-xl font-black text-xs border-border bg-card hover:bg-muted"
                                title="Download MIRA Input Tax Statement Excel"
                            >
                                <Download className="h-4 w-4 text-emerald-500" /> 
                                <span>Excel</span>
                            </Button>

                            <Button 
                                onClick={() => navigate('/vendors')} 
                                variant="outline" 
                                className="gap-1.5 h-10 px-3.5 rounded-xl font-black text-xs border-primary/30 hover:border-primary/60 bg-primary/10 hover:bg-primary/20 text-primary"
                            >
                                <Building2 className="h-4 w-4" />
                                <span>{renderBoth('vendors')}</span>
                            </Button>

                            <Button 
                                onClick={() => navigate('/mobile-purchase')} 
                                variant="outline" 
                                className="gap-1.5 h-10 px-3.5 rounded-xl font-black text-xs border-emerald-500/30 hover:border-emerald-500/60 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400"
                            >
                                <Smartphone className="h-4 w-4" />
                                <span className="hidden sm:inline">Mobile Bill</span>
                                <span className="sm:hidden">Mobile</span>
                            </Button>

                            <Button 
                                onClick={() => setIsPurchaseWindowOpen(true)} 
                                className="gap-1.5 h-10 px-4 rounded-xl font-black text-xs bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm active:scale-[0.98]"
                            >
                                <PlusCircle className="h-4 w-4" /> 
                                <span>Record Bill</span>
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Compact Period & Tax Stats Strip */}
                <div className="apple-glass-card border border-white/20 dark:border-white/10 rounded-2xl p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-3" dir="ltr">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-muted-foreground uppercase tracking-wider flex items-center gap-1.5 mr-1">
                            <Landmark className="h-3.5 w-3.5 text-primary" /> Period:
                        </span>
                        <Select value={timeRange} onValueChange={setTimeRange}>
                            <SelectTrigger className="w-[150px] sm:w-[170px] h-9 rounded-xl apple-glass-input border-border font-bold text-xs">
                                <SelectValue placeholder="Time Period" />
                            </SelectTrigger>
                            <SelectContent className="apple-glass-dialog border-white/20 dark:border-white/10 z-[120]">
                                <SelectItem value="today" className="text-xs font-bold">Today</SelectItem>
                                <SelectItem value="this_month" className="text-xs font-bold">This Month</SelectItem>
                                <SelectItem value="this_year" className="text-xs font-bold">This Year</SelectItem>
                                <SelectItem value="q1" className="text-xs font-bold">Q1 (Jan - Mar)</SelectItem>
                                <SelectItem value="q2" className="text-xs font-bold">Q2 (Apr - Jun)</SelectItem>
                                <SelectItem value="q3" className="text-xs font-bold">Q3 (Jul - Sep)</SelectItem>
                                <SelectItem value="q4" className="text-xs font-bold">Q4 (Oct - Dec)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Quick metric pill counters */}
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-primary/10 border border-primary/20">
                            <ArrowUpRight className="h-3.5 w-3.5 text-primary" />
                            <span className="text-[11px] font-bold text-muted-foreground">Output GST:</span>
                            <span className="font-mono font-black text-foreground">{settings.shop.currency} {outputGST.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>

                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                            <ArrowDownLeft className="h-3.5 w-3.5 text-amber-500" />
                            <span className="text-[11px] font-bold text-muted-foreground">Input GST:</span>
                            <span className="font-mono font-black text-foreground">{settings.shop.currency} {inputGST.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>

                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-muted/60 border border-border">
                            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="text-[11px] font-bold text-muted-foreground">Purchases:</span>
                            <span className="font-mono font-black text-foreground">{filteredPurchases.length} bills</span>
                        </div>
                    </div>
                </div>
            </div>

            <ScrollArea className="flex-1 custom-scrollbar">
                <div className="space-y-4 pb-6">

                    {/* Input GST Table */}
                    <Card className="apple-glass-card border border-white/20 dark:border-white/10 rounded-[2rem] overflow-hidden shadow-2xl flex flex-col">
                        <CardHeader className="border-b border-white/20 dark:border-white/10 px-6 py-4 flex flex-col gap-3 bg-white/30 dark:bg-white/5 backdrop-blur-md">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                   <FileText className="h-5 w-5 text-primary" />
                                   <span className="text-sm font-black text-foreground">Purchase History (Input GST)</span>
                                </div>
                                <Badge className="bg-white/20 text-foreground border-white/20 uppercase tracking-widest font-black text-[10px]">
                                   {displayedPurchases.length} / {filteredPurchases.length} RECORDS
                                </Badge>
                            </div>

                            {/* Filter & Sort Bar for Local Purchase Bills */}
                            <div className="flex flex-wrap items-center gap-2" dir="ltr">
                                <div className="relative flex-1 min-w-[200px]">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                                    <Input
                                        placeholder="Filter by Bill #, Vendor, TIN, or notes..."
                                        value={purchaseSearch}
                                        onChange={(e) => setPurchaseSearch(e.target.value)}
                                        className="h-9 pl-8 pr-8 text-xs rounded-xl bg-background/80 border-border font-medium"
                                    />
                                    {purchaseSearch && (
                                        <button
                                            type="button"
                                            onClick={() => setPurchaseSearch('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>

                                <div className="w-full sm:w-48">
                                    <Select value={vendorFilter} onValueChange={setVendorFilter}>
                                        <SelectTrigger className="h-9 rounded-xl bg-background/80 border-border text-xs font-bold">
                                            <div className="flex items-center gap-1.5 truncate">
                                                <Filter className="h-3.5 w-3.5 text-primary shrink-0" />
                                                <SelectValue placeholder="All Vendors" />
                                            </div>
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all" className="text-xs font-bold">All Vendors</SelectItem>
                                            {availablePurchaseVendors.map(v => (
                                                <SelectItem key={v} value={v} className="text-xs font-bold">{v}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="w-full sm:w-48">
                                    <Select value={purchaseSortBy} onValueChange={(val: any) => setPurchaseSortBy(val)}>
                                        <SelectTrigger className="h-9 rounded-xl bg-background/80 border-border text-xs font-bold">
                                            <div className="flex items-center gap-1.5 truncate">
                                                <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                                <SelectValue placeholder="Sort By" />
                                            </div>
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="date_desc" className="text-xs font-bold">Date (Newest First)</SelectItem>
                                            <SelectItem value="date_asc" className="text-xs font-bold">Date (Oldest First)</SelectItem>
                                            <SelectItem value="total_desc" className="text-xs font-bold">Total (Highest First)</SelectItem>
                                            <SelectItem value="total_asc" className="text-xs font-bold">Total (Lowest First)</SelectItem>
                                            <SelectItem value="gst_desc" className="text-xs font-bold">GST (Highest First)</SelectItem>
                                            <SelectItem value="vendor_asc" className="text-xs font-bold">Vendor (A to Z)</SelectItem>
                                            <SelectItem value="bill_asc" className="text-xs font-bold">Bill # (Ascending)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {(purchaseSearch || vendorFilter !== 'all' || purchaseSortBy !== 'date_desc') && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setPurchaseSearch('');
                                            setVendorFilter('all');
                                            setPurchaseSortBy('date_desc');
                                        }}
                                        className="h-9 px-2.5 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground"
                                    >
                                        <X className="h-3.5 w-3.5 mr-1" /> Reset
                                    </Button>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                            <Table dir="rtl">
                                <TableHeader className="bg-white/40 dark:bg-white/5 backdrop-blur-md sticky top-0 z-10 border-b border-white/20 dark:border-white/10">
                                    <TableRow className="border-white/20 dark:border-white/10">
                                        <TableHead className="text-right font-black text-muted-foreground uppercase text-[10px] tracking-widest">Date</TableHead>
                                        <TableHead className="text-right font-black text-muted-foreground uppercase text-[10px] tracking-widest">Bill #</TableHead>
                                        <TableHead className="text-right font-black text-muted-foreground uppercase text-[10px] tracking-widest">Vendor</TableHead>
                                        <TableHead className="text-right font-black text-muted-foreground uppercase text-[10px] tracking-widest">Amount (Excl.)</TableHead>
                                        <TableHead className="text-right font-black text-muted-foreground uppercase text-[10px] tracking-widest">GST ({settings.shop.taxRate}%)</TableHead>
                                        <TableHead className="text-right font-black text-muted-foreground uppercase text-[10px] tracking-widest">Total</TableHead>
                                        <TableHead className="text-center font-black text-muted-foreground uppercase text-[10px] tracking-widest w-12"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {displayedPurchases.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={7} className="text-center py-20 text-muted-foreground/50 font-black uppercase tracking-[0.2em]">
                                                No purchase records matching your filter
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        displayedPurchases.map((purchase) => (
                                            <TableRow key={purchase.id} className="border-white/10 dark:border-white/5 hover:bg-white/40 dark:hover:bg-white/10 transition-colors group">
                                                <TableCell className="text-right font-medium">{formatDate(purchase.date)}</TableCell>
                                                <TableCell className="text-right font-black text-foreground">
                                                    <div>{purchase.billNumber || '-'}</div>
                                                    {purchase.description && (
                                                        <div className="text-[10px] text-muted-foreground font-normal truncate max-w-[180px]" title={purchase.description}>
                                                            {purchase.description}
                                                        </div>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right text-sm font-bold text-muted-foreground/80">
                                                    <div>{purchase.vendorName || purchase.vendor || '-'}</div>
                                                    {(() => {
                                                        const matchedVendor = vendors.find(v =>
                                                            (purchase.vendorId && v.id === purchase.vendorId) ||
                                                            (v.name_en && purchase.vendor && v.name_en.trim().toLowerCase() === purchase.vendor.trim().toLowerCase()) ||
                                                            (v.name_dv && purchase.vendor && v.name_dv.trim().toLowerCase() === purchase.vendor.trim().toLowerCase()) ||
                                                            (v.name_en && (purchase as any).vendorName && v.name_en.trim().toLowerCase() === (purchase as any).vendorName.trim().toLowerCase()) ||
                                                            (v.name_dv && (purchase as any).vendorName && v.name_dv.trim().toLowerCase() === (purchase as any).vendorName.trim().toLowerCase())
                                                        );
                                                        return matchedVendor?.tin_number ? (
                                                            <div className="text-[10px] font-mono text-primary/80 font-normal">TIN: {matchedVendor.tin_number}</div>
                                                        ) : null;
                                                    })()}
                                                </TableCell>
                                                <TableCell className="text-right font-medium">{settings.shop.currency} {purchase.amount.toFixed(2)}</TableCell>
                                                <TableCell className="text-right font-black text-orange-500">{settings.shop.currency} {purchase.gstAmount.toFixed(2)}</TableCell>
                                                <TableCell className="text-right font-black text-primary">
                                                    {settings.shop.currency} {(purchase.amount + purchase.gstAmount).toFixed(2)}
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => {
                                                                setEditingPurchase(purchase);
                                                                setIsPurchaseWindowOpen(true);
                                                            }}
                                                            className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg opacity-80 group-hover:opacity-100 transition-all"
                                                            title="Edit Purchase Bill (ބިލް ބަދަލުކުރޭ)"
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            onClick={() => setPurchaseToDelete(purchase)}
                                                            className="h-8 w-8 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 rounded-lg opacity-60 group-hover:opacity-100 transition-all"
                                                            title="Delete Purchase Record"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </div>
            </ScrollArea>

            {/* Delete Purchase Confirmation Dialog */}
            <Dialog open={!!purchaseToDelete} onOpenChange={(open) => !open && setPurchaseToDelete(null)}>
                <DialogContent className="font-faruma apple-glass-dialog border-white/20 dark:border-white/10 text-foreground max-w-sm p-6 sm:p-7 shadow-2xl rounded-3xl" dir="rtl">
                    <DialogHeader className="text-right pb-2 border-b border-white/10 dark:border-white/5">
                        <DialogTitle className="text-base font-black flex items-center justify-end gap-2 text-red-500">
                            <span>ބިލް ޑިލީޓް ކުރަންވީތަ؟</span>
                            <Trash2 className="h-5 w-5" />
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground text-right mt-2 space-y-1">
                            {purchaseToDelete && (
                                <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 backdrop-blur-md space-y-1 mt-2 text-right">
                                    <div>ބިލް ނަންބަރު: <strong className="text-foreground">{purchaseToDelete.billNumber || '-'}</strong> ({purchaseToDelete.vendorName || purchaseToDelete.vendor})</div>
                                    <div>ތާރީޚް: <strong className="text-foreground">{formatDate(purchaseToDelete.date)}</strong></div>
                                    <div>ޖުމްލަ އަގު: <strong className="text-primary font-mono">{settings.shop.currency} {(purchaseToDelete.amount + purchaseToDelete.gstAmount).toFixed(2)}</strong></div>
                                </div>
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="flex flex-row gap-2.5 mt-4 pt-2">
                        <Button variant="outline" onClick={() => setPurchaseToDelete(null)} className="flex-1 h-11 text-xs font-bold rounded-2xl border-white/20 dark:border-white/10 hover:bg-white/10 text-foreground active:scale-[0.98] transition-all">
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={async () => {
                                if (purchaseToDelete) {
                                    await deletePurchase(purchaseToDelete.id);
                                    setPurchaseToDelete(null);
                                }
                            }}
                            className="flex-1 h-11 text-xs font-black bg-red-600 hover:bg-red-500 text-white rounded-2xl shadow-lg shadow-red-600/25 active:scale-[0.98] transition-all"
                        >
                            Delete Bill
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default GSTReports;
