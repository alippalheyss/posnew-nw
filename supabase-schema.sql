-- MVPOS Supabase Database Schema
-- Run this script in your Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create users table (extends auth.users)
CREATE TABLE IF NOT EXISTS public.users (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    name_en TEXT NOT NULL,
    name_dv TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'cashier')),
    permissions JSONB NOT NULL DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_login TIMESTAMP WITH TIME ZONE
);

-- Create products table
CREATE TABLE IF NOT EXISTS public.products (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    name_dv TEXT NOT NULL,
    name_en TEXT NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    cost_price DECIMAL(10, 2),
    last_purchase_date TIMESTAMP WITH TIME ZONE,
    image TEXT,
    barcode TEXT,
    item_code TEXT UNIQUE NOT NULL,
    expiry_date DATE,
    stock_shop INTEGER NOT NULL DEFAULT 0,
    stock_godown INTEGER NOT NULL DEFAULT 0,
    category TEXT,
    is_zero_tax BOOLEAN NOT NULL DEFAULT false,
    units JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create customers table
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name_dv TEXT NOT NULL,
    name_en TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    credit_limit DECIMAL(10, 2) NOT NULL DEFAULT 0,
    loyalty_points INTEGER NOT NULL DEFAULT 0,
    outstanding_balance DECIMAL(10, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create settlements table
CREATE TABLE IF NOT EXISTS public.settlements (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    customer_id UUID REFERENCES public.customers(id) ON DELETE CASCADE NOT NULL,
    amount_paid DECIMAL(10, 2) NOT NULL,
    date TIMESTAMP WITH TIME ZONE NOT NULL,
    previous_outstanding DECIMAL(10, 2) NOT NULL,
    new_outstanding DECIMAL(10, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create sales table
CREATE TABLE IF NOT EXISTS public.sales (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    date TIMESTAMP WITH TIME ZONE NOT NULL,
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    items JSONB NOT NULL,
    grand_total DECIMAL(10, 2) NOT NULL,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'credit', 'card', 'mobile')),
    paid_amount DECIMAL(10, 2),
    balance DECIMAL(10, 2),
    invoice_number TEXT,
    split_details JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create vendors table
CREATE TABLE IF NOT EXISTS public.vendors (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name_dv TEXT NOT NULL,
    name_en TEXT NOT NULL,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    tin_number TEXT,
    address TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create purchases table
CREATE TABLE IF NOT EXISTS public.purchases (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    date TIMESTAMP WITH TIME ZONE NOT NULL,
    vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
    bill_number TEXT,
    amount DECIMAL(10, 2) NOT NULL,
    gst_amount DECIMAL(10, 2) NOT NULL,
    description TEXT,
    items JSONB,
    subtotal DECIMAL(10, 2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create settings table
CREATE TABLE IF NOT EXISTS public.settings (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    settings JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, category)
);

-- Allow app-level shared settings (like app_users, bank alerts) without requiring an auth.users FK
ALTER TABLE public.settings ALTER COLUMN user_id DROP NOT NULL;

-- Create expenses table
CREATE TABLE IF NOT EXISTS public.expenses (
    id TEXT PRIMARY KEY DEFAULT uuid_generate_v4()::text,
    date DATE NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'cash',
    reference_number TEXT,
    notes TEXT,
    recorded_by TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_item_code ON public.products(item_code);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_customers_code ON public.customers(code);
CREATE INDEX IF NOT EXISTS idx_sales_date ON public.sales(date);
CREATE INDEX IF NOT EXISTS idx_sales_customer_id ON public.sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_settlements_customer_id ON public.settlements(customer_id);
CREATE INDEX IF NOT EXISTS idx_purchases_vendor_id ON public.purchases(vendor_id);
CREATE INDEX IF NOT EXISTS idx_purchases_date ON public.purchases(date);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expenses(category);

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_customers_updated_at BEFORE UPDATE ON public.customers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_vendors_updated_at BEFORE UPDATE ON public.vendors
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_settings_updated_at BEFORE UPDATE ON public.settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- Create RLS policies (allow authenticated users to access all data)
-- Note: You may want to customize these policies based on your security requirements

-- Users policies
DROP POLICY IF EXISTS "Allow authenticated users to read users" ON public.users;
CREATE POLICY "Allow authenticated users to read users" ON public.users
    FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated users to update their own user" ON public.users;
CREATE POLICY "Allow authenticated users to update their own user" ON public.users
    FOR UPDATE USING (auth.uid() = id);

-- Products policies
DROP POLICY IF EXISTS "Allow authenticated users full access to products" ON public.products;
CREATE POLICY "Allow authenticated users full access to products" ON public.products
    FOR ALL USING (auth.role() = 'authenticated');

-- Customers policies
DROP POLICY IF EXISTS "Allow authenticated users full access to customers" ON public.customers;
DROP POLICY IF EXISTS "Allow all access to customers" ON public.customers;
CREATE POLICY "Allow all access to customers" ON public.customers
    FOR ALL USING (true) WITH CHECK (true);

-- Settlements policies
DROP POLICY IF EXISTS "Allow authenticated users full access to settlements" ON public.settlements;
CREATE POLICY "Allow authenticated users full access to settlements" ON public.settlements
    FOR ALL USING (auth.role() = 'authenticated');

-- Sales policies
DROP POLICY IF EXISTS "Allow authenticated users full access to sales" ON public.sales;
CREATE POLICY "Allow authenticated users full access to sales" ON public.sales
    FOR ALL USING (auth.role() = 'authenticated');

-- Vendors policies
DROP POLICY IF EXISTS "Allow authenticated users full access to vendors" ON public.vendors;
DROP POLICY IF EXISTS "Allow all access to vendors" ON public.vendors;
CREATE POLICY "Allow all access to vendors" ON public.vendors
    FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.vendors TO anon, authenticated;

-- Purchases policies
DROP POLICY IF EXISTS "Allow authenticated users full access to purchases" ON public.purchases;
DROP POLICY IF EXISTS "Allow all access to purchases" ON public.purchases;
CREATE POLICY "Allow all access to purchases" ON public.purchases
    FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.purchases TO anon, authenticated;

-- Expenses policies
DROP POLICY IF EXISTS "Allow authenticated users full access to expenses" ON public.expenses;
CREATE POLICY "Allow authenticated users full access to expenses" ON public.expenses
    FOR ALL USING (auth.role() = 'authenticated');

-- Settings policies
DROP POLICY IF EXISTS "Allow public read access to shop settings" ON public.settings;
DROP POLICY IF EXISTS "Allow users to read their own settings" ON public.settings;
DROP POLICY IF EXISTS "Allow users to insert their own settings" ON public.settings;
DROP POLICY IF EXISTS "Allow users to update their own settings" ON public.settings;
DROP POLICY IF EXISTS "Allow all access to settings" ON public.settings;
CREATE POLICY "Allow all access to settings" ON public.settings
    FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.settings TO anon, authenticated;

-- Create a function to handle new user creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (id, username, name_en, name_dv, role, permissions, is_active)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'name_en', 'User'),
        COALESCE(NEW.raw_user_meta_data->>'name_dv', 'ޔޫޒަރ'),
        COALESCE(NEW.raw_user_meta_data->>'role', 'cashier'),
        COALESCE(NEW.raw_user_meta_data->>'permissions', '{}')::jsonb,
        true
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for new user creation
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Create expenses table
CREATE TABLE IF NOT EXISTS public.expenses (
    id TEXT PRIMARY KEY,
    date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    payment_method TEXT DEFAULT 'cash',
    reference_number TEXT,
    notes TEXT,
    recorded_by TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to expenses" ON public.expenses;
CREATE POLICY "Allow all access to expenses" ON public.expenses FOR ALL USING (true) WITH CHECK (true);

-- Create transfer_slips table
CREATE TABLE IF NOT EXISTS public.transfer_slips (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    customer_id UUID REFERENCES public.customers(id) ON DELETE CASCADE,
    telegram_chat_id BIGINT NOT NULL,
    customer_name TEXT,
    customer_phone TEXT,
    file_id TEXT NOT NULL,
    file_url TEXT,
    caption TEXT,
    suggested_amount DECIMAL(10, 2),
    settled_amount DECIMAL(10, 2),
    status TEXT NOT NULL DEFAULT 'pending',
    settlement_id TEXT,
    rejection_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transfer_slips_status ON public.transfer_slips(status);
CREATE INDEX IF NOT EXISTS idx_transfer_slips_customer ON public.transfer_slips(customer_id);

ALTER TABLE public.transfer_slips ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to transfer_slips" ON public.transfer_slips;
CREATE POLICY "Allow all access to transfer_slips" ON public.transfer_slips FOR ALL USING (true) WITH CHECK (true);

-- Grant necessary permissions
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- Storage Bucket Setup for CDN-Cached Product Images (Drastically reduces database egress)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public Access for Product Images'
    ) THEN
        CREATE POLICY "Public Access for Product Images" ON storage.objects FOR SELECT USING (bucket_id = 'product-images');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Allow Upload to Product Images'
    ) THEN
        CREATE POLICY "Allow Upload to Product Images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'product-images');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Allow Update to Product Images'
    ) THEN
        CREATE POLICY "Allow Update to Product Images" ON storage.objects FOR UPDATE USING (bucket_id = 'product-images');
    END IF;
END $$;

-- ==============================================================================
-- Analytics & Reporting RPC Functions (Server-Side Aggregations)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_sales_summary(
    p_start_date TIMESTAMP WITH TIME ZONE,
    p_end_date TIMESTAMP WITH TIME ZONE
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    result JSON;
BEGIN
    SELECT json_build_object(
        'total_gross_sales', COALESCE(ROUND(SUM(grand_total)::numeric, 2), 0),
        'taxable_amount', COALESCE(ROUND(SUM(grand_total / 1.08)::numeric, 2), 0),
        'gst_amount', COALESCE(ROUND(SUM(grand_total - (grand_total / 1.08))::numeric, 2), 0),
        'transaction_count', COUNT(*),
        'cash_total', COALESCE(ROUND(SUM(grand_total) FILTER (WHERE LOWER(payment_method) = 'cash')::numeric, 2), 0),
        'card_total', COALESCE(ROUND(SUM(grand_total) FILTER (WHERE LOWER(payment_method) = 'card')::numeric, 2), 0),
        'transfer_total', COALESCE(ROUND(SUM(grand_total) FILTER (WHERE LOWER(payment_method) = 'mobile' OR LOWER(payment_method) = 'transfer')::numeric, 2), 0),
        'credit_total', COALESCE(ROUND(SUM(grand_total) FILTER (WHERE LOWER(payment_method) = 'credit')::numeric, 2), 0),
        'average_transaction_value', CASE 
            WHEN COUNT(*) > 0 THEN ROUND((SUM(grand_total) / COUNT(*))::numeric, 2) 
            ELSE 0 
        END
    )
    INTO result
    FROM public.sales
    WHERE date >= p_start_date AND date <= p_end_date;

    RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_sales_summary(TIMESTAMP WITH TIME ZONE, TIMESTAMP WITH TIME ZONE) TO anon, authenticated;

-- Success message
DO $$
BEGIN
    RAISE NOTICE 'MVPOS database schema created successfully!';
END $$;
