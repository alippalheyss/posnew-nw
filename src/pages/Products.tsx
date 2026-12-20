"use client";

import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Plus, Edit2, Trash2, Star, Upload, Package, Grid, List, MoreVertical, CheckSquare, Square, AlertTriangle, ShieldAlert, History, Clock, ArrowUpDown, ArrowUp, ArrowDown, SlidersHorizontal, X, Percent, Languages, Sparkles } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ProductDialog from '@/components/ProductDialog';
import ExcelImportDialog from '@/components/ExcelImportDialog';
import OnlineImageSearchDialog from '@/components/OnlineImageSearchDialog';
import { saveOnlineImageToBucket } from '@/services/productImageService';
import { useAppContext, Product } from '@/context/AppContext';
import { usePersistedState } from '@/hooks/usePersistedState';
import { showSuccess, showError } from '@/utils/toast';
import { cn } from '@/lib/utils';
import { getAdaptedImageUrl, generatePlaceholderImage } from '@/utils/imageUtils';
import { formatDate } from '@/utils/formatters';
import { translateEnglishToDhivehi } from '@/utils/dhivehiTranslator';
import {
  translateProductsBatchWithGemini,
  buildTranslationMemory,
  normalizeTranslationKey,
} from '@/services/geminiTranslateService';
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type InventoryFilterType = 'ALL' | 'FAVORITES' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'NEVER_SOLD' | 'UNSOLD_30_DAYS' | 'NEVER_UPDATED_STOCK';

export type ProductSortKey =
  | 'DEFAULT'
  | 'NAME_ASC'
  | 'NAME_DESC'
  | 'NAME_EN_ASC'
  | 'NAME_EN_DESC'
  | 'STOCK_ASC'
  | 'STOCK_DESC'
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'CODE_ASC'
  | 'CODE_DESC'
  | 'ACTIVITY_ACTIVE'
  | 'ACTIVITY_NEVER'
  | 'ACTIVITY_UNSOLD'
  | 'ACTIVITY_UNSTOCKED';

