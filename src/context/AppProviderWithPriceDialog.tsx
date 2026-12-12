import React, { useState, useEffect } from 'react';
import { AppContextProvider, ProductPriceUpdate, useAppContext } from '@/context/AppContext';
import PriceFixDialog from '@/components/PriceFixDialog';

const PRICE_FIX_DISMISSALS_KEY = 'pos_price_fix_dismissals';
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface PriceFixDismissEntry {
    costPrice: number;
    mode: 'week' | 'until_cost_change';
    until: number;
}

const loadPriceFixDismissals = (): Record<string, PriceFixDismissEntry> => {
    try {
        const raw = localStorage.getItem(PRICE_FIX_DISMISSALS_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
};

const savePriceFixDismissal = (
    productId: string,
    costPrice: number,
    mode: 'week' | 'until_cost_change'
) => {
    try {
        const map = loadPriceFixDismissals();
        map[productId] = {
            costPrice: Number(costPrice),
            mode,
            until: mode === 'until_cost_change' ? Number.MAX_SAFE_INTEGER : Date.now() + ONE_WEEK_MS,
        };
        localStorage.setItem(PRICE_FIX_DISMISSALS_KEY, JSON.stringify(map));
    } catch {
        // Ignore storage errors
    }
};

// Internal component that has access to AppContext
const PriceFixDialogManager: React.FC = () => {
    const { products, updateProduct } = useAppContext();
    const [priceUpdateQueue, setPriceUpdateQueue] = useState<ProductPriceUpdate[]>([]);
    const [currentPriceUpdate, setCurrentPriceUpdate] = useState<ProductPriceUpdate | null>(null);

    // Listen for products that need price updates (respecting 1-week snooze and "until cost price changes" dismissals)
    useEffect(() => {
        const dismissals = loadPriceFixDismissals();
        const now = Date.now();
        const queuedIds = new Set<string>([
            ...priceUpdateQueue.map(q => q.product.id),
            ...(currentPriceUpdate ? [currentPriceUpdate.product.id] : []),
        ]);

        const productsNeedingUpdate = products.filter(p => {
            if (!p.cost_price || p.cost_price === 0) return false;
            const minSellingPrice = p.cost_price * 1.2;
            if (p.price >= minSellingPrice) return false;
            if (queuedIds.has(p.id)) return false;

            const entry = dismissals[p.id];
            if (entry && Math.abs(Number(p.cost_price) - Number(entry.costPrice)) < 0.001) {
                if (entry.mode === 'until_cost_change') return false;
                if (entry.mode === 'week' && now < Number(entry.until || 0)) return false;
            }
            return true;
        });

        if (productsNeedingUpdate.length > 0 && priceUpdateQueue.length === 0 && !currentPriceUpdate) {
            const updates: ProductPriceUpdate[] = productsNeedingUpdate.map(p => ({
                product: p,
                newCostPrice: p.cost_price!,
                currentSellingPrice: p.price,
                recommendedSellingPrice: p.cost_price! * 1.2
            }));
            setPriceUpdateQueue(updates);
        }
    }, [products]);

    // Show next price update dialog
    useEffect(() => {
        if (priceUpdateQueue.length > 0 && !currentPriceUpdate) {
            setCurrentPriceUpdate(priceUpdateQueue[0]);
        }
    }, [priceUpdateQueue, currentPriceUpdate]);

    const handleConfirm = (productId: string, newPrice: number) => {
        const product = products.find(p => p.id === productId);
        if (product) {
            savePriceFixDismissal(productId, currentPriceUpdate?.newCostPrice ?? Number(product.cost_price || 0), 'until_cost_change');
            updateProduct({ ...product, price: newPrice });
        }

        // Remove from queue and show next
        setPriceUpdateQueue(prev => prev.slice(1));
        setCurrentPriceUpdate(null);
    };

    const handleCancel = (dontShowUntilCostChange: boolean) => {
        if (currentPriceUpdate) {
            savePriceFixDismissal(
                currentPriceUpdate.product.id,
                currentPriceUpdate.newCostPrice,
                dontShowUntilCostChange ? 'until_cost_change' : 'week'
            );
        }
        // Skip this product and show next
        setPriceUpdateQueue(prev => prev.slice(1));
        setCurrentPriceUpdate(null);
    };

    return (
        <PriceFixDialog
            isOpen={currentPriceUpdate !== null}
            priceUpdate={currentPriceUpdate}
            onConfirm={handleConfirm}
            onCancel={handleCancel}
        />
    );
};

// Wrapper component that provides both AppContext and PriceFixDialog
export const AppProviderWithPriceDialog: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    return (
        <AppContextProvider>
            {children}
            <PriceFixDialogManager />
        </AppContextProvider>
    );
};