const Products = () => {
  const { t } = useTranslation();
  const { 
    products, 
    setProducts, 
    sales,
    favoriteProductIds, 
    toggleFavoriteProduct, 
    settings, 
    calculateProfitMargin, 
    deleteProduct, 
    bulkDeleteProducts,
    addProduct, 
    updateProduct,
    bulkUpdateProductNamesDv
  } = useAppContext();

  const [searchTerm, setSearchTerm] = usePersistedState<string>('products_search_term', '');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [inventoryFilter, setInventoryFilter] = usePersistedState<InventoryFilterType>('products_inventory_filter', 'ALL');
  const [taxFilter, setTaxFilter] = usePersistedState<'ALL' | 'STANDARD_GST' | 'ZERO_GST'>('products_tax_filter', 'ALL');
  const [sortKey, setSortKey] = usePersistedState<ProductSortKey>('products_sort_key', 'DEFAULT');
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [viewMode, setViewMode] = usePersistedState<'grid' | 'list'>('products_view_mode', 'grid');
  const [selectedCategory, setSelectedCategory] = usePersistedState<string>('products_selected_category', 'ALL');
  const [visibleCount, setVisibleCount] = useState(30);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateProgress, setTranslateProgress] = useState<{ done: number; total: number; usedAI: boolean } | null>(null);
  const cancelTranslateRef = React.useRef(false);
  const [onlineImageProduct, setOnlineImageProduct] = useState<Product | null>(null);

  const handleOnlineImageSelectForProduct = async (url: string) => {
    if (!onlineImageProduct) return;
    const prod = onlineImageProduct;
    await updateProduct({ ...prod, image: url });
    showSuccess(`Image updated for ${prod.name_dv || prod.name_en}! ✨`);
    setOnlineImageProduct(null);

    try {
      const saved = await saveOnlineImageToBucket(url, prod.item_code || prod.barcode || 'prod');
      if (saved && saved !== url) {
        await updateProduct({ ...prod, image: saved });
      }
    } catch (err) {
      console.warn('Could not cache online image to bucket:', err);
    }
  };

  const availableCategories = useMemo(() => {
    const cats = new Set<string>(['ALL', 'DRINKS', 'FOOD', 'HARDWARE', 'COSMETICS', 'OTHER']);
    products.forEach(p => {
      if (p.category && p.category.trim()) cats.add(p.category.trim().toUpperCase());
    });
    return Array.from(cats);
  }, [products]);

  // Bulk Selection State
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const runBatchTranslation = async (targets: Product[]) => {
    const apiKey = (settings.general.geminiApiKey || '').trim();
    const model = settings.general.geminiModel;
    const useAI = Boolean(apiKey);
    const BATCH_SIZE = useAI ? 50 : 200;

    cancelTranslateRef.current = false;
    setIsTranslating(true);
    setTranslateProgress({ done: 0, total: targets.length, usedAI: useAI });

    let totalUpdated = 0;
    let reusedFromCache = 0;
    let sentToGemini = 0;
    let processed = 0;
    let aiFailedBatches = 0;

    try {
      // 1. Reuse ONLY previously Gemini-translated entries from cache (0 API calls!)
      // Old non-Gemini/local dictionary translations in products[] are NOT treated as Gemini cache.
      const memory = useAI ? buildTranslationMemory() : {};
      const cacheUpdates: Array<{ id: string; name_dv: string }> = [];
      const remainingTargets: Product[] = [];

      for (const prod of targets) {
        const key = normalizeTranslationKey(prod.name_en);
        const cached = key ? memory[key] : '';
        if (cached) {
          reusedFromCache++;
          if (cached !== prod.name_dv) {
            cacheUpdates.push({ id: prod.id, name_dv: cached });
          }
          processed++;
        } else {
          remainingTargets.push(prod);
        }
      }

      if (cacheUpdates.length > 0) {
        const saved = await bulkUpdateProductNamesDv(cacheUpdates);
        totalUpdated += saved;
      }
      setTranslateProgress({ done: processed, total: targets.length, usedAI: useAI });

      // 2. Only send truly new / untranslated unique product names to Gemini
      for (let i = 0; i < remainingTargets.length; i += BATCH_SIZE) {
        if (cancelTranslateRef.current) break;

        const batch = remainingTargets.slice(i, i + BATCH_SIZE);
        const updates: Array<{ id: string; name_dv: string }> = [];

        if (useAI) {
          try {
            sentToGemini += batch.length;
            const aiMap = await translateProductsBatchWithGemini(
              batch.map(p => ({ id: p.id, name: p.name_en })),
              apiKey,
              model
            );
            for (const prod of batch) {
              const translated = aiMap[prod.id];
              if (translated && translated !== prod.name_dv) {
                updates.push({ id: prod.id, name_dv: translated });
                memory[normalizeTranslationKey(prod.name_en)] = translated;
              }
            }
          } catch (batchErr) {
            aiFailedBatches++;
            console.warn('Gemini batch failed, falling back to local translator for this batch:', batchErr);
            for (const prod of batch) {
              const translated = translateEnglishToDhivehi(prod.name_en);
              if (translated && translated !== prod.name_dv) {
                updates.push({ id: prod.id, name_dv: translated });
              }
            }
          }
        } else {
          for (const prod of batch) {
            const translated = translateEnglishToDhivehi(prod.name_en);
            if (translated && translated !== prod.name_dv) {
              updates.push({ id: prod.id, name_dv: translated });
            }
          }
        }

        if (updates.length > 0) {
          const saved = await bulkUpdateProductNamesDv(updates);
          totalUpdated += saved;
        }

        processed += batch.length;
        setTranslateProgress({ done: processed, total: targets.length, usedAI: useAI });

        // Small pause between Gemini calls to stay smooth on free-tier rate limits
        if (useAI && i + BATCH_SIZE < remainingTargets.length && !cancelTranslateRef.current) {
          await new Promise(r => setTimeout(r, 800));
        }
      }

      if (cancelTranslateRef.current) {
        showSuccess(`Paused! Saved ${totalUpdated} (${reusedFromCache} from cache, ${sentToGemini} via Gemini).`);
      } else if (aiFailedBatches > 0) {
        showSuccess(`Updated ${totalUpdated} (${reusedFromCache} from cache, ${aiFailedBatches} batch(es) used offline fallback).`);
      } else if (useAI) {
        showSuccess(`Done! ${totalUpdated} updated — ${reusedFromCache} reused from previous records (0 API), ${sentToGemini} translated via Gemini ✨`);
      } else {
        showSuccess(`Successfully translated ${totalUpdated} product(s) to Dhivehi! ✨`);
      }
    } catch (e) {
      console.error('Translation error:', e);
      showError('Failed during batch translation');
    } finally {
      setIsTranslating(false);
      setTranslateProgress(null);
      cancelTranslateRef.current = false;
    }
  };

  const handleBulkAutoTranslate = async (targetProductIds?: string[]) => {
    const ids = targetProductIds || selectedProductIds;
    const targets = products.filter(p => ids.includes(p.id) && p.name_en?.trim());
    if (targets.length === 0) {
      showError('No products with English names found to translate');
      return;
    }
    await runBatchTranslation(targets);
  };

  const handleTranslateAllMissingDhivehi = async () => {
    const thaanaRegex = /[\u0780-\u07BF]/;
    const targets = products.filter(p => 
      p.name_en?.trim() && (!p.name_dv || p.name_dv.trim() === p.name_en.trim() || !thaanaRegex.test(p.name_dv))
    );

    if (targets.length === 0) {
      showSuccess('All products already have Dhivehi names! ✨');
      return;
    }

    await runBatchTranslation(targets);
  };

  // Compute Product Sales Activity (Never Sold / Unsold in 30 Days)
  const productSalesMap = useMemo(() => {
    const map = new Map<string, { totalQty: number; lastSoldDate: string | null }>();
    
    (sales || []).forEach(sale => {
      const saleDate = sale.date || '';
      if (Array.isArray(sale.items)) {
        sale.items.forEach(item => {
          const prev = map.get(item.id) || { totalQty: 0, lastSoldDate: null };
          const isMoreRecent = !prev.lastSoldDate || (saleDate && saleDate > prev.lastSoldDate);
          map.set(item.id, {
            totalQty: prev.totalQty + (item.qty || 0),
            lastSoldDate: isMoreRecent ? saleDate : prev.lastSoldDate
          });
        });
      }
    });
    
    return map;
  }, [sales]);

  const now = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(now.getDate() - 30);

  const isNeverSold = (productId: string) => {
    const stats = productSalesMap.get(productId);
    return !stats || stats.totalQty === 0;
  };

  const isUnsoldIn30Days = (productId: string) => {
    const stats = productSalesMap.get(productId);
    if (!stats || !stats.lastSoldDate) return true; // Never sold is also unsold in 30d
    return new Date(stats.lastSoldDate) < thirtyDaysAgo;
  };

  const isNeverUpdatedStock = (product: Product) => {
    return !product.last_purchase_date && Number(product.stock_shop) === 0 && Number(product.stock_godown) === 0;
  };

  const filteredProducts = useMemo(() => {
    const list = products.filter(product => {
      const matchesSearch = !searchTerm || 
        product.name_dv.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.name_en.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.barcode.includes(searchTerm) ||
        product.item_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.extra_barcodes?.some(b => b.toLowerCase().includes(searchTerm.toLowerCase())) ||
        product.flavours?.some(f => f.name.toLowerCase().includes(searchTerm.toLowerCase()) || (f.barcode && f.barcode.includes(searchTerm)));

      const matchesCategory = selectedCategory === 'ALL' || product.category === selectedCategory;

      let matchesFilter = true;
      if (inventoryFilter === 'FAVORITES') matchesFilter = favoriteProductIds.includes(product.id);
      else if (inventoryFilter === 'LOW_STOCK') matchesFilter = Number(product.stock_shop) > 0 && Number(product.stock_shop) < 10;
      else if (inventoryFilter === 'OUT_OF_STOCK') matchesFilter = Number(product.stock_shop) <= 0;
      else if (inventoryFilter === 'NEVER_SOLD') matchesFilter = isNeverSold(product.id);
      else if (inventoryFilter === 'UNSOLD_30_DAYS') matchesFilter = isUnsoldIn30Days(product.id);
      else if (inventoryFilter === 'NEVER_UPDATED_STOCK') matchesFilter = isNeverUpdatedStock(product);

      let matchesTax = true;
      if (taxFilter === 'ZERO_GST') {
        matchesTax = Boolean(product.is_zero_tax);
      } else if (taxFilter === 'STANDARD_GST') {
        matchesTax = !product.is_zero_tax;
      }

      return matchesSearch && matchesCategory && matchesFilter && matchesTax;
    });

    // Sorting logic (skip when DEFAULT to keep initial render instant)
    if (sortKey !== 'DEFAULT') {
      list.sort((a, b) => {
        switch (sortKey) {
          case 'NAME_ASC':
            return (a.name_dv || a.name_en).localeCompare(b.name_dv || b.name_en);
          case 'NAME_DESC':
            return (b.name_dv || b.name_en).localeCompare(a.name_dv || a.name_en);
          case 'NAME_EN_ASC':
            return (a.name_en || a.name_dv).localeCompare(b.name_en || b.name_dv);
          case 'NAME_EN_DESC':
            return (b.name_en || b.name_dv).localeCompare(a.name_en || a.name_dv);
          case 'STOCK_ASC':
            return (Number(a.stock_shop) || 0) - (Number(b.stock_shop) || 0);
          case 'STOCK_DESC':
            return (Number(b.stock_shop) || 0) - (Number(a.stock_shop) || 0);
          case 'PRICE_ASC':
            return (Number(a.price) || 0) - (Number(b.price) || 0);
          case 'PRICE_DESC':
            return (Number(b.price) || 0) - (Number(a.price) || 0);
          case 'CODE_ASC': {
            const numA = Number(a.item_code);
            const numB = Number(b.item_code);
            if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
            return String(a.item_code || '').localeCompare(String(b.item_code || ''));
          }
          case 'CODE_DESC': {
            const numA = Number(a.item_code);
            const numB = Number(b.item_code);
            if (!isNaN(numA) && !isNaN(numB)) return numB - numA;
            return String(b.item_code || '').localeCompare(String(a.item_code || ''));
          }
          case 'ACTIVITY_ACTIVE': {
            const aSales = productSalesMap.get(a.id)?.totalQty || 0;
            const bSales = productSalesMap.get(b.id)?.totalQty || 0;
            return bSales - aSales;
          }
          case 'ACTIVITY_NEVER': {
            const aNever = isNeverSold(a.id) ? 1 : 0;
            const bNever = isNeverSold(b.id) ? 1 : 0;
            return bNever - aNever;
          }
          case 'ACTIVITY_UNSOLD': {
            const aUnsold = isUnsoldIn30Days(a.id) ? 1 : 0;
            const bUnsold = isUnsoldIn30Days(b.id) ? 1 : 0;
            return bUnsold - aUnsold;
          }
          case 'ACTIVITY_UNSTOCKED': {
            const aUnstocked = isNeverUpdatedStock(a) ? 1 : 0;
            const bUnstocked = isNeverUpdatedStock(b) ? 1 : 0;
            return bUnstocked - aUnstocked;
          }
          default:
            return 0;
        }
      });
    }

    return list;
  }, [products, searchTerm, selectedCategory, inventoryFilter, taxFilter, favoriteProductIds, productSalesMap, sortKey]);

  const displayProducts = filteredProducts.slice(0, visibleCount);

  const handleToggleSort = (column: 'name' | 'activity' | 'code' | 'price' | 'stock') => {
    setVisibleCount(30);
    if (column === 'name') {
      setSortKey(prev => (prev === 'NAME_ASC' ? 'NAME_DESC' : 'NAME_ASC'));
    } else if (column === 'activity') {
      setSortKey(prev => (prev === 'ACTIVITY_ACTIVE' ? 'ACTIVITY_NEVER' : 'ACTIVITY_ACTIVE'));
    } else if (column === 'code') {
      setSortKey(prev => (prev === 'CODE_ASC' ? 'CODE_DESC' : 'CODE_ASC'));
    } else if (column === 'price') {
      setSortKey(prev => (prev === 'PRICE_ASC' ? 'PRICE_DESC' : 'PRICE_ASC'));
    } else if (column === 'stock') {
      setSortKey(prev => (prev === 'STOCK_ASC' ? 'STOCK_DESC' : 'STOCK_ASC'));
    }
  };

  const getSortIcon = (column: 'name' | 'activity' | 'code' | 'price' | 'stock') => {
    if (column === 'name') {
      if (sortKey === 'NAME_ASC' || sortKey === 'NAME_EN_ASC') return <ArrowUp className="h-3.5 w-3.5 text-primary" />;
      if (sortKey === 'NAME_DESC' || sortKey === 'NAME_EN_DESC') return <ArrowDown className="h-3.5 w-3.5 text-primary" />;
    } else if (column === 'activity') {
      if (sortKey === 'ACTIVITY_ACTIVE') return <ArrowUp className="h-3.5 w-3.5 text-primary" />;
      if (sortKey === 'ACTIVITY_NEVER') return <ArrowDown className="h-3.5 w-3.5 text-primary" />;
    } else if (column === 'code') {
      if (sortKey === 'CODE_ASC') return <ArrowUp className="h-3.5 w-3.5 text-primary" />;
      if (sortKey === 'CODE_DESC') return <ArrowDown className="h-3.5 w-3.5 text-primary" />;
    } else if (column === 'price') {
      if (sortKey === 'PRICE_ASC') return <ArrowUp className="h-3.5 w-3.5 text-primary" />;
      if (sortKey === 'PRICE_DESC') return <ArrowDown className="h-3.5 w-3.5 text-primary" />;
    } else if (column === 'stock') {
      if (sortKey === 'STOCK_ASC') return <ArrowUp className="h-3.5 w-3.5 text-primary" />;
      if (sortKey === 'STOCK_DESC') return <ArrowDown className="h-3.5 w-3.5 text-primary" />;
    }
    return <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground/50 group-hover:text-foreground" />;
  };

  // Selection helpers
  const handleSelectProduct = (productId: string) => {
    setSelectedProductIds(prev => 
      prev.includes(productId) ? prev.filter(id => id !== productId) : [...prev, productId]
    );
  };

  const handleSelectAllFiltered = () => {
    const allFilteredIds = filteredProducts.map(p => p.id);
    const allSelected = allFilteredIds.every(id => selectedProductIds.includes(id));
    if (allSelected) {
      setSelectedProductIds(prev => prev.filter(id => !allFilteredIds.includes(id)));
    } else {
      setSelectedProductIds(prev => Array.from(new Set([...prev, ...allFilteredIds])));
    }
  };

  const handleExecuteBulkDelete = async () => {
    if (selectedProductIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      await bulkDeleteProducts(selectedProductIds);
      setSelectedProductIds([]);
      setIsBulkDeleteDialogOpen(false);
    } catch (error) {
      console.error('Error during bulk deletion:', error);
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleEditClick = (product: Product) => {
    setEditingProduct(product);
    setIsDialogOpen(true);
  };

  const handleAddClick = () => {
    setEditingProduct(null);
    setIsDialogOpen(true);
  };

  const handleSaveProduct = async (savedProduct: Product) => {
    try {
      if (editingProduct) {
        await updateProduct(savedProduct);
        showSuccess(t('product_updated_successfully') || 'Product details updated successfully.');
      } else {
        await addProduct(savedProduct);
      }
      setIsDialogOpen(false);
      setEditingProduct(null);
    } catch (err: any) {
      console.error('Error saving product:', err);
    }
  };

  const handleDeleteProduct = (productId: string) => {
    if (window.confirm(t('confirm_delete_product') || 'Are you sure you want to delete this product?')) {
      deleteProduct(productId);
      showSuccess(t('product_deleted') || 'Product deleted successfully');
    }
  };

  const handleToggleFavorite = (productId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleFavoriteProduct(productId);
  };

  const renderBoth = (key: string) => {
    const en = t(key, { lng: 'en' });
    const dv = t(key, { lng: 'dv' });
    return (
      <div className="flex flex-col items-center leading-tight">
        <span className="font-bold text-xs">{dv}</span>
        <span className="text-[10px] text-muted-foreground uppercase">{en}</span>
      </div>
    );
  };

  const renderBothString = (key: string) => {
    const en = t(key, { lng: 'en' });
    const dv = t(key, { lng: 'dv' });
    return `${dv} (${en})`;
  };

  const isAllFilteredSelected = filteredProducts.length > 0 && filteredProducts.every(p => selectedProductIds.includes(p.id));

  return (
    <div className="p-4 sm:p-6 font-faruma flex flex-col h-full bg-background text-foreground overflow-hidden relative" dir="rtl">
      {/* Unified Top Header Bar */}
      <div className="shrink-0 mb-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4 apple-glass-card border border-white/20 dark:border-white/10 rounded-3xl p-4 sm:px-6 shadow-sm">
          {/* Title & Subtitle (Right side in RTL) */}
          <div className="flex items-center gap-3.5 text-right">
            <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0 shadow-xs">
              <Package className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-foreground leading-tight">
                {renderBothString('products')}
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5" dir="ltr">
                Manage inventory, pricing, barcodes &amp; catalog
              </p>
            </div>
          </div>

          {/* Product Count Summary + Actions Toolbar (Left side in RTL) */}
          <div className="flex flex-wrap items-center gap-2.5 mr-auto sm:mr-0" dir="ltr">
            {/* Compact Product Count Card */}
            <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-primary/10 border border-primary/20">
              <div className="w-8 h-8 rounded-xl bg-primary/20 text-primary flex items-center justify-center shrink-0">
                <Package className="h-4 w-4" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black text-muted-foreground uppercase tracking-wider">
                    Total Catalog
                  </span>
                  {products.filter(p => Number(p.stock_shop) <= 0).length > 0 && (
                    <span className="text-[9px] font-black bg-red-500/20 text-red-500 px-1.5 py-0.2 rounded-md font-mono">
                      {products.filter(p => Number(p.stock_shop) <= 0).length} OOS
                    </span>
                  )}
                </div>
                <p className="text-base sm:text-lg font-black font-mono text-foreground leading-tight">
                  {products.length} Products
                </p>
              </div>
            </div>

            {/* Action Buttons Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <Button 
                variant="outline" 
                onClick={handleTranslateAllMissingDhivehi}
                disabled={isTranslating}
                className="gap-1.5 border-border bg-card hover:bg-muted h-10 px-3.5 rounded-xl font-black text-xs"
                title={settings.general.geminiApiKey ? "Translate missing Dhivehi names with Gemini AI (50 per batch)" : "Automatically translate English product names into Dhivehi using local dictionary"}
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
                <span className="hidden sm:inline">
                  {isTranslating && translateProgress
                    ? `${translateProgress.done}/${translateProgress.total}...`
                    : settings.general.geminiApiKey
                      ? 'AI Translate'
                      : 'Auto-Translate'}
                </span>
                <span className="sm:hidden">{isTranslating ? '...' : 'Translate'}</span>
              </Button>

              <Button 
                variant="outline" 
                onClick={() => setIsImportDialogOpen(true)}
                className="gap-1.5 border-border bg-card hover:bg-muted h-10 px-3.5 rounded-xl font-black text-xs"
                title="Import products from Excel sheet"
              >
                <Upload className="h-4 w-4" />
                <span className="hidden sm:inline">Import Excel</span>
                <span className="sm:hidden">Import</span>
              </Button>

              <Button 
                onClick={handleAddClick}
                className="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground h-10 px-4 rounded-xl font-black text-xs shadow-sm active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Product</span>
              </Button>
            </div>
          </div>
        </div>

        {translateProgress && (
          <div className="p-3 rounded-2xl border border-primary/25 bg-primary/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3" dir="ltr">
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary animate-pulse" />
                  <span>
                    {translateProgress.usedAI ? 'Gemini AI translating' : 'Translating'} ({translateProgress.done} / {translateProgress.total})
                  </span>
                </span>
                <span className="font-mono text-primary">
                  {Math.round((translateProgress.done / Math.max(1, translateProgress.total)) * 100)}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${Math.min(100, (translateProgress.done / Math.max(1, translateProgress.total)) * 100)}%` }}
                />
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => { cancelTranslateRef.current = true; }}
              className="h-8 px-3 rounded-lg text-xs font-bold border-red-500/30 text-red-500 hover:bg-red-500/10 shrink-0"
            >
              Stop / Pause
            </Button>
          </div>
        )}

        {/* Unified Search, Filter & Controls Bar */}
        <div className="apple-glass-card border border-white/20 dark:border-white/10 rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2.5" dir="ltr">
          {/* Row 1: Search, Status Filter, Category, Sort, Tax, Select All & View Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/60 pointer-events-none" />
              <Input 
                dir="ltr"
                placeholder={renderBothString('search_products')}
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setVisibleCount(30); }}
                className="w-full apple-glass-input rounded-xl pl-10 pr-9 h-10 text-left font-bold text-xs sm:text-sm"
              />
              {searchTerm && (
                <button
                  onClick={() => { setSearchTerm(''); setVisibleCount(30); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted"
                  title="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Status Filter Select */}
            <div className="w-full sm:w-44">
              <Select value={inventoryFilter} onValueChange={(val) => { setInventoryFilter(val as InventoryFilterType); setVisibleCount(30); }}>
                <SelectTrigger className="h-10 rounded-xl apple-glass-input border-border font-bold text-xs">
                  <div className="flex items-center gap-1.5 truncate">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-primary shrink-0" />
                    <SelectValue placeholder="Status Filter" />
                  </div>
                </SelectTrigger>
                <SelectContent className="apple-glass-dialog border-white/20 dark:border-white/10 z-[120]">
                  <SelectItem value="ALL" className="text-xs font-bold">All Products ({products.length})</SelectItem>
                  <SelectItem value="FAVORITES" className="text-xs font-bold">★ Favorites ({favoriteProductIds.length})</SelectItem>
                  <SelectItem value="LOW_STOCK" className="text-xs font-bold">Low Stock (&lt;10)</SelectItem>
                  <SelectItem value="OUT_OF_STOCK" className="text-xs font-bold">Out of Stock (0)</SelectItem>
                  <SelectItem value="NEVER_SOLD" className="text-xs font-bold">Never Sold</SelectItem>
                  <SelectItem value="UNSOLD_30_DAYS" className="text-xs font-bold">Unsold &gt;30 Days</SelectItem>
                  <SelectItem value="NEVER_UPDATED_STOCK" className="text-xs font-bold">Never Updated Stock</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Category Select */}
            <div className="w-full sm:w-36">
              <Select value={selectedCategory} onValueChange={(val) => { setSelectedCategory(val); setVisibleCount(30); }}>
                <SelectTrigger className="h-10 rounded-xl apple-glass-input border-border font-bold text-xs">
                  <div className="flex items-center gap-1.5 truncate">
                    <Package className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <SelectValue placeholder="Category" />
                  </div>
                </SelectTrigger>
                <SelectContent className="apple-glass-dialog border-white/20 dark:border-white/10 z-[120]">
                  {availableCategories.map((cat) => (
                    <SelectItem key={cat} value={cat} className="text-xs font-bold">{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Sort Order Select */}
            <div className="w-full sm:w-44">
              <Select value={sortKey} onValueChange={(val) => { setSortKey(val as ProductSortKey); setVisibleCount(30); }}>
                <SelectTrigger className="h-10 rounded-xl apple-glass-input border-border font-bold text-xs">
                  <div className="flex items-center gap-1.5 truncate">
                    <ArrowUpDown className="h-3.5 w-3.5 text-primary shrink-0" />
                    <SelectValue placeholder="Sort Order" />
                  </div>
                </SelectTrigger>
                <SelectContent className="apple-glass-dialog border-white/20 dark:border-white/10 z-[120] max-h-72">
                  <SelectItem value="DEFAULT" className="text-xs font-bold">Default Order</SelectItem>
                  <SelectItem value="NAME_ASC" className="text-xs font-bold">Name (ދިވެހި A-Z)</SelectItem>
                  <SelectItem value="NAME_DESC" className="text-xs font-bold">Name (ދިވެހި Z-A)</SelectItem>
                  <SelectItem value="NAME_EN_ASC" className="text-xs font-bold">Name (English A-Z)</SelectItem>
                  <SelectItem value="NAME_EN_DESC" className="text-xs font-bold">Name (English Z-A)</SelectItem>
                  <SelectItem value="STOCK_ASC" className="text-xs font-bold">Stock: Low to High</SelectItem>
                  <SelectItem value="STOCK_DESC" className="text-xs font-bold">Stock: High to Low</SelectItem>
                  <SelectItem value="PRICE_ASC" className="text-xs font-bold">Price: Low to High</SelectItem>
                  <SelectItem value="PRICE_DESC" className="text-xs font-bold">Price: High to Low</SelectItem>
                  <SelectItem value="CODE_ASC" className="text-xs font-bold">Item Code: Low to High</SelectItem>
                  <SelectItem value="CODE_DESC" className="text-xs font-bold">Item Code: High to Low</SelectItem>
                  <SelectItem value="ACTIVITY_ACTIVE" className="text-xs font-bold">Status: Most Sold</SelectItem>
                  <SelectItem value="ACTIVITY_NEVER" className="text-xs font-bold">Status: Never Sold</SelectItem>
                  <SelectItem value="ACTIVITY_UNSOLD" className="text-xs font-bold">Status: Unsold &gt;30d</SelectItem>
                  <SelectItem value="ACTIVITY_UNSTOCKED" className="text-xs font-bold">Status: Never Stocked</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* GST Tax Filter */}
            <div className="w-full sm:w-36">
              <Select value={taxFilter} onValueChange={(val: any) => { setTaxFilter(val); setVisibleCount(30); }}>
                <SelectTrigger className="h-10 rounded-xl apple-glass-input border-border font-bold text-xs">
                  <div className="flex items-center gap-1.5 truncate">
                    <Percent className="h-3.5 w-3.5 text-primary shrink-0" />
                    <SelectValue placeholder="GST Rate" />
                  </div>
                </SelectTrigger>
                <SelectContent className="apple-glass-dialog border-white/20 dark:border-white/10 z-[120]">
                  <SelectItem value="ALL" className="text-xs font-bold">All GST Rates</SelectItem>
                  <SelectItem value="STANDARD_GST" className="text-xs font-bold">{settings?.shop?.taxRate || 8}% Standard</SelectItem>
                  <SelectItem value="ZERO_GST" className="text-xs font-bold">0% Zero-Rated</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Select All Checkbox Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleSelectAllFiltered}
              className={cn(
                "h-10 px-3 rounded-xl border-border text-xs font-bold gap-1.5 transition-all",
                isAllFilteredSelected ? "bg-primary/10 text-primary border-primary/40" : "bg-card hover:bg-muted text-foreground"
              )}
              title="Select / Deselect all filtered products"
            >
              {isAllFilteredSelected ? <CheckSquare className="h-4 w-4 text-primary" /> : <Square className="h-4 w-4 text-muted-foreground" />}
              <span className="text-[11px] font-black">All ({filteredProducts.length})</span>
            </Button>

            {/* View Mode Toggle */}
            <div className="bg-muted/80 rounded-xl p-0.5 border border-border flex items-center gap-0.5">
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={() => setViewMode('grid')}
                className={cn("h-8 w-8 rounded-lg", viewMode === 'grid' ? "bg-card shadow-xs text-primary" : "text-muted-foreground hover:text-foreground")}
                title="Grid view"
              >
                <Grid className="h-3.5 w-3.5" />
              </Button>
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={() => setViewMode('list')}
                className={cn("h-8 w-8 rounded-lg", viewMode === 'list' ? "bg-card shadow-xs text-primary" : "text-muted-foreground hover:text-foreground")}
                title="List view"
              >
                <List className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* Row 2: Quick Category & Filter Chips Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/40">
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 custom-scrollbar">
              {/* Quick Favorites Chip */}
              <Button 
                variant={inventoryFilter === 'FAVORITES' ? "default" : "outline"} 
                size="sm" 
                onClick={() => {
                  setInventoryFilter(inventoryFilter === 'FAVORITES' ? 'ALL' : 'FAVORITES');
                  setVisibleCount(30);
                }}
                className={cn(
                  "px-2.5 h-7 rounded-lg text-[11px] font-black transition-all shrink-0 flex items-center gap-1",
                  inventoryFilter === 'FAVORITES' 
                    ? "bg-yellow-500 text-black hover:bg-yellow-400 shadow-xs" 
                    : "bg-card border-border text-yellow-600 dark:text-yellow-400 hover:bg-yellow-500/10"
                )}
              >
                <Star className={cn("h-3 w-3", inventoryFilter === 'FAVORITES' ? "fill-black text-black" : "fill-yellow-400 text-yellow-400")} />
                <span>Favorites ({favoriteProductIds.length})</span>
              </Button>

              {/* Category Chips */}
              {availableCategories.map((cat) => (
                <Button 
                  key={cat}
                  variant={selectedCategory === cat ? "default" : "ghost"} 
                  size="sm" 
                  onClick={() => { setSelectedCategory(cat); setVisibleCount(30); }}
                  className={cn(
                    "px-2.5 h-7 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all shrink-0",
                    selectedCategory === cat ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {cat}
                </Button>
              ))}
            </div>

            {/* Counter */}
            <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground shrink-0 pl-1">
              <span>
                Showing <strong className="text-foreground font-mono">{filteredProducts.length}</strong> of <strong className="text-foreground font-mono">{products.length}</strong> products
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Bulk Action Bar (Admin Bulk Delete & Auto-Translate) */}
      {selectedProductIds.length > 0 && (
        <div className="sticky top-0 z-30 mb-4 bg-primary/15 border-2 border-primary/40 backdrop-blur-xl p-3 sm:p-4 rounded-2xl shadow-xl flex items-center justify-between gap-4 animate-in slide-in-from-top-3">
          <div className="flex items-center gap-3">
            <Badge className="bg-primary text-primary-foreground text-xs font-black px-3 py-1 rounded-xl">
              {selectedProductIds.length} Selected (ޚިޔާރުކުރެވިފައި)
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedProductIds([])}
              className="h-8 text-xs font-bold text-muted-foreground hover:text-foreground"
            >
              Clear Selection
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              disabled={isTranslating}
              onClick={() => handleBulkAutoTranslate()}
              className="h-9 sm:h-10 px-3.5 bg-card hover:bg-muted border-border font-black text-xs rounded-xl gap-2 transition-all active:scale-95"
            >
              <Languages className="h-4 w-4 text-primary" />
              <span>{isTranslating ? 'Translating...' : `Translate Selected (${selectedProductIds.length}) (ދިވެހިކުރޭ)`}</span>
            </Button>
            <Button
              onClick={() => setIsBulkDeleteDialogOpen(true)}
              className="h-9 sm:h-10 px-4 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl shadow-lg shadow-red-600/20 gap-2 uppercase transition-all active:scale-95"
            >
              <Trash2 className="h-4 w-4" />
              <span>Bulk Delete ({selectedProductIds.length} Products) (އެއްފަހަރާ ޑިލީޓް)</span>
            </Button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <ScrollArea className="flex-1 custom-scrollbar">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-muted-foreground text-center space-y-3">
            <Package className="h-16 w-16 opacity-30 stroke-[1.5]" />
            <p className="text-lg font-black text-foreground">No Products Found (ޕްރޮޑަކްޓެއް ނުފެނުނު)</p>
            <p className="text-xs text-muted-foreground">Try changing the search query or inventory filter tabs.</p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3 pb-6">
            {displayProducts.map((product) => {
               const margin = calculateProfitMargin(product);
               const isSelected = selectedProductIds.includes(product.id);
               const neverSold = isNeverSold(product.id);
               const unsold30d = isUnsoldIn30Days(product.id);
               const neverUpdated = isNeverUpdatedStock(product);
               const currentStock = Number(product.stock_shop) || 0;
               const isMinusStock = currentStock < 0;

               const adaptedImage = getAdaptedImageUrl(product.image, product.name_en || product.name_dv, product.item_code);

               return (
                 <Card 
                   key={product.id} 
                   className={cn(
                     "bg-card border border-border/80 rounded-xl overflow-hidden hover:border-primary/50 hover:shadow-md transition-all group flex flex-col justify-between shadow-xs",
                     isSelected && "ring-2 ring-primary border-primary bg-primary/5"
                   )}
                 >
                   <CardContent className="p-0">
                      <div className="relative aspect-[4/3] bg-muted flex items-center justify-center overflow-hidden">
                        {product.image ? (
                          <img 
                            src={getAdaptedImageUrl(product.image, product.name_en || product.name_dv, product.item_code)} 
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform" 
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = generatePlaceholderImage(product.name_en || product.name_dv, product.item_code);
                            }}
                          />
                        ) : (
                          <Package className="h-10 w-10 text-muted-foreground/40" />
                        )}
                        
                        <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
                           <input 
                             type="checkbox" 
                             checked={isSelected} 
                             onChange={() => handleSelectProduct(product.id)}
                             className="h-3.5 w-3.5 rounded accent-primary cursor-pointer shadow-sm"
                           />
                           <button 
                             type="button" 
                             onClick={(e) => handleToggleFavorite(product.id, e)}
                             className={cn("p-1 rounded-md bg-black/40 backdrop-blur-md border border-white/20 text-white hover:text-yellow-400 transition-colors", favoriteProductIds.includes(product.id) && "text-yellow-400 fill-yellow-400")}
                           >
                             <Star className={cn("h-3 w-3", favoriteProductIds.includes(product.id) && "fill-current")} />
                           </button>
                        </div>

                        <div className="absolute top-1.5 left-1.5 flex items-center gap-1 z-10">
                           <DropdownMenu>
                             <DropdownMenuTrigger asChild>
                               <Button variant="ghost" size="icon" className="h-6 w-6 bg-black/30 text-white hover:bg-black/50 backdrop-blur-md border border-white/20 rounded-md">
                                 <MoreVertical className="h-3.5 w-3.5" />
                               </Button>
                             </DropdownMenuTrigger>
                             <DropdownMenuContent className="bg-card border-border text-foreground !z-[110]" dir="rtl">
                               <DropdownMenuItem onClick={() => handleEditClick(product)} className="gap-2 text-right justify-end hover:bg-muted cursor-pointer font-bold text-xs">
                                 {renderBoth('edit')} <Edit2 className="h-4 w-4 text-blue-400" />
                               </DropdownMenuItem>
                               <DropdownMenuItem onClick={() => setOnlineImageProduct(product)} className="gap-2 text-right justify-end hover:bg-amber-500/10 text-amber-500 cursor-pointer font-bold text-xs">
                                 <span>Find Image (ފޮޓޯ ހޯދާ)</span> <Sparkles className="h-4 w-4 text-amber-400" />
                               </DropdownMenuItem>
                               <DropdownMenuItem onClick={() => handleDeleteProduct(product.id)} className="gap-2 text-right justify-end hover:bg-red-500/10 text-red-500 cursor-pointer font-bold text-xs">
                                 {renderBoth('delete')} <Trash2 className="h-4 w-4" />
                               </DropdownMenuItem>
                             </DropdownMenuContent>
                           </DropdownMenu>

                           <Button 
                             variant="ghost" 
                             size="icon" 
                             title="Find Image Online (ފޮޓޯ ހޯދާ)" 
                             onClick={(e) => { e.stopPropagation(); setOnlineImageProduct(product); }}
                             className="h-6 w-6 bg-black/30 text-white hover:bg-amber-500 hover:text-white backdrop-blur-md border border-white/20 rounded-md transition-colors"
                           >
                             <Sparkles className="h-3 w-3 text-amber-400 hover:text-white" />
                           </Button>
                        </div>

                        {/* Status Badges Overlay */}
                        <div className="absolute bottom-1.5 right-1.5 flex flex-wrap gap-1 z-10 pointer-events-none">
                          {product.is_zero_tax ? (
                            <span className="bg-emerald-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm">
                              0% GST
                            </span>
                          ) : (
                            <span className="bg-blue-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm">
                              {settings.shop?.taxRate || 8}% GST
                            </span>
                          )}
                          {neverSold ? (
                            <span className="bg-purple-600/90 text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm">
                              Never Sold
                            </span>
                          ) : unsold30d ? (
                            <span className="bg-amber-600/90 text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm">
                              Unsold &gt;30d
                            </span>
                          ) : null}
                          {isMinusStock ? (
                            <span className="bg-red-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded shadow-sm animate-pulse">
                              Minus Stock
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="p-2.5 text-right cursor-pointer" onClick={() => handleEditClick(product)}>
                         <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="font-mono text-[9px] font-black text-primary bg-primary/10 border border-primary/25 px-1.5 py-0.5 rounded tracking-wider shrink-0 select-all" title={t('item_code') || "Item Code"}>
                              #{product.item_code || '---'}
                            </span>
                            {product.barcode && product.barcode !== product.item_code && (
                              <span className="text-[9px] font-mono text-muted-foreground/80 truncate max-w-[90px]" title={`Barcode: ${product.barcode}`}>
                                {product.barcode}
                              </span>
                            )}
                         </div>
                         <h3 className="text-xs font-black text-foreground leading-snug mb-0.5 truncate">{product.name_dv}</h3>
                         <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate font-mono">{product.name_en}</p>
                         
                         <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-border/50">
                            <div className="text-right">
                              <div className="flex items-center gap-1 justify-end">
                                <span className="text-xs font-black text-primary font-mono">{settings.shop.currency} {product.price.toFixed(2)}</span>
                                {product.is_zero_tax ? (
                                  <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[8px] font-black px-1 py-0 h-3.5">
                                    0%
                                  </Badge>
                                ) : (
                                  <Badge className="bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 text-[8px] font-black px-1 py-0 h-3.5">
                                    {settings.shop?.taxRate || 8}%
                                  </Badge>
                                )}
                              </div>
                              {product.cost_price && product.cost_price > 0 ? (
                                <span className="text-[9px] font-bold text-muted-foreground block font-mono">
                                  Cost: {settings.shop.currency} {product.cost_price.toFixed(2)}
                                </span>
                              ) : (
                                <span className="text-[8px] text-muted-foreground/60 block">No Cost Set</span>
                              )}
                            </div>
                            <div className="flex flex-col items-end">
                              <span className={cn(
                                "text-[9px] font-black px-1.5 py-0.5 rounded font-mono",
                                isMinusStock 
                                  ? "bg-red-500/20 text-red-500 border border-red-500/30" 
                                  : currentStock < 10 
                                    ? "bg-orange-500/15 text-orange-500" 
                                    : "bg-muted text-muted-foreground"
                              )}>
                                {currentStock} PCS
                              </span>
                              {neverUpdated && (
                                <span className="text-[8px] text-zinc-400 mt-0.5 font-bold">Unstocked</span>
                              )}
                            </div>
                         </div>
                      </div>
                   </CardContent>
                 </Card>
               );
            })}
          </div>
        ) : (
          <Card className="bg-card border-border rounded-3xl overflow-hidden mb-6 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-right" dir="rtl">
                <thead>
                  <tr className="border-b border-border bg-muted/70 select-none">
                    <th className="p-3.5 text-center w-12">
                      <input 
                        type="checkbox" 
                        checked={isAllFilteredSelected} 
                        onChange={handleSelectAllFiltered}
                        className="h-4 w-4 rounded accent-primary cursor-pointer"
                        title="Select All"
                      />
                    </th>
                    <th 
                      onClick={() => handleToggleSort('name')}
                      className="p-3.5 text-[10px] font-black text-muted-foreground uppercase tracking-widest cursor-pointer hover:text-primary transition-colors group"
                      title="Sort by Name"
                    >
                      <div className="flex items-center gap-1.5 justify-end">
                        <span>Product Item</span>
                        {getSortIcon('name')}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleToggleSort('activity')}
                      className="p-3.5 text-[10px] font-black text-muted-foreground uppercase tracking-widest cursor-pointer hover:text-primary transition-colors group"
                      title="Sort by Status / Activity"
                    >
                      <div className="flex items-center gap-1.5 justify-end">
                        <span>Status / Activity</span>
                        {getSortIcon('activity')}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleToggleSort('code')}
                      className="p-3.5 text-[10px] font-black text-muted-foreground uppercase tracking-widest cursor-pointer hover:text-primary transition-colors group"
                      title="Sort by Item Code"
                    >
                      <div className="flex items-center gap-1.5 justify-end">
                        <span>Item Code</span>
                        {getSortIcon('code')}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleToggleSort('price')}
                      className="p-3.5 text-[10px] font-black text-muted-foreground uppercase tracking-widest cursor-pointer hover:text-primary transition-colors group"
                      title="Sort by Price"
                    >
                      <div className="flex items-center gap-1.5 justify-end">
                        <span>Selling / Cost</span>
                        {getSortIcon('price')}
                      </div>
                    </th>
                    <th 
                      onClick={() => handleToggleSort('stock')}
                      className="p-3.5 text-[10px] font-black text-muted-foreground uppercase tracking-widest cursor-pointer hover:text-primary transition-colors group"
                      title="Sort by Stock Level"
                    >
                      <div className="flex items-center gap-1.5 justify-end">
                        <span>Stock Level</span>
                        {getSortIcon('stock')}
                      </div>
                    </th>
                    <th className="p-3.5 text-[10px] font-black text-muted-foreground uppercase tracking-widest text-center w-24">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {displayProducts.map((product) => {
                    const isSelected = selectedProductIds.includes(product.id);
                    const neverSold = isNeverSold(product.id);
                    const unsold30d = isUnsoldIn30Days(product.id);
                    const currentStock = Number(product.stock_shop) || 0;
                    const isMinusStock = currentStock < 0;

                    return (
                      <tr key={product.id} className={cn("hover:bg-muted/40 transition-colors", isSelected && "bg-primary/5")}>
                        <td className="p-3.5 text-center">
                          <input 
                            type="checkbox" 
                            checked={isSelected} 
                            onChange={() => handleSelectProduct(product.id)}
                            className="h-4 w-4 rounded accent-primary cursor-pointer"
                          />
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-3 justify-end">
                            <div className="text-right">
                              <p className="font-black text-foreground text-sm">{product.name_dv}</p>
                              <p className="text-xs font-bold text-muted-foreground font-mono">{product.name_en}</p>
                            </div>
                            <div className="h-10 w-10 rounded-xl bg-muted border border-border flex items-center justify-center overflow-hidden shrink-0">
                               {product.image ? (
                                 <img 
                                   src={getAdaptedImageUrl(product.image, product.name_en || product.name_dv, product.item_code)} 
                                   className="w-full h-full object-cover" 
                                   onError={(e) => {
                                     (e.target as HTMLImageElement).src = generatePlaceholderImage(product.name_en || product.name_dv, product.item_code);
                                   }}
                                 />
                               ) : (
                                 <Package className="h-4 w-4 text-muted-foreground/50" />
                               )}
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className="flex flex-wrap gap-1 justify-end">
                            {neverSold ? (
                              <Badge className="bg-purple-500/15 text-purple-400 border-purple-500/30 text-[9px] font-black">
                                Never Sold (ނުވިކޭ)
                              </Badge>
                            ) : unsold30d ? (
                              <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 text-[9px] font-black">
                                Unsold &gt;30d
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[9px] font-black">
                                Active Seller
                              </Badge>
                            )}
                            {isNeverUpdatedStock(product) && (
                              <Badge className="bg-zinc-500/20 text-zinc-300 border-zinc-500/30 text-[9px] font-black">
                                Never Stocked
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="p-3.5 font-mono text-xs text-muted-foreground">{product.item_code}</td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-1.5 justify-end">
                            <span className="font-black text-primary font-mono text-sm">
                              {settings.shop.currency} {product.price.toFixed(2)}
                            </span>
                            {product.is_zero_tax ? (
                              <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black px-1.5 py-0">
                                0% GST
                              </Badge>
                            ) : (
                              <Badge className="bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 text-[9px] font-black px-1.5 py-0">
                                {settings.shop?.taxRate || 8}% GST
                              </Badge>
                            )}
                          </div>
                          {product.cost_price && product.cost_price > 0 && (
                            <div className="text-[10px] text-muted-foreground font-bold font-mono">
                              Cost: {settings.shop.currency} {product.cost_price.toFixed(2)}
                            </div>
                          )}
                        </td>
                        <td className="p-3.5">
                           <Badge className={cn(
                             "font-mono font-black text-xs px-2.5 py-0.5 rounded-lg border",
                             isMinusStock 
                               ? "bg-red-500/20 text-red-500 border-red-500/40 animate-pulse" 
                               : currentStock < 10 
                                 ? "bg-orange-500/20 text-orange-400 border-orange-500/30" 
                                 : "bg-muted text-foreground border-border"
                           )}>
                              {currentStock} PCS
                           </Badge>
                        </td>
                        <td className="p-3.5">
                          <div className="flex justify-center gap-1.5">
                             <Button variant="ghost" size="icon" title="Find Image Online (ފޮޓޯ ހޯދާ)" onClick={() => setOnlineImageProduct(product)} className="h-8 w-8 text-amber-400 hover:bg-amber-500/10 rounded-lg">
                               <Sparkles className="h-4 w-4" />
                             </Button>
                             <Button variant="ghost" size="icon" onClick={() => handleEditClick(product)} className="h-8 w-8 text-blue-400 hover:bg-blue-500/10 rounded-lg"><Edit2 className="h-4 w-4" /></Button>
                             <Button variant="ghost" size="icon" onClick={() => handleDeleteProduct(product.id)} className="h-8 w-8 text-red-400 hover:bg-red-500/10 rounded-lg"><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {visibleCount < filteredProducts.length && (
          <div className="flex justify-center py-6">
            <Button 
              onClick={() => setVisibleCount(prev => prev + 30)}
              variant="outline"
              className="bg-muted border-border hover:bg-muted/80 px-8 h-11 rounded-xl text-xs font-black uppercase tracking-widest"
            >
              Load More Products ({filteredProducts.length - visibleCount} remaining)
            </Button>
          </div>
        )}
      </ScrollArea>

      {/* Main Admin Bulk Delete Confirmation Modal */}
      <Dialog open={isBulkDeleteDialogOpen} onOpenChange={setIsBulkDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[480px] w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto font-faruma apple-glass-dialog border-white/20 dark:border-white/10 text-foreground text-right p-6 sm:p-7 shadow-2xl rounded-3xl box-border [&>button]:left-4 [&>button]:right-auto" dir="rtl">
          <DialogHeader className="pb-3 text-right space-y-2 border-b border-white/10 dark:border-white/5 pl-10">
            <DialogTitle className="text-xl font-black text-red-500 flex items-center justify-end gap-2.5">
              <span>Bulk Delete Confirmation (ޑިލީޓް ކުރުމުގެ ހުއްދަ)</span>
              <ShieldAlert className="h-6 w-6 text-red-500 shrink-0" />
            </DialogTitle>
            <DialogDescription className="text-muted-foreground text-xs leading-relaxed text-right pt-1">
              You are about to permanently delete <strong className="text-foreground font-black">{selectedProductIds.length}</strong> selected products from the inventory database. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <div className="p-4 bg-red-500/10 border border-red-500/25 rounded-2xl my-2 text-right space-y-2 backdrop-blur-md">
            <div className="flex items-center justify-between text-xs font-black text-red-500">
              <span className="font-mono">{selectedProductIds.length} Products</span>
              <span>Total To Delete:</span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-normal">
              Any future sales reports will keep past aggregated totals, but these products will no longer appear in the POS or stock tabs.
            </p>
          </div>

          <DialogFooter className="flex sm:flex-row flex-row-reverse gap-2.5 mt-3 pt-3 border-t border-white/10 dark:border-white/5 space-x-0 sm:space-x-0 w-full">
            <Button
              type="button"
              variant="destructive"
              onClick={handleExecuteBulkDelete}
              disabled={isBulkDeleting}
              className="flex-1 bg-red-600 hover:bg-red-500 text-white font-black h-11 rounded-2xl shadow-lg shadow-red-600/25 text-xs uppercase gap-2 active:scale-[0.98] transition-all"
            >
              <Trash2 className="h-4 w-4" />
              <span>{isBulkDeleting ? 'Deleting Products...' : `Yes, Delete ${selectedProductIds.length} Products`}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsBulkDeleteDialogOpen(false)}
              className="flex-1 text-foreground hover:bg-white/10 h-11 rounded-2xl border-white/20 dark:border-white/10 text-xs font-bold active:scale-[0.98] transition-all"
            >
              Cancel (ކެންސަލް)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProductDialog 
        isOpen={isDialogOpen} 
        onClose={() => setIsDialogOpen(false)} 
        product={editingProduct} 
        onSave={handleSaveProduct} 
      />
      
      <ExcelImportDialog
        isOpen={isImportDialogOpen}
        onClose={() => setIsImportDialogOpen(false)}
      />

      {onlineImageProduct && (
        <OnlineImageSearchDialog
          isOpen={!!onlineImageProduct}
          onClose={() => setOnlineImageProduct(null)}
          productName={onlineImageProduct.name_en || onlineImageProduct.name_dv || ''}
          barcode={onlineImageProduct.barcode || onlineImageProduct.item_code || ''}
          onSelectImage={handleOnlineImageSelectForProduct}
        />
      )}
    </div>
  );
};

export default Products;