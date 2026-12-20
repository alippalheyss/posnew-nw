"use client";

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { ChevronDown, ChevronUp, Upload, Download, Image as ImageIcon, Trash2, Settings, Landmark, Monitor, Layout, FileText, Printer, Building2, X, Edit, UserPlus, Shield, Database, Languages, Palette, Globe, CreditCard, Receipt, Percent, LogOut, Gift, Clock, Users, CheckCircle2, Copy, ExternalLink, RefreshCw, Loader2, Send, Moon, BellRing, Cloud, Plus, Sparkles } from 'lucide-react';
import { DAY_ORDER, DEFAULT_WEEKLY_OPENING_HOURS } from '@/services/onlineShopService';
import { testTelegramBot, setTelegramWebhook, getTelegramWebhookInfo, deleteTelegramWebhook, setBotCommands, BOT_COMMANDS, TelegramBotInfo, DEFAULT_TELEGRAM_BOT_TOKEN, DEFAULT_TELEGRAM_BOT_USERNAME, sendTelegramMessage, sendNightlyExecutiveBriefing } from '@/services/telegramService';
import { showSuccess, showError } from '@/utils/toast';
import { cn } from '@/lib/utils';
import { supabase, supabaseUrl } from '@/lib/supabase';
import { useAppContext } from '@/context/AppContext';
import { useAuth, User } from '@/context/AuthContext';
import UserDialog from '@/components/UserDialog';
import CustomerDisplayOfferDialog from '@/components/CustomerDisplayOfferDialog';
import { CustomerDisplayOffer } from '@/context/AppContext';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useNavigate } from 'react-router-dom';
import { PWAInstallButton } from '@/components/PWAInstallButton';
import PosShortcutSettings from '@/components/PosShortcutSettings';


const Admin = () => {
  const { t, i18n } = useTranslation();
  const { settings, updateSettings, clearAllData, sales, customers, products, vendors, purchases, setProducts, setCustomers, setSales, setVendors } = useAppContext();
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();

  const shopSettings = settings.shop;
  const accountingSettings = settings.accounting;
  const softwareSettings = settings.software;
  const generalSettings = settings.general;
  const reportSettings = settings.reports;
  const printingSettings = settings.printing;
  const telegramSettings = settings.telegram || {
    botToken: DEFAULT_TELEGRAM_BOT_TOKEN,
    botUsername: DEFAULT_TELEGRAM_BOT_USERNAME,
    autoSendPaymentReceipts: true,
    autoSendSaleReceipts: false,
    webhookUrl: '',
    ownerChatId: '',
    autoExecutiveBriefing: true,
    autoCreditReminderThreshold: true,
    creditReminderThresholdPct: 90,
    autoMonthlyCreditReminder: true,
  };

  const [botInfo, setBotInfo] = useState<TelegramBotInfo | null>(null);
  const [isTestingBot, setIsTestingBot] = useState(false);
  const [isSendingTestBriefing, setIsSendingTestBriefing] = useState(false);
  const [closedMessageDraft, setClosedMessageDraft] = useState(shopSettings.onlineShopClosedMessage || '');
  const [isEditingClosedMsg, setIsEditingClosedMsg] = useState(false);

  useEffect(() => {
    if (!isEditingClosedMsg) {
      setClosedMessageDraft(shopSettings.onlineShopClosedMessage || '');
    }
  }, [shopSettings.onlineShopClosedMessage, isEditingClosedMsg]);
  const [webhookUrlInput, setWebhookUrlInput] = useState(telegramSettings.webhookUrl || 'https://uooqzukgdzxlvhqggmwa.supabase.co/functions/v1/telegram-webhook');
  const [isRegisteringWebhook, setIsRegisteringWebhook] = useState(false);

  // Cloudflare CDN State & Helper
  const [testingCdn, setTestingCdn] = useState(false);
  const [cdnTestResult, setCdnTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const currentOrigin = supabaseUrl || "https://uooqzukgdzxlvhqggmwa.supabase.co";
  const CLOUDFLARE_WORKER_CODE = `export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const SUPABASE_ORIGIN = "${currentOrigin}";
    const targetUrl = SUPABASE_ORIGIN + url.pathname + url.search;

    const response = await fetch(targetUrl, {
      method: request.method,
      headers: request.headers,
      cf: {
        cacheEverything: true,
        cacheTtl: 31536000,
      }
    });

    const newHeaders = new Headers(response.headers);
    newHeaders.set("Cache-Control", "public, max-age=31536000, immutable");
    newHeaders.set("Access-Control-Allow-Origin", "*");

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: newHeaders,
    });
  }
};`;

  const REALTIME_SQL_SCRIPT = `-- Enable Supabase Realtime for Multi-Computer Live Sync
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sales') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sales;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'vendors') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.vendors;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'transfer_slips') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transfer_slips;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'purchases') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.purchases;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'products') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'customers') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.customers;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'settlements') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.settlements;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'expenses') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.expenses;
  END IF;
END $$;

ALTER TABLE public.sales REPLICA IDENTITY FULL;
ALTER TABLE public.vendors REPLICA IDENTITY FULL;
ALTER TABLE public.transfer_slips REPLICA IDENTITY FULL;
ALTER TABLE public.purchases REPLICA IDENTITY FULL;
ALTER TABLE public.products REPLICA IDENTITY FULL;
ALTER TABLE public.customers REPLICA IDENTITY FULL;
ALTER TABLE public.settlements REPLICA IDENTITY FULL;
ALTER TABLE public.expenses REPLICA IDENTITY FULL;`;

  const handleTestCloudflareCdn = async () => {
    const rawUrl = softwareSettings.storageCdnUrl?.trim();
    if (!rawUrl) {
      showError('Please enter your Cloudflare Worker URL first');
      return;
    }
    if (rawUrl.includes('<') || rawUrl.includes('>') || rawUrl.includes('your-subdomain')) {
      showError('Please replace <your-subdomain> with your actual Cloudflare subdomain');
      return;
    }
    try {
      setTestingCdn(true);
      setCdnTestResult(null);
      const cleanUrl = rawUrl.replace(/\/$/, '');
      const testEndpoint = `${cleanUrl}/storage/v1/object/public/product-images/`;
      const res = await fetch(testEndpoint, { method: 'HEAD', mode: 'cors' });
      if (res.ok || res.status === 200 || res.status === 400 || res.status === 404) {
        setCdnTestResult({ success: true, message: 'Cloudflare Worker is online and routing to Supabase Storage!' });
        showSuccess('Cloudflare CDN connected successfully! ☁️');
      } else {
        setCdnTestResult({ success: false, message: `Worker responded with HTTP status ${res.status}` });
      }
    } catch (err: any) {
      setCdnTestResult({ success: false, message: `Could not connect: ${err.message || 'Network error'}` });
      showError('Could not reach Cloudflare Worker. Please check the URL.');
    } finally {
      setTestingCdn(false);
    }
  };

  const TelegramIcon = ({ className }: { className?: string }) => (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
    </svg>
  );

  const handleTestBot = async () => {
    try {
      setIsTestingBot(true);
      const res = await testTelegramBot(telegramSettings.botToken);
      if (res.ok && res.bot) {
        setBotInfo(res.bot);
        showSuccess(`Bot verified: @${res.bot.username} (${res.bot.first_name})`);
      } else {
        showError(res.error || 'Failed to authenticate bot');
      }
    } catch (err: any) {
      showError(err.message || 'Error testing bot');
    } finally {
      setIsTestingBot(false);
    }
  };

  const handleTestBriefing = async () => {
    const groupChat = groupChatIdInput || shopSettings?.telegramGroupChatId || telegramSettings.ownerChatId;
    if (!groupChat) {
      showError('Please configure or link the "B BACK" Telegram Group Chat ID first');
      return;
    }
    setIsSendingTestBriefing(true);
    try {
      const allSettlements = (customers || []).flatMap(c => c.settlement_history || []);
      const res = await sendNightlyExecutiveBriefing({
        chatId: groupChat,
        sales: sales || [],
        settlements: allSettlements,
        shopSettings: settings.shop,
        token: telegramSettings.botToken,
      });
      if (res?.ok) {
        showSuccess('Test Store Close Briefing sent to B BACK Telegram group! 📊');
      } else {
        showError(res?.description || 'Failed to send test briefing');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to send test briefing');
    } finally {
      setIsSendingTestBriefing(false);
    }
  };

  const handleRegisterWebhook = async () => {
    if (!webhookUrlInput.trim()) {
      showError('Please enter a valid webhook URL');
      return;
    }
    try {
      setIsRegisteringWebhook(true);
      const res = await setTelegramWebhook(webhookUrlInput, telegramSettings.botToken);
      if (res.ok) {
        showSuccess('Webhook successfully registered with Telegram! 🚀');
        handleSettingsChange('telegram', 'webhookUrl', webhookUrlInput);
      } else {
        showError(res.description || 'Failed to register webhook');
      }
    } catch (err: any) {
      showError(err.message || 'Error registering webhook');
    } finally {
      setIsRegisteringWebhook(false);
    }
  };

  const [webhookLiveUrl, setWebhookLiveUrl] = useState<string | null>(null);
  const [isLoadingWebhookStatus, setIsLoadingWebhookStatus] = useState(false);

  const fetchWebhookStatus = async () => {
    try {
      setIsLoadingWebhookStatus(true);
      const res = await getTelegramWebhookInfo(telegramSettings.botToken);
      if (res.ok) {
        setWebhookLiveUrl(res.url || '');
      }
    } catch (e) {
      // silent
    } finally {
      setIsLoadingWebhookStatus(false);
    }
  };

  const handleActivateVercelWebhook = async () => {
    if (typeof window === 'undefined') return;
    const autoUrl = `${window.location.origin}/api/telegram-webhook`;
    setWebhookUrlInput(autoUrl);
    try {
      setIsRegisteringWebhook(true);
      const res = await setTelegramWebhook(autoUrl, telegramSettings.botToken);
      if (res.ok) {
        showSuccess('24/7 Cloud Webhook successfully activated! 🚀');
        setWebhookLiveUrl(autoUrl);
        handleSettingsChange('telegram', 'webhookUrl', autoUrl);
      } else {
        showError(res.description || 'Failed to activate webhook');
      }
    } catch (err: any) {
      showError(err.message || 'Error registering webhook');
    } finally {
      setIsRegisteringWebhook(false);
    }
  };

  const handleDeleteWebhook = async () => {
    try {
      setIsRegisteringWebhook(true);
      const res = await deleteTelegramWebhook(telegramSettings.botToken);
      if (res.ok) {
        showSuccess('Switched to Live Browser Polling mode! 🟡');
        setWebhookLiveUrl('');
        handleSettingsChange('telegram', 'webhookUrl', '');
      } else {
        showError(res.description || 'Failed to switch mode');
      }
    } catch (err: any) {
      showError(err.message || 'Error deleting webhook');
    } finally {
      setIsRegisteringWebhook(false);
    }
  };

  const [isSyncingCommands, setIsSyncingCommands] = useState(false);

  const handleSyncCommands = async () => {
    try {
      setIsSyncingCommands(true);
      const res = await setBotCommands(telegramSettings.botToken);
      if (res.ok) {
        showSuccess('Telegram bot menu commands successfully configured! 🤖');
      } else {
        showError('Failed to sync bot commands: ' + (res.description || 'Unknown error'));
      }
    } catch (err: any) {
      showError('Error syncing commands: ' + (err.message || 'Unknown error'));
    } finally {
      setIsSyncingCommands(false);
    }
  };

  const [groupChatIdInput, setGroupChatIdInput] = useState(shopSettings?.telegramGroupChatId || '');
  const [isSendingGroupTest, setIsSendingGroupTest] = useState(false);

  useEffect(() => {
    if (shopSettings?.telegramGroupChatId) {
      setGroupChatIdInput(String(shopSettings.telegramGroupChatId));
    } else {
      supabase
        .from('transfer_slips')
        .select('telegram_chat_id')
        .eq('file_id', 'group_config')
        .maybeSingle()
        .then(({ data }) => {
          if (data?.telegram_chat_id) {
            setGroupChatIdInput(String(data.telegram_chat_id));
          }
        })
        .catch(() => { });
    }
  }, [shopSettings?.telegramGroupChatId]);

  const handleSaveGroupChatId = async () => {
    const idStr = String(groupChatIdInput).trim();
    if (!idStr) {
      showError('Please enter a valid Group Chat ID');
      return;
    }
    handleSettingsChange('shop', 'telegramGroupChatId', idStr);
    try {
      await updateSettings('shop', {
        ...shopSettings,
        telegramGroupChatId: idStr,
      });

      // Also persist to transfer_slips (100% accessible to anon webhook)
      const numericId = parseInt(idStr, 10) || 0;
      const { data: existing } = await supabase
        .from('transfer_slips')
        .select('id')
        .eq('file_id', 'group_config')
        .maybeSingle();

      const payload = {
        telegram_chat_id: numericId,
        customer_name: 'B BACK',
        file_id: 'group_config',
        status: 'system_config',
        caption: JSON.stringify({ telegramGroupChatId: idStr, telegramGroupTitle: 'B BACK' }),
        updated_at: new Date().toISOString(),
      };

      if (existing) {
        await supabase.from('transfer_slips').update(payload).eq('id', existing.id);
      } else {
        await supabase.from('transfer_slips').insert(payload);
      }
      showSuccess('Group Chat ID saved & synced with bot! ✅');
    } catch (e: any) {
      showError('Error saving group: ' + (e.message || 'Unknown error'));
    }
  };

  const handleTestGroupNotification = async () => {
    const targetId = groupChatIdInput || shopSettings?.telegramGroupChatId;
    if (!targetId) {
      showError('Please enter a Group Chat ID or add the bot to the "B BACK" group first');
      return;
    }
    setIsSendingGroupTest(true);
    try {
      const res = await sendTelegramMessage(
        targetId,
        `🔔 *Test Notification from B BACK POS*\n\nThis group is successfully connected to the POS system! All customer bank transfer slips will be delivered here with customer profile details.`
      );
      if (res?.ok) {
        showSuccess('Test notification sent to Telegram group! 🚀');
      } else {
        showError(res?.description || 'Failed to send message to group');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to send test message');
    } finally {
      setIsSendingGroupTest(false);
    }
  };

  const [isOfferDialogOpen, setIsOfferDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('shopSettings');

  const [isClearingData, setIsClearingData] = useState(false);
  const { users, deleteUser } = useAuth();
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  // const toggleSection = (section: string) => setActiveTab(section);

  const handleSettingsChange = (category: string, field: string, value: any) => {
    updateSettings(category as any, { [field]: value });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const max_size = 500;

          if (width > height) {
            if (width > max_size) {
              height *= max_size / width;
              width = max_size;
            }
          } else {
            if (height > max_size) {
              width *= max_size / height;
              height = max_size;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL('image/png', 0.8);
          handleSettingsChange('shop', 'logo', compressedBase64);
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDownloadFullBackup = () => {
    try {
      const snapshot = {
        exportedAt: new Date().toISOString(),
        settings,
        products,
        customers,
        sales,
        vendors,
        purchases,
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mvpos_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showSuccess('Full system backup downloaded (.json)');
    } catch (err: any) {
      showError(err?.message || 'Failed to export backup');
    }
  };

  const handleDatabaseUploadClick = () => {
    document.getElementById('database-upload')?.click();
  };

  const handleDatabaseFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.products)) setProducts(parsed.products);
        if (Array.isArray(parsed.customers)) setCustomers(parsed.customers);
        if (Array.isArray(parsed.sales)) setSales(parsed.sales);
        if (Array.isArray(parsed.vendors)) setVendors(parsed.vendors);
        showSuccess('Backup restored successfully');
      } catch (err: any) {
        showError('Invalid backup JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddOffer = (offer: CustomerDisplayOffer) => {
    const currentOffers = generalSettings.customerDisplayOffers || [];
    if (currentOffers.length >= 5) {
      showError('Maximum 5 custom offers allowed');
      return;
    }
    handleSettingsChange('general', 'customerDisplayOffers', [...currentOffers, offer]);
    showSuccess('Offer added successfully');
  };

  const handleRemoveOffer = (id: string) => {
    const currentOffers = generalSettings.customerDisplayOffers || [];
    handleSettingsChange('general', 'customerDisplayOffers', currentOffers.filter(o => o.id !== id));
    showSuccess('Offer removed');
  };

  const renderBoth = (key: string, options?: any) => (
    <>
      {t(key, options)} ({t(key, { ...options, lng: 'en' })})
    </>
  );



  const NAV_GROUPS: {
    heading: string;
    items: {
      id: string;
      label: React.ReactNode;
      icon: React.ComponentType<{ className?: string }>;
      chip: string;
      desc: string;
    }[];
  }[] = [
    { heading: 'Business', items: [
      { id: 'shopSettings', label: renderBoth('shop_settings'), icon: Building2, chip: 'bg-blue-500/10 text-blue-500', desc: 'Store identity, currency, tax and POS shortcuts' },
      { id: 'accountingSettings', label: renderBoth('accounting_settings'), icon: Landmark, chip: 'bg-amber-500/10 text-amber-500', desc: 'Credit sales and receivables rules' },
      { id: 'generalSettings', label: renderBoth('general_settings'), icon: Layout, chip: 'bg-violet-500/10 text-violet-500', desc: 'Loyalty program and customer display' },
    ] },
    { heading: 'System', items: [
      { id: 'softwareSettings', label: renderBoth('software_settings'), icon: Monitor, chip: 'bg-sky-500/10 text-sky-500', desc: 'Language, theme, app install and CDN' },
      { id: 'printingSettings', label: renderBoth('printing_settings'), icon: Printer, chip: 'bg-emerald-500/10 text-emerald-500', desc: 'Receipt printers and direct printing' },
      { id: 'reportSettings', label: renderBoth('report_settings'), icon: FileText, chip: 'bg-orange-500/10 text-orange-500', desc: 'Report layout and content options' },
    ] },
    { heading: 'Team & Data', items: [
      { id: 'userManagement', label: renderBoth('user_management'), icon: Users, chip: 'bg-pink-500/10 text-pink-500', desc: 'Staff accounts, roles and permissions' },
      { id: 'dataManagement', label: renderBoth('data_management'), icon: Database, chip: 'bg-rose-500/10 text-rose-500', desc: 'Sync, backup, restore and data wipe' },
    ] },
    { heading: 'Integrations', items: [
      { id: 'telegramSettings', label: 'Telegram Bot (އޮޓޮމޭޝަން)', icon: TelegramIcon, chip: 'bg-[#229ED9]/10 text-[#229ED9]', desc: 'Bot connection, alerts and webhook' },
    ] },
  ];
  const activeNav = NAV_GROUPS.flatMap(g => g.items).find(i => i.id === activeTab) || NAV_GROUPS[0].items[0];
  const ActiveIcon = activeNav.icon;

  return (
    <div className="p-4 md:p-6 font-faruma flex flex-col h-full bg-background text-foreground overflow-hidden" dir="rtl">
      <div className="flex flex-col md:flex-row flex-1 overflow-hidden max-w-7xl mx-auto w-full gap-4 md:gap-6">
        {/* Navigation Rail */}
        <nav className="md:w-72 flex-shrink-0 bg-card border border-border rounded-xl p-2 md:p-3 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto custom-scrollbar">
          <div className="hidden md:flex items-center gap-2.5 px-2 pt-1 pb-3 mb-1 border-b border-border">
            <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center"><Settings className="h-5 w-5" /></div>
            <div className="text-right min-w-0">
              <p className="text-sm font-black truncate">{renderBoth('admin_settings')}</p>
              <p className="text-[10px] text-muted-foreground">Control panel</p>
            </div>
          </div>
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="flex md:flex-col gap-1 md:mb-2">
              <p className="hidden md:block px-2 pt-2 pb-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground/70 text-right">{group.heading}</p>
              {group.items.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={cn(
                      "relative flex items-center gap-2.5 md:w-full px-2.5 py-2 rounded-lg text-xs font-bold transition-colors text-right whitespace-nowrap md:whitespace-normal",
                      isActive ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    )}
                  >
                    {isActive && <span className="absolute right-0 top-1.5 bottom-1.5 w-1 rounded-full bg-primary" />}
                    <span className={cn("w-7 h-7 rounded-md flex items-center justify-center shrink-0", tab.chip)}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1 md:truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Settings Content Pane */}
        <ScrollArea className="flex-1 custom-scrollbar">
          <div className="space-y-5 pb-6 pl-1">
            <div className="flex items-center gap-3 bg-card border border-border rounded-xl px-5 py-4">
              <div className={cn("w-11 h-11 rounded-lg flex items-center justify-center shrink-0", activeNav.chip)}>
                <ActiveIcon className="h-5 w-5" />
              </div>
              <div className="text-right min-w-0">
                <h1 className="text-lg font-black text-foreground leading-tight">{activeNav.label}</h1>
                <p className="text-xs text-muted-foreground mt-0.5" dir="ltr">{activeNav.desc}</p>
              </div>
            </div>
            {/* Shop Settings */}
            {activeTab === 'shopSettings' && (
              <div className="space-y-6">

                {/* Identity & Logo Grid */}
                <div className="bg-card p-5 rounded-xl border border-border space-y-6 shadow-xs">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                    <div className="space-y-3.5">
                      <div className="space-y-1">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                          {renderBoth('shop_name')}*
                        </Label>
                        <Input
                          value={shopSettings.shopName}
                          onChange={(e) => handleSettingsChange('shop', 'shopName', e.target.value)}
                          className="bg-background border-border h-11 rounded-xl text-right font-bold text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                          {renderBoth('shop_address')}
                        </Label>
                        <Input
                          value={shopSettings.shopAddress}
                          onChange={(e) => handleSettingsChange('shop', 'shopAddress', e.target.value)}
                          className="bg-background border-border h-11 rounded-xl text-right font-bold text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                          {renderBoth('shop_phone')}
                        </Label>
                        <Input
                          value={shopSettings.shopPhone}
                          onChange={(e) => handleSettingsChange('shop', 'shopPhone', e.target.value)}
                          className="bg-background border-border h-11 rounded-xl text-right font-mono text-sm"
                          dir="ltr"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                          {renderBoth('shop_tin') || 'Shop GST TIN (Tax Number)'}
                        </Label>
                        <Input
                          value={shopSettings.tinNumber ?? '1021550GST501'}
                          placeholder="1021550GST501"
                          onChange={(e) => handleSettingsChange('shop', 'tinNumber', e.target.value)}
                          className="bg-background border-border h-11 rounded-xl text-left font-mono font-bold tracking-wider text-sm"
                          dir="ltr"
                        />
                      </div>
                      <div className="p-3.5 rounded-xl bg-muted/50 border border-border space-y-2.5" dir="ltr">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-black text-foreground">Online Storefront (shop.bback.store)</p>
                            <p className="text-[11px] text-muted-foreground">Allow customers to place online orders</p>
                          </div>
                          <Switch
                            checked={shopSettings.onlineShopEnabled !== false}
                            onCheckedChange={(checked) => handleSettingsChange('shop', 'onlineShopEnabled', checked)}
                          />
                        </div>
                        {shopSettings.onlineShopEnabled === false && (
                          <div className="flex gap-2">
                            <Input
                              placeholder="Optional closed message for customers..."
                              value={closedMessageDraft}
                              onFocus={() => setIsEditingClosedMsg(true)}
                              onChange={(e) => setClosedMessageDraft(e.target.value)}
                              onBlur={() => {
                                setIsEditingClosedMsg(false);
                                if (closedMessageDraft !== (shopSettings.onlineShopClosedMessage || '')) {
                                  handleSettingsChange('shop', 'onlineShopClosedMessage', closedMessageDraft);
                                }
                              }}
                              className="bg-background border-border h-9 rounded-lg text-xs flex-1"
                            />
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                setIsEditingClosedMsg(false);
                                handleSettingsChange('shop', 'onlineShopClosedMessage', closedMessageDraft);
                                showSuccess('Closed message saved!');
                              }}
                              className="h-9 px-3 rounded-lg text-xs font-bold shrink-0"
                            >
                              Save
                            </Button>
                          </div>
                        )}
                        <div className="pt-2.5 border-t border-border/60 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-foreground">Opening Hours Schedule</p>
                              <p className="text-[11px] text-muted-foreground">Set daily opening & closing times (multiple slots supported)</p>
                            </div>
                            <Switch
                              checked={Boolean(shopSettings.onlineShopScheduleEnabled)}
                              onCheckedChange={(checked) => {
                                handleSettingsChange('shop', 'onlineShopScheduleEnabled', checked);
                                if (checked && !shopSettings.onlineShopWeeklyHours) {
                                  handleSettingsChange('shop', 'onlineShopWeeklyHours', DEFAULT_WEEKLY_OPENING_HOURS);
                                }
                              }}
                            />
                          </div>
                          {shopSettings.onlineShopScheduleEnabled && (() => {
                            const weekly = shopSettings.onlineShopWeeklyHours || DEFAULT_WEEKLY_OPENING_HOURS;
                            const updateWeekly = (nextWeekly: typeof weekly) => {
                              handleSettingsChange('shop', 'onlineShopWeeklyHours', nextWeekly);
                            };

                            return (
                              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                                {DAY_ORDER.map(({ key, label }) => {
                                  const dayData = weekly[key] || { enabled: true, slots: [{ open: '07:00', close: '22:00' }] };
                                  return (
                                    <div key={key} className="p-2.5 rounded-lg bg-background border border-border space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                          <Switch
                                            checked={dayData.enabled}
                                            onCheckedChange={(checked) => {
                                              updateWeekly({
                                                ...weekly,
                                                [key]: { ...dayData, enabled: checked },
                                              });
                                            }}
                                          />
                                          <span className="text-xs font-black text-foreground">{label}</span>
                                        </div>
                                        {dayData.enabled && (
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => {
                                              updateWeekly({
                                                ...weekly,
                                                [key]: {
                                                  ...dayData,
                                                  slots: [...dayData.slots, { open: '14:00', close: '22:00' }],
                                                },
                                              });
                                            }}
                                            className="h-6 px-2 text-[10px] font-bold text-primary gap-1"
                                          >
                                            <Plus className="h-3 w-3" /> Add Time
                                          </Button>
                                        )}
                                      </div>

                                      {dayData.enabled ? (
                                        <div className="space-y-1.5">
                                          {dayData.slots.map((slot, sIdx) => (
                                            <div key={sIdx} className="flex items-center gap-1.5">
                                              <Input
                                                type="time"
                                                value={slot.open}
                                                onChange={(e) => {
                                                  const nextSlots = dayData.slots.map((s, idx) =>
                                                    idx === sIdx ? { ...s, open: e.target.value } : s
                                                  );
                                                  updateWeekly({
                                                    ...weekly,
                                                    [key]: { ...dayData, slots: nextSlots },
                                                  });
                                                }}
                                                className="bg-muted/50 border-border h-8 rounded-md font-mono text-xs flex-1"
                                              />
                                              <span className="text-xs text-muted-foreground">–</span>
                                              <Input
                                                type="time"
                                                value={slot.close}
                                                onChange={(e) => {
                                                  const nextSlots = dayData.slots.map((s, idx) =>
                                                    idx === sIdx ? { ...s, close: e.target.value } : s
                                                  );
                                                  updateWeekly({
                                                    ...weekly,
                                                    [key]: { ...dayData, slots: nextSlots },
                                                  });
                                                }}
                                                className="bg-muted/50 border-border h-8 rounded-md font-mono text-xs flex-1"
                                              />
                                              {dayData.slots.length > 1 && (
                                                <Button
                                                  type="button"
                                                  variant="ghost"
                                                  size="icon"
                                                  onClick={() => {
                                                    const nextSlots = dayData.slots.filter((_, idx) => idx !== sIdx);
                                                    updateWeekly({
                                                      ...weekly,
                                                      [key]: { ...dayData, slots: nextSlots },
                                                    });
                                                  }}
                                                  className="h-8 w-8 text-rose-500 hover:text-rose-600 shrink-0"
                                                  title="Remove time slot"
                                                >
                                                  <X className="h-3.5 w-3.5" />
                                                </Button>
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <p className="text-[11px] text-muted-foreground italic">Closed all day</p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-muted/50 border border-border space-y-2.5" dir="ltr">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-black text-foreground">Friday Cash Sale Discount</p>
                            <p className="text-[11px] text-muted-foreground">Auto-apply discount on Fridays for cash sales above minimum</p>
                          </div>
                          <Switch
                            checked={Boolean(shopSettings.fridayCashDiscountEnabled)}
                            onCheckedChange={(checked) => {
                              handleSettingsChange('shop', 'fridayCashDiscountEnabled', checked);
                              if (checked && shopSettings.fridayCashDiscountPercent === undefined) {
                                handleSettingsChange('shop', 'fridayCashDiscountPercent', 5);
                              }
                              if (checked && shopSettings.fridayCashDiscountMinAmount === undefined) {
                                handleSettingsChange('shop', 'fridayCashDiscountMinAmount', 200);
                              }
                            }}
                          />
                        </div>
                        {shopSettings.fridayCashDiscountEnabled && (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <div className="space-y-1">
                              <Label className="text-[10px] font-black uppercase text-muted-foreground">
                                Discount %
                              </Label>
                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.5"
                                value={shopSettings.fridayCashDiscountPercent ?? 5}
                                onChange={(e) => handleSettingsChange('shop', 'fridayCashDiscountPercent', parseFloat(e.target.value) || 0)}
                                className="bg-background border-border h-9 rounded-lg font-mono text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px] font-black uppercase text-muted-foreground">
                                Min. Cash Sale ({shopSettings.currency})
                              </Label>
                              <Input
                                type="number"
                                min="0"
                                step="1"
                                value={shopSettings.fridayCashDiscountMinAmount ?? 200}
                                onChange={(e) => handleSettingsChange('shop', 'fridayCashDiscountMinAmount', parseFloat(e.target.value) || 0)}
                                className="bg-background border-border h-9 rounded-lg font-mono text-xs"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-border rounded-xl bg-muted/40 min-h-[260px] text-center">
                      {shopSettings.logo ? (
                        <div className="relative group">
                          <img src={shopSettings.logo} className="max-h-36 max-w-full object-contain drop-shadow-sm rounded-xl" alt="Shop Logo" />
                          <Button
                            variant="destructive"
                            size="icon"
                            className="absolute -top-2 -right-2 h-8 w-8 rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
                            onClick={() => handleSettingsChange('shop', 'logo', '')}
                            title="Remove Logo"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="w-14 h-14 rounded-lg bg-muted border border-border flex items-center justify-center mx-auto text-muted-foreground">
                            <ImageIcon className="h-7 w-7 opacity-60" />
                          </div>
                          <div>
                            <Label htmlFor="logo-upload" className="cursor-pointer inline-flex items-center gap-2 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl font-black text-xs transition-all shadow-md">
                              <Upload className="h-3.5 w-3.5" />
                              <span>UPLOAD LOGO</span>
                            </Label>
                            <input id="logo-upload" type="file" className="hidden" accept="image/*" onChange={handleLogoUpload} />
                          </div>
                          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Recommended: PNG / JPG, 500x200px</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                        {renderBoth('currency')}*
                      </Label>
                      <Input
                        value={shopSettings.currency}
                        onChange={(e) => handleSettingsChange('shop', 'currency', e.target.value)}
                        className="bg-background border-border h-11 rounded-xl text-right font-black text-primary text-sm font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                        {renderBoth('tax_rate')} (%)*
                      </Label>
                      <Input
                        type="number"
                        value={shopSettings.taxRate}
                        onChange={(e) => handleSettingsChange('shop', 'taxRate', parseFloat(e.target.value))}
                        dir="ltr"
                        className="bg-background border-border h-11 rounded-xl text-left font-black font-mono text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-card p-5 rounded-xl border border-border shadow-xs">
                  <PosShortcutSettings
                    saved={shopSettings.posShortcuts}
                    onSave={(shortcuts) => handleSettingsChange('shop', 'posShortcuts', shortcuts)}
                  />
                </div>
              </div>
            )}

            {/* Accounting Settings */}
            {activeTab === 'accountingSettings' && (
              <div className="space-y-6">

                <div className="bg-card p-5 rounded-xl border border-border space-y-6 shadow-xs">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                          <CreditCard className="h-5 w-5" />
                        </div>
                        <div className="text-left">
                          <p className="text-xs font-black text-foreground">Credit Sales Status</p>
                          <p className="text-[10px] text-muted-foreground">{accountingSettings.enableCreditSales ? "Enabled on POS" : "Disabled"}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest mb-1.5 block">Enable Credit Sales</Label>
                        <Switch
                          checked={accountingSettings.enableCreditSales}
                          onCheckedChange={(val) => handleSettingsChange('accounting', 'enableCreditSales', val)}
                          className="data-[state=checked]:bg-primary"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                        Default Customer Credit Limit ({shopSettings.currency})
                      </Label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-muted-foreground font-mono">
                          {shopSettings.currency}
                        </span>
                        <Input
                          type="number"
                          value={accountingSettings.creditLimit}
                          onChange={(e) => handleSettingsChange('accounting', 'creditLimit', parseFloat(e.target.value))}
                          dir="ltr"
                          className="bg-background border-border h-11 rounded-xl text-left font-bold font-mono pl-14 pr-3 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Software & PWA App Settings */}
            {activeTab === 'softwareSettings' && (
              <div className="space-y-6">

                {/* System Language & Theme */}
                <div className="bg-card p-5 rounded-xl border border-border space-y-4 shadow-xs">
                  <h4 className="text-sm font-black text-foreground flex items-center gap-2">
                    <Palette className="h-4 w-4 text-purple-400" />
                    <span>Display Preferences &amp; Languages</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg border border-border">
                      <div className="flex items-center gap-2.5">
                        <Languages className="h-4 w-4 text-primary" />
                        <span className="text-xs font-bold text-foreground">Language</span>
                      </div>
                      <Select value={softwareSettings.language} onValueChange={(val) => handleSettingsChange('software', 'language', val)}>
                        <SelectTrigger className="w-[120px] bg-background border-border h-9 text-right font-bold text-xs rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-popover border border-border text-foreground">
                          <SelectItem value="dv" className="text-right">ދިވެހި</SelectItem>
                          <SelectItem value="en" className="text-right">English</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg border border-border">
                      <div className="flex items-center gap-2.5">
                        <Palette className="h-4 w-4 text-purple-400" />
                        <span className="text-xs font-bold text-foreground">Theme</span>
                      </div>
                      <Select value={softwareSettings.theme} onValueChange={(val) => handleSettingsChange('software', 'theme', val)}>
                        <SelectTrigger className="w-[120px] bg-background border-border h-9 text-right font-bold text-xs rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-popover border border-border text-foreground">
                          <SelectItem value="dark" className="text-right">Dark Mode</SelectItem>
                          <SelectItem value="light" className="text-right">Light Mode</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Progressive Web App (PWA) Card */}
                <div className="bg-card p-5 rounded-xl border border-border space-y-6 shadow-xs">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="w-full md:w-64">
                      <PWAInstallButton />
                    </div>
                    <div className="text-right">
                      <h3 className="text-base font-black text-foreground flex items-center justify-end gap-2">
                        <span>Progressive Web App (PWA)</span>
                        <Monitor className="h-5 w-5 text-primary" />
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Install MVPOS as a standalone desktop / mobile application with offline caching and silent kiosk printing.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-right pt-2 border-t border-border">
                    <div className="p-4 bg-muted/40 rounded-lg border border-border space-y-1.5">
                      <h4 className="text-xs font-black text-orange-400">Silent Kiosk Printing in PWA</h4>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        To bypass the browser print dialog completely, add <code className="px-1.5 py-0.5 bg-background rounded text-foreground font-mono">--kiosk-printing</code> to the end of the Windows PWA desktop shortcut's <strong>Target</strong> property.
                      </p>
                    </div>

                    <div className="p-4 bg-muted/40 rounded-lg border border-border space-y-1.5">
                      <h4 className="text-xs font-black text-emerald-400">Offline &amp; Fast Caching</h4>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Once installed, MVPOS service worker precaches all core assets, icons, fonts, and UI scripts for lightning-fast loading even with slow connectivity.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Cloudflare Storage CDN Card */}
                <div className="bg-card p-5 rounded-xl border border-border space-y-6 shadow-xs">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleTestCloudflareCdn}
                        disabled={testingCdn}
                        className="h-10 px-4 rounded-xl gap-2 font-bold text-xs bg-card border border-border"
                      >
                        {testingCdn ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4 text-primary" />}
                        <span>Test Connection</span>
                      </Button>
                    </div>
                    <div className="text-right">
                      <h3 className="text-base font-black text-foreground flex items-center justify-end gap-2">
                        <span>Cloudflare CDN for Product Images (Zero-Cost Storage)</span>
                        <Cloud className="h-5 w-5 text-sky-400" />
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Serve all product catalogue images globally via Cloudflare Edge Cache. Reduces Supabase database egress to 0 MB.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground font-mono">Example: https://pos-image-cdn.yourname.workers.dev</span>
                      <Label className="text-xs font-bold text-foreground">Cloudflare Worker URL</Label>
                    </div>
                    <Input
                      type="url"
                      value={softwareSettings.storageCdnUrl || ''}
                      onChange={(e) => handleSettingsChange('software', 'storageCdnUrl', e.target.value.trim())}
                      placeholder="https://pos-image-cdn.yourname.workers.dev"
                      className="bg-background border-border h-11 rounded-xl text-left font-mono text-xs"
                      dir="ltr"
                    />
                  </div>

                  {cdnTestResult && (
                    <div className={cn(
                      "p-3 rounded-lg border text-xs font-bold flex items-center gap-2",
                      cdnTestResult.success ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-red-500/10 border-red-500/30 text-red-400"
                    )}>
                      {cdnTestResult.success ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <X className="h-4 w-4 shrink-0" />}
                      <span>{cdnTestResult.message}</span>
                    </div>
                  )}

                  <div className="p-4 bg-muted/40 rounded-lg border border-border space-y-2.5 text-right">
                    <div className="flex items-center justify-between">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          navigator.clipboard.writeText(CLOUDFLARE_WORKER_CODE);
                          showSuccess('Cloudflare Worker code copied to clipboard!');
                        }}
                        className="h-7 text-xs font-bold gap-1 text-primary hover:bg-primary/10 rounded-lg"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Worker Code</span>
                      </Button>
                      <h4 className="text-xs font-black text-foreground">How to Deploy in 2 Minutes:</h4>
                    </div>
                    <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal list-inside" dir="rtl">
                      <li>ދައްކާފައިވާ ކްލައުޑްފްލެއަރ ޑޭޝްބޯޑަށް ވަޑައިގަންނަވާ (<a href="https://dash.cloudflare.com" target="_blank" rel="noreferrer" className="text-primary underline">dash.cloudflare.com</a>) &rarr; <strong>Workers &amp; Pages</strong> &rarr; <strong>Create Worker</strong> (ނަން: <code className="font-mono text-foreground">pos-image-cdn</code>).</li>
                      <li><strong>Deploy</strong> ފިއްތަވާ، އެއަށްފަހު <strong>Edit code</strong> އަށް ފިއްތަވާ.</li>
                      <li>މަތީގައިވާ <strong>Copy Worker Code</strong> ބަޓަނުން ކޯޑު ކޮޕީކޮށް ޕޭސްޓްކުރެއްވުމަށްފަހު <strong>Deploy</strong> ފިއްތަވާ.</li>
                      <li>ލިބުނު Worker URL (e.g. <code className="font-mono text-foreground">https://pos-image-cdn.yourname.workers.dev</code>) މި ސެޓިންގްސްއަށް ޕޭސްޓްކުރައްވާ.</li>
                    </ol>
                  </div>
                </div>
              </div>
            )}

            {/* General Settings */}
            {activeTab === 'generalSettings' && (
              <div className="space-y-6">

                {/* Loyalty Program */}
                <div className="bg-card p-5 rounded-xl border border-border space-y-6 shadow-xs">
                  <div className="flex items-center justify-between pb-4 border-b border-border">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                        <Gift className="h-5 w-5" />
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-black text-foreground">Customer Loyalty Program</p>
                        <p className="text-[10px] text-muted-foreground">Reward repeat customers with redeemable points</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Enable Loyalty</Label>
                      <Switch
                        checked={generalSettings.enableLoyaltyProgram ?? true}
                        onCheckedChange={(val) => handleSettingsChange('general', 'enableLoyaltyProgram', val)}
                        className="data-[state=checked]:bg-primary"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                        Spend for 1 Point ({shopSettings.currency})
                      </Label>
                      <Input
                        type="number"
                        value={generalSettings.loyaltyAmountPerPoint ?? 20}
                        onChange={(e) => handleSettingsChange('general', 'loyaltyAmountPerPoint', parseFloat(e.target.value))}
                        dir="ltr"
                        className="bg-background border-border h-11 rounded-xl text-left font-mono font-bold text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                        Points for 1.00 {shopSettings.currency} discount
                      </Label>
                      <Input
                        type="number"
                        value={generalSettings.loyaltyPointsValue ?? 10}
                        onChange={(e) => handleSettingsChange('general', 'loyaltyPointsValue', parseFloat(e.target.value))}
                        dir="ltr"
                        className="bg-background border-border h-11 rounded-xl text-left font-mono font-bold text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                        Minimum Points to Redeem
                      </Label>
                      <Input
                        type="number"
                        value={generalSettings.loyaltyMinRedeemPoints ?? 10}
                        onChange={(e) => handleSettingsChange('general', 'loyaltyMinRedeemPoints', parseFloat(e.target.value))}
                        dir="ltr"
                        className="bg-background border-border h-11 rounded-xl text-left font-mono font-bold text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Customer Dual Display & Ad Mode */}
                <div className="bg-card p-5 rounded-xl border border-border space-y-6 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                        <Monitor className="h-5 w-5" />
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-black text-foreground">Secondary Customer Display</p>
                        <p className="text-[10px] text-muted-foreground">Dual-monitor customer facing checkout &amp; advertising slideshow</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Enable Display</Label>
                      <Switch
                        checked={generalSettings.enableCustomerDisplay ?? true}
                        onCheckedChange={(val) => handleSettingsChange('general', 'enableCustomerDisplay', val)}
                        className="data-[state=checked]:bg-primary"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                        Idle Slideshow Timeout (Minutes)
                      </Label>
                      <div className="relative">
                        <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/50" />
                        <Input
                          type="number"
                          value={generalSettings.customerDisplayIdleTimeout || 10}
                          onChange={(e) => handleSettingsChange('general', 'customerDisplayIdleTimeout', parseFloat(e.target.value))}
                          className="bg-background border-border h-11 rounded-xl text-left font-mono font-bold text-sm pl-9"
                          dir="ltr"
                        />
                      </div>
                    </div>
                    <div className="flex items-end justify-end">
                      <Button
                        type="button"
                        onClick={() => setIsOfferDialogOpen(true)}
                        className="bg-primary hover:bg-primary/90 text-white rounded-xl h-11 px-5 font-black text-xs gap-1.5 shadow-sm"
                      >
                        <Gift className="h-3.5 w-3.5" />
                        <span>Add Promotional Offer</span>
                      </Button>
                    </div>
                  </div>

                  {/* Offers Grid */}
                  <div className="space-y-3 pt-2">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right">
                      Active Customer Display Offers &amp; Slides
                    </Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {(generalSettings.customerDisplayOffers || []).map((offer, idx) => (
                        <div key={offer.id || idx} className="bg-card rounded-lg border border-border p-3 relative group overflow-hidden shadow-xs">
                          <Button
                            variant="destructive"
                            size="icon"
                            className="absolute top-2 right-2 h-7 w-7 rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-10 shadow-md"
                            onClick={() => handleRemoveOffer(offer.id)}
                            title="Delete offer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>

                          {offer.type === 'image' ? (
                            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black/40">
                              <img src={offer.image} className="w-full h-full object-cover" alt="Custom offer" />
                            </div>
                          ) : (
                            <div className="aspect-video w-full rounded-xl bg-primary/10 border border-primary/20 flex flex-col items-center justify-center text-center p-3">
                              <h4 className="font-black text-base text-foreground mb-0.5">{offer.title}</h4>
                              {offer.subtitle && <p className="text-muted-foreground text-xs line-clamp-1">{offer.subtitle}</p>}
                              {offer.priceText && <div className="mt-2 bg-orange-500 text-white text-[11px] font-black px-2 py-0.5 rounded-md">{offer.priceText}</div>}
                            </div>
                          )}
                        </div>
                      ))}
                      {(generalSettings.customerDisplayOffers || []).length === 0 && (
                        <div className="col-span-full text-center py-8 text-muted-foreground border border-dashed border-border rounded-lg bg-muted/50">
                          <ImageIcon className="h-7 w-7 mx-auto mb-1.5 opacity-30" />
                          <p className="text-xs font-bold">No promotional slides added yet</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Gemini AI Product Translation Card */}
                <div className="bg-card border border-border rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                        <Sparkles className="h-5 w-5" />
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-black text-foreground">Gemini AI Product Translation (ދިވެހި ތަރުޖަމާ)</p>
                        <p className="text-[10px] text-muted-foreground">Translates brand names &amp; descriptions into natural Dhivehi in batches of 50</p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" dir="ltr">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block">
                        Gemini API Key
                      </Label>
                      <Input
                        type="password"
                        value={generalSettings.geminiApiKey || ''}
                        onChange={(e) => handleSettingsChange('general', 'geminiApiKey', e.target.value)}
                        placeholder="AIza..."
                        className="bg-background border-border h-11 rounded-xl text-left font-mono text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block">
                        Model
                      </Label>
                      <Input
                        value={generalSettings.geminiModel || 'gemini-3.8-flash'}
                        onChange={(e) => handleSettingsChange('general', 'geminiModel', e.target.value)}
                        placeholder="gemini-3.8-flash"
                        className="bg-background border-border h-11 rounded-xl text-left font-mono text-sm"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-muted-foreground leading-relaxed" dir="ltr">
                    When set, the <strong>Translate</strong> button on single products and bulk translation in <strong>Products</strong> will use Gemini AI to write brand names and product descriptions in natural Dhivehi (Thaana). When empty or offline, the built-in local dictionary is used as a fallback.
                  </p>
                </div>
              </div>
            )}

            {/* Printing Settings */}
            {activeTab === 'printingSettings' && (
              <div className="space-y-6">

                <div className="bg-card p-5 rounded-xl border border-border space-y-6 shadow-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg border border-border">
                      <div className="flex items-center gap-2.5">
                        <Receipt className="h-4 w-4 text-primary" />
                        <span className="text-xs font-bold text-foreground">Print Trigger</span>
                      </div>
                      <Select value={printingSettings.printMode} onValueChange={(val) => handleSettingsChange('printing', 'printMode', val)}>
                        <SelectTrigger className="w-[130px] bg-background border-border h-9 text-right font-bold text-xs rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-popover border border-border text-foreground">
                          <SelectItem value="auto" className="text-right">Automatic</SelectItem>
                          <SelectItem value="ask" className="text-right">Ask Always</SelectItem>
                          <SelectItem value="off" className="text-right">Disabled</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg border border-border">
                      <div className="flex items-center gap-2.5">
                        <Layout className="h-4 w-4 text-primary" />
                        <span className="text-xs font-bold text-foreground">Thermal Paper Width</span>
                      </div>
                      <Select value={printingSettings.thermalPrinterWidth} onValueChange={(val) => handleSettingsChange('printing', 'thermalPrinterWidth', val)}>
                        <SelectTrigger className="w-[110px] bg-background border-border h-9 text-right font-bold text-xs rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-popover border border-border text-foreground">
                          <SelectItem value="58mm" className="text-right">58mm</SelectItem>
                          <SelectItem value="80mm" className="text-right">80mm</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* QZ Tray Direct Printing */}
                  <div className="p-4 bg-muted/40 rounded-lg border border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                        <Printer className="h-4 w-4" />
                      </div>
                      <div className="text-left">
                        <Label className="text-xs font-black text-foreground block">QZ Tray Direct Thermal Printing</Label>
                        <p className="text-[11px] text-muted-foreground">Print silently by bypassing the browser dialog. Requires QZ Tray software.</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {printingSettings.useQzTray && (
                        <Input
                          placeholder="Exact Printer Name"
                          className="w-[180px] bg-background border-border h-9 text-xs rounded-xl"
                          value={printingSettings.printerName || ''}
                          onChange={(e) => handleSettingsChange('printing', 'printerName', e.target.value)}
                        />
                      )}
                      <Switch
                        checked={printingSettings.useQzTray}
                        onCheckedChange={(checked) => handleSettingsChange('printing', 'useQzTray', checked)}
                      />
                    </div>
                  </div>

                  {/* Silent Printing Tip Box */}
                  <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-start gap-3 text-right" dir="rtl">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-black text-emerald-700 dark:text-emerald-300">
                        ކޮންފާމޭޝަން ޑައިލޮގް ނުލައި ވަގުތުން ޕްރިންޓްކުރުން (Silent Instant Printing):
                      </h4>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        ބްރައުޒާގެ ޕްރިންޓް ޕޮޕްއަޕް ޑައިލޮގް ފެނުމެއް ނެތި 1-ކްލިކުން ނުވަތަ F9 ފިއްތައިގެން ވަގުތުން ރަސީދު ޕްރިންޓް ކުރަން ބޭނުންނަމަ، ކްރޯމް ނުވަތަ އެޖް ޝޯޓްކަޓްގެ <strong>Target</strong> ކޮޅަށް <code className="bg-muted px-1.5 py-0.5 rounded font-mono text-[10px] text-foreground">--kiosk-printing</code> އިތުރުކޮށްލާށެވެ. ނުވަތަ މަތީގައިވާ <strong>QZ Tray Direct Printing</strong> އޮޕްޝަން ބޭނުންކުރައްވާށެވެ.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Report Settings */}
            {activeTab === 'reportSettings' && (
              <div className="space-y-6">

                <div className="bg-card p-5 rounded-xl border border-border space-y-4 shadow-xs">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1 text-right">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block">
                        Invoice / Receipt Header Text
                      </Label>
                      <Input
                        value={reportSettings.invoiceHeader || ''}
                        onChange={(e) => handleSettingsChange('reports', 'invoiceHeader', e.target.value)}
                        placeholder="Welcome to our store"
                        className="bg-background border-border h-11 rounded-xl text-right text-xs font-bold"
                      />
                    </div>
                    <div className="space-y-1 text-right">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block">
                        Invoice / Receipt Footer Text
                      </Label>
                      <Input
                        value={reportSettings.invoiceFooter || ''}
                        onChange={(e) => handleSettingsChange('reports', 'invoiceFooter', e.target.value)}
                        placeholder="Thank you for shopping with us!"
                        className="bg-background border-border h-11 rounded-xl text-right text-xs font-bold"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* User Management */}
            {activeTab === 'userManagement' && (
              <div className="space-y-5">
                <div className="bg-card p-5 rounded-xl border border-border flex flex-wrap items-center justify-between gap-4 shadow-xs">
                  <Button
                    onClick={() => { setSelectedUser(null); setUserDialogOpen(true); }}
                    className="bg-primary hover:bg-primary/90 h-10 px-5 rounded-lg font-black text-xs gap-2 shadow-xs"
                  >
                    <UserPlus className="h-4 w-4" /> {renderBoth('add_user')}
                  </Button>
                  <div className="text-right">
                    <p className="text-sm font-black text-foreground">Active Staff Accounts ({users.length})</p>
                    <p className="text-xs text-muted-foreground">Manage cashier &amp; administrator logins and module permissions</p>
                  </div>
                </div>

                <div className="bg-card rounded-xl border border-border overflow-hidden shadow-xs">
                  <div className="px-5 py-3 bg-muted/50 border-b border-border flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    <span>Actions</span>
                    <span>Account &amp; Role</span>
                  </div>
                  <div className="divide-y divide-border">
                    {users.map((user) => (
                      <div
                        key={user.id}
                        className="px-5 py-3.5 flex items-center justify-between hover:bg-muted/30 transition-colors"
                      >
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 px-3 rounded-lg text-xs font-bold gap-1.5 hover:bg-blue-500/10 hover:text-blue-500 hover:border-blue-500/30"
                            onClick={() => { setSelectedUser(user); setUserDialogOpen(true); }}
                            title="Edit User"
                          >
                            <Edit className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 rounded-lg hover:bg-red-500/10 text-red-500 hover:border-red-500/30"
                            onClick={async () => {
                              const confirmMsg = `Are you sure you want to delete user "${user.username}" (${user.name_en || user.name_dv})?`;
                              if (window.confirm(confirmMsg)) {
                                try {
                                  await deleteUser(user.id);
                                  showSuccess('User deleted successfully');
                                } catch (err: any) {
                                  showError(err?.message || 'Failed to delete user');
                                }
                              }
                            }}
                            title="Delete User"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        <div className="text-right flex items-center gap-3">
                          <div>
                            <div className="flex items-center justify-end gap-2 mb-0.5">
                              <span className="text-sm font-black text-foreground">{user.name_dv || user.name_en}</span>
                              <Badge className={cn(
                                "text-[10px] font-black uppercase px-2 py-0.5 rounded-md",
                                user.role === 'admin' ? "bg-primary/15 text-primary border border-primary/30" : "bg-muted text-muted-foreground border border-border"
                              )}>
                                {user.role}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground font-mono font-bold tracking-wider" dir="ltr">
                              @{user.username} {user.name_en && user.name_dv ? `• ${user.name_en}` : ''}
                            </p>
                          </div>
                          <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-black text-xs shrink-0">
                            {(user.name_en || user.name_dv || 'U').slice(0, 2).toUpperCase()}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Data Management */}
            {activeTab === 'dataManagement' && (
              <div className="space-y-6">
                {/* Full Backup & Restore Card */}
                <div className="bg-card p-5 rounded-xl border border-border space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-border">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        onClick={handleDownloadFullBackup}
                        className="bg-primary hover:bg-primary/90 text-primary-foreground h-10 px-4 rounded-lg font-black text-xs gap-2"
                      >
                        <Download className="h-4 w-4" />
                        <span>Download Full Backup (.JSON)</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleDatabaseUploadClick}
                        className="h-10 px-4 rounded-lg font-black text-xs gap-2 border-border"
                      >
                        <Upload className="h-4 w-4" />
                        <span>Restore Backup</span>
                      </Button>
                      <input
                        id="database-upload"
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={handleDatabaseFileChange}
                      />
                    </div>
                    <div className="text-right">
                      <h4 className="text-base font-black text-foreground">Local &amp; Cloud Snapshot Backup</h4>
                      <p className="text-xs text-muted-foreground">Export or restore products, customers, sales, vendors, purchases and settings</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-right">
                    <div className="p-3 rounded-lg bg-muted/40 border border-border">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Products</p>
                      <p className="text-lg font-black font-mono tabular-nums text-foreground">{products.length}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/40 border border-border">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Customers</p>
                      <p className="text-lg font-black font-mono tabular-nums text-foreground">{customers.length}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/40 border border-border">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Sales Invoices</p>
                      <p className="text-lg font-black font-mono tabular-nums text-foreground">{sales.length}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/40 border border-border">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Vendors</p>
                      <p className="text-lg font-black font-mono tabular-nums text-foreground">{vendors.length}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/40 border border-border">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Purchases</p>
                      <p className="text-lg font-black font-mono tabular-nums text-foreground">{purchases.length}</p>
                    </div>
                  </div>
                </div>

                {/* Realtime Live Multi-Computer Sync */}
                <div className="bg-card p-5 rounded-xl border border-border space-y-6 shadow-xs">
                  <div className="flex items-center justify-between pb-4 border-b border-border">
                    <Badge variant="outline" className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30 font-bold px-3 py-1 text-xs flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping inline-block" />
                      <span>Live Mesh Active</span>
                    </Badge>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <h4 className="text-base font-black text-foreground">Multi-Computer Live Sync</h4>
                        <p className="text-xs text-muted-foreground">Peer-to-peer WebSockets &amp; Delta Background Sync across counters</p>
                      </div>
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                        <Cloud className="h-5 w-5" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-lg bg-muted/40 border border-border text-right space-y-1">
                      <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Sales Sync</p>
                      <p className="text-sm font-bold text-foreground flex items-center justify-end gap-1.5 text-emerald-500">
                        <CheckCircle2 className="h-4 w-4" /> &lt; 50ms Realtime Mesh
                      </p>
                      <p className="text-[11px] text-muted-foreground">Syncs new sales &amp; credit edits across all active terminals immediately.</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/40 border border-border text-right space-y-1">
                      <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Vendors &amp; Purchases</p>
                      <p className="text-sm font-bold text-foreground flex items-center justify-end gap-1.5 text-emerald-500">
                        <CheckCircle2 className="h-4 w-4" /> Instant Broadcast
                      </p>
                      <p className="text-[11px] text-muted-foreground">New vendors and purchase bills propagate instantly between computers.</p>
                    </div>
                    <div className="p-4 rounded-lg bg-muted/40 border border-border text-right space-y-1">
                      <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Awaiting Transfers</p>
                      <p className="text-sm font-bold text-foreground flex items-center justify-end gap-1.5 text-emerald-500">
                        <CheckCircle2 className="h-4 w-4" /> Live Slips Sync
                      </p>
                      <p className="text-[11px] text-muted-foreground">Receipts submitted from customers or cashiers reflect across all counters.</p>
                    </div>
                  </div>

                  <div className="p-4 bg-muted/40 rounded-lg border border-border flex flex-col sm:flex-row items-center justify-between gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard.writeText(REALTIME_SQL_SCRIPT);
                        showSuccess('Realtime Setup SQL copied to clipboard! Run it in Supabase SQL Editor.');
                      }}
                      className="w-full sm:w-auto font-bold h-10 px-5 rounded-xl gap-2 text-xs border-primary/30 hover:bg-primary/10 hover:text-primary transition-all"
                    >
                      <Copy className="h-4 w-4" />
                      <span>Copy Supabase Realtime SQL</span>
                    </Button>
                    <div className="text-right text-xs text-muted-foreground">
                      <p className="font-bold text-foreground">Database Realtime Publications</p>
                      <p>Enables Postgres database change notifications for all tables if not already active.</p>
                    </div>
                  </div>
                </div>

                {/* Wipe System Data */}
                <div className="p-6 bg-red-500/10 border border-red-500/25 rounded-xl bg-card shadow-xs">
                  <div className="flex items-start gap-4 text-right">
                    <div className="flex-1">
                      <h4 className="text-base font-black text-red-500 mb-1">CRITICAL ACTION: CLEAR ALL DATA</h4>
                      <p className="text-xs text-muted-foreground leading-relaxed mb-5">
                        This action will permanently delete all sales, products, customers, vendors and settings from the local database.
                        This process cannot be undone. Please ensure you have a backup before proceeding.
                      </p>
                      <Button
                        variant="destructive"
                        onClick={async () => {
                          const code = window.prompt("ENTER SECRET CODE TO PROCEED:");
                          if (code === '1234') {
                            if (window.confirm("ARE YOU ABSOLUTELY SURE? ALL DATA WILL BE WIPED.")) {
                              setIsClearingData(true);
                              await clearAllData();
                              setIsClearingData(false);
                              showSuccess("SYSTEM DATA WIPED SUCCESSFULLY");
                            }
                          } else if (code !== null) {
                            showError("INVALID SECRET CODE");
                          }
                        }}
                        className="bg-red-600 hover:bg-red-700 h-11 px-7 rounded-xl font-black gap-2 uppercase tracking-widest shadow-sm shadow-red-500/20 text-xs"
                        disabled={isClearingData}
                      >
                        <Trash2 className="h-4 w-4" /> {isClearingData ? "CLEARING..." : "WIPE SYSTEM DATA"}
                      </Button>
                    </div>
                    <div className="w-12 h-12 rounded-lg bg-red-500/20 flex items-center justify-center text-red-500 shrink-0">
                      <Shield className="h-6 w-6" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Telegram Integration Settings */}
            {activeTab === 'telegramSettings' && (
              <div className="space-y-6 text-right" dir="rtl">
                <div className="flex items-center gap-3 bg-card border border-border rounded-xl px-5 py-4">
                  <span className={cn("h-2.5 w-2.5 rounded-full shrink-0 ring-4", botInfo ? "bg-emerald-500 ring-emerald-500/20" : "bg-amber-500 ring-amber-500/20")} />
                  <div className="text-right flex-1">
                    <p className="text-sm font-black text-foreground">{botInfo ? 'Bot connected' : 'Connection not verified'}</p>
                    <p className="text-xs text-muted-foreground" dir="ltr">{botInfo ? '@' + botInfo.username : (telegramSettings.botUsername ? '@' + telegramSettings.botUsername : 'No bot configured')} · {webhookLiveUrl ? 'Cloud webhook active' : 'Browser polling mode'}</p>
                  </div>
                </div>

                {/* Bot Credentials & Connection Test */}
                <div className="bg-card border border-border p-5 rounded-xl space-y-6 shadow-xs">
                  <div className="flex items-center justify-between pb-4 border-b border-border">
                    <Button
                      type="button"
                      onClick={handleTestBot}
                      disabled={isTestingBot}
                      className="bg-[#229ED9] hover:bg-[#229ED9]/90 text-white font-black h-10 px-5 rounded-xl gap-2 text-xs shadow-sm"
                    >
                      {isTestingBot ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      <span>Test Bot Connection</span>
                    </Button>
                    <h4 className="text-base font-black text-foreground flex items-center gap-2">
                      <span>Bot Credentials</span>
                      <TelegramIcon className="h-4 w-4 text-[#229ED9]" />
                    </h4>
                  </div>

                  {botInfo && (
                    <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-right space-y-1">
                      <p className="text-xs font-black text-emerald-500 flex items-center justify-end gap-1.5">
                        <span>Bot Verified &amp; Connected Successfully!</span>
                        <CheckCircle2 className="h-4 w-4" />
                      </p>
                      <p className="text-xs font-mono text-muted-foreground">
                        Name: <b>{botInfo.first_name}</b> • Handle: <b>@{botInfo.username}</b> • ID: <code>{botInfo.id}</code>
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5 text-right">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block">
                        Bot Username (without @)
                      </Label>
                      <Input
                        value={telegramSettings.botUsername || ''}
                        onChange={(e) => handleSettingsChange('telegram', 'botUsername', e.target.value.replace('@', '').trim())}
                        placeholder="e.g. Bbacksh0p_bot"
                        className="h-11 bg-background border-border rounded-xl font-mono text-left text-xs font-bold"
                        dir="ltr"
                      />
                    </div>

                    <div className="space-y-1.5 text-right">
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block">
                        Telegram Bot Token (HTTP API)
                      </Label>
                      <Input
                        type="password"
                        value={telegramSettings.botToken || ''}
                        onChange={(e) => handleSettingsChange('telegram', 'botToken', e.target.value.trim())}
                        placeholder="e.g. 8815725998:AAHVMSujW5JM-ND4CJAzPr_Qsj_enXm2cYQ"
                        className="h-11 bg-background border-border rounded-xl font-mono text-left text-xs font-bold"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>

                {/* Automated Receipt Settings */}
                <div className="bg-card border border-border p-5 rounded-xl space-y-4 shadow-xs">
                  <h4 className="text-base font-black text-foreground pb-3 border-b border-border">
                    Automated Receipt Delivery
                  </h4>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                      <Switch
                        checked={telegramSettings.autoSendPaymentReceipts !== false}
                        onCheckedChange={(val) => handleSettingsChange('telegram', 'autoSendPaymentReceipts', val)}
                      />
                      <div className="text-right">
                        <p className="text-xs font-black text-foreground">Auto-Send Debt Payment Settlement Receipts</p>
                        <p className="text-[11px] text-muted-foreground">
                          Automatically send a formal receipt to the customer's Telegram whenever a credit balance is settled
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                      <Switch
                        checked={Boolean(telegramSettings.autoSendSaleReceipts)}
                        onCheckedChange={(val) => handleSettingsChange('telegram', 'autoSendSaleReceipts', val)}
                      />
                      <div className="text-right">
                        <p className="text-xs font-black text-foreground">Auto-Send Sales Receipts (Every Transaction)</p>
                        <p className="text-[11px] text-muted-foreground">
                          Automatically send an itemized receipt to linked customers on standard cash/card/split sales
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Nightly Store Close Daily Briefing (B BACK Group) */}
                <div className="bg-card border border-border p-5 rounded-xl space-y-4 shadow-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-border">
                    <Button
                      type="button"
                      onClick={handleTestBriefing}
                      disabled={isSendingTestBriefing || (!groupChatIdInput && !shopSettings?.telegramGroupChatId)}
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs font-bold gap-1.5 bg-[#229ED9]/10 text-[#229ED9] border-[#229ED9]/30 hover:bg-[#229ED9]/20"
                    >
                      {isSendingTestBriefing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" />
                      )}
                      <span>Send Test Briefing to Group</span>
                    </Button>
                    <div className="text-right">
                      <h4 className="text-base font-black text-foreground">
                        Nightly "Store Close" Daily Briefing (B BACK Group)
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Clean daily summary automatically sent to the "B BACK" Telegram group at midnight
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                      <span className="font-mono text-xs font-bold text-foreground bg-background/80 px-3 py-1.5 rounded-lg border border-border">
                        {groupChatIdInput || shopSettings?.telegramGroupChatId ? `Chat ID: ${groupChatIdInput || shopSettings?.telegramGroupChatId}` : '⚠️ Not configured'}
                      </span>
                      <div className="text-right">
                        <p className="text-xs font-black text-foreground">Destination Group</p>
                        <p className="text-[11px] text-muted-foreground">
                          Delivers directly to the store Telegram group configured below
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse inline-block" />
                        Always Active
                      </span>
                      <div className="text-right">
                        <p className="text-xs font-black text-foreground">Auto-Send Midnight Store Close Summary</p>
                        <p className="text-[11px] text-muted-foreground">
                          Sends daily total sales breakdown (Cash | Transfer | Credit), credit collections settled today, and top selling items. Always active — cannot be disabled.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Automated Customer Tab Overdue & 90% Threshold Reminders */}
                <div className="bg-card border border-border p-5 rounded-xl space-y-4 shadow-xs">
                  <h4 className="text-base font-black text-foreground pb-3 border-b border-border">
                    Automated Customer Tab Overdue Reminders
                  </h4>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                      <Switch
                        checked={telegramSettings.autoMonthlyCreditReminder !== false}
                        onCheckedChange={(val) => handleSettingsChange('telegram', 'autoMonthlyCreditReminder', val)}
                      />
                      <div className="text-right">
                        <p className="text-xs font-black text-foreground">1st of Every Month Tab Reminders</p>
                        <p className="text-[11px] text-muted-foreground">
                          Politely sends friendly private balance reminders with direct [ 📤 Send Transfer Slip ] button on the 1st of each month
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                      <Switch
                        checked={telegramSettings.autoCreditReminderThreshold !== false}
                        onCheckedChange={(val) => handleSettingsChange('telegram', 'autoCreditReminderThreshold', val)}
                      />
                      <div className="text-right">
                        <p className="text-xs font-black text-foreground">Credit Threshold Alert (When Tab Crosses Limit)</p>
                        <p className="text-[11px] text-muted-foreground">
                          Automatically notifies linked customers when their outstanding tab reaches or exceeds threshold percentage
                        </p>
                      </div>
                    </div>

                    <div className="p-4 bg-muted/40 rounded-lg border border-border space-y-1.5 text-right">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-primary">
                          {telegramSettings.creditReminderThresholdPct || 90}%
                        </span>
                        <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block">
                          Credit Limit Threshold Percentage
                        </Label>
                      </div>
                      <Input
                        type="number"
                        min="50"
                        max="100"
                        value={telegramSettings.creditReminderThresholdPct || 90}
                        onChange={(e) => handleSettingsChange('telegram', 'creditReminderThresholdPct', Number(e.target.value))}
                        className="h-10 bg-background border-border rounded-xl font-mono text-left w-32 text-xs"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>

                {/* 24/7 Cloud Webhook & Hosting Configuration */}
                <div className="bg-card border border-border p-5 rounded-xl space-y-4 shadow-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-border">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        onClick={fetchWebhookStatus}
                        disabled={isLoadingWebhookStatus}
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs font-bold gap-1.5"
                      >
                        <RefreshCw className={cn("h-3.5 w-3.5", isLoadingWebhookStatus && "animate-spin")} />
                        <span>Check Status</span>
                      </Button>
                      {webhookLiveUrl ? (
                        <Button
                          type="button"
                          onClick={handleDeleteWebhook}
                          disabled={isRegisteringWebhook}
                          variant="destructive"
                          size="sm"
                          className="h-8 text-xs font-bold"
                        >
                          Switch to Browser Mode
                        </Button>
                      ) : null}
                    </div>
                    <div className="text-right">
                      <h4 className="text-base font-black text-foreground">
                        24/7 Cloud Bot Hosting (Always Active)
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Keep bot responding 24/7 even when POS computer is turned off
                      </p>
                    </div>
                  </div>

                  {/* Current Mode Badge */}
                  <div className="p-4 rounded-lg border bg-muted/40 border-border flex items-center justify-between">
                    <div className="text-left">
                      {webhookLiveUrl ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                          <CheckCircle2 className="h-3.5 w-3.5" /> 24/7 Cloud Webhook Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
                          🟡 Live Browser Polling Mode (Active while POS open)
                        </span>
                      )}
                      {webhookLiveUrl && (
                        <p className="text-[11px] font-mono text-muted-foreground mt-1.5 truncate max-w-md">
                          {webhookLiveUrl}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-foreground">Current Operating Mode</p>
                      <p className="text-[10px] text-muted-foreground">
                        {webhookLiveUrl ? "Responses handled in cloud 24/7" : "Responses handled by active POS browser tab"}
                      </p>
                    </div>
                  </div>

                  {/* 1-Click Activate Vercel Webhook */}
                  <div className="p-4 rounded-lg border border-primary/20 bg-primary/5 flex items-center justify-between">
                    <Button
                      type="button"
                      onClick={handleActivateVercelWebhook}
                      disabled={isRegisteringWebhook}
                      className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold h-10 px-5 rounded-xl gap-2 text-xs"
                    >
                      {isRegisteringWebhook ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                      <span>🚀 Activate 24/7 Cloud Mode</span>
                    </Button>
                    <div className="text-right">
                      <p className="text-xs font-black text-foreground">One-Click Vercel Cloud Webhook</p>
                      <p className="text-[11px] text-muted-foreground">
                        Connects <code className="text-primary font-mono text-[10px]">/api/telegram-webhook</code> on your live website for 24/7 instant replies
                      </p>
                    </div>
                  </div>

                  {/* Custom URL Option */}
                  <div className="space-y-1.5 text-right">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block">
                      Custom Webhook URL (Optional)
                    </Label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        onClick={handleRegisterWebhook}
                        disabled={isRegisteringWebhook || !webhookUrlInput}
                        variant="outline"
                        className="font-bold h-11 px-4 rounded-xl text-xs shrink-0"
                      >
                        Save Custom URL
                      </Button>
                      <Input
                        value={webhookUrlInput}
                        onChange={(e) => {
                          setWebhookUrlInput(e.target.value);
                          handleSettingsChange('telegram', 'webhookUrl', e.target.value);
                        }}
                        placeholder="https://YOUR_DOMAIN/api/telegram-webhook"
                        className="h-11 bg-background border-border rounded-xl font-mono text-left text-xs"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>

                {/* B BACK Group Forwarding Card */}
                <div className="bg-card border border-border p-5 rounded-xl space-y-4 shadow-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-border">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleTestGroupNotification}
                        disabled={isSendingGroupTest}
                        className="h-9 text-xs font-bold gap-1.5 rounded-xl border-border"
                      >
                        {isSendingGroupTest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        <span>Test Group Message</span>
                      </Button>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <h4 className="text-base font-black text-foreground">
                          B BACK Telegram Group Forwarding
                        </h4>
                        {shopSettings?.telegramGroupChatId ? (
                          <Badge className="bg-green-500/20 text-green-400 border-green-500/30 text-xs">
                            CONNECTED
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-xs">
                            AUTO-DETECT READY
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Automatically forwards all customer transfer slips and profile details to your "B BACK" group
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block text-right mb-1">
                        Group Chat ID (Auto-detected or Manual)
                      </Label>
                      <div className="flex gap-2" dir="ltr">
                        <Button
                          type="button"
                          onClick={handleSaveGroupChatId}
                          variant="outline"
                          className="font-bold h-11 px-4 rounded-xl text-xs shrink-0"
                        >
                          Save Group ID
                        </Button>
                        <Input
                          value={groupChatIdInput}
                          onChange={(e) => setGroupChatIdInput(e.target.value)}
                          placeholder="e.g. -1001234567890"
                          className="h-11 bg-background border-border rounded-xl font-mono text-left text-xs"
                          dir="ltr"
                        />
                      </div>
                    </div>

                    <div className="p-3.5 bg-muted/40 border border-border rounded-lg text-xs space-y-1 text-right" dir="rtl">
                      <p className="font-bold text-foreground">އޮޓޮމެޓިކުން ގްރޫޕް ގުޅައިދޭނެ ގޮތް:</p>
                      <p className="text-muted-foreground text-[11px]">
                        1. ޓެލެގްރާމްގައި ހަދާފައިވާ "B BACK" ގްރޫޕަށް <span className="font-mono text-primary font-bold">@Bbacksh0p_bot</span> އެޑްކޮށްލައްވާ.
                      </p>
                      <p className="text-muted-foreground text-[11px]">
                        2. ގްރޫޕަށް ކޮންމެވެސް މެސެޖެއް ނުވަތަ <span className="font-mono text-primary font-bold">/setgroup</span> ފޮނުވާލައްވާ.
                      </p>
                      <p className="text-muted-foreground text-[11px]">
                        3. ބޮޓުން އަމިއްލައަށް ގްރޫޕް ދެނެގަނެ، ކަސްޓަމަރުން ފޮނުވާ ހުރިހާ ސްލިޕްތަކެއް ވަގުތުން މި ގްރޫޕަށް ފޯވާރޑް ކުރާނެއެވެ!
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bot Commands Management Card */}
                <div className="bg-card border border-border p-5 rounded-xl space-y-4 shadow-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-border">
                    <Button
                      type="button"
                      onClick={handleSyncCommands}
                      disabled={isSyncingCommands}
                      className="bg-[#229ED9] hover:bg-[#229ED9]/90 text-white font-bold h-9 px-4 rounded-xl gap-2 text-xs"
                    >
                      {isSyncingCommands ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      <span>Sync Bot Menu</span>
                    </Button>
                    <div className="text-right">
                      <h4 className="text-base font-black text-foreground">
                        Bot Menu Commands
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Official Telegram [/] popup menu buttons &amp; automated responses
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3" dir="ltr">
                    {BOT_COMMANDS.map((cmd) => (
                      <div key={cmd.command} className="p-3 bg-muted/40 border border-border rounded-lg flex items-start gap-3">
                        <code className="px-2 py-1 bg-primary/10 text-primary font-mono font-bold text-xs rounded-lg shrink-0">
                          /{cmd.command}
                        </code>
                        <div className="text-xs">
                          <p className="font-bold text-foreground">{cmd.description}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">Automated bot reply enabled ✅</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-muted-foreground text-right" dir="rtl">
                    ބޮޓުގެ ކޮމާންޑްތައް ޓެލެގްރާމްގެ [/] މެނޫއަށް އަޕްޑޭޓްކުރުމަށް "Sync Bot Menu" އަށް ފިއްތާލައްވާ. ކަސްޓަމަރުން މި ކޮމާންޑްތައް ފޮނުވުމުން އަމިއްލައަށް ޖަވާބު ދެވޭނެއެވެ.
                  </p>
                </div>

                {/* Database Migration Instructions */}
                <div className="bg-card border border-border p-5 rounded-xl space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard.writeText(`ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS telegram_chat_id BIGINT UNIQUE;
CREATE INDEX IF NOT EXISTS idx_customers_telegram_chat_id ON public.customers(telegram_chat_id);
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to customers" ON public.customers;
CREATE POLICY "Allow all access to customers" ON public.customers FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.customers TO anon, authenticated;

-- Users table permissions
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to users" ON public.users;
CREATE POLICY "Allow all access to users" ON public.users FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.users TO anon, authenticated;

-- Purchases & Vendors permissions (Local Purchases)
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to purchases" ON public.purchases;
DROP POLICY IF EXISTS "Allow authenticated users full access to purchases" ON public.purchases;
CREATE POLICY "Allow all access to purchases" ON public.purchases FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.purchases TO anon, authenticated;

ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to vendors" ON public.vendors;
DROP POLICY IF EXISTS "Allow authenticated users full access to vendors" ON public.vendors;
CREATE POLICY "Allow all access to vendors" ON public.vendors FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON TABLE public.vendors TO anon, authenticated;`);
                        showSuccess("SQL copied to clipboard!");
                      }}
                      className="h-8 text-xs font-bold gap-1.5"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy SQL</span>
                    </Button>
                    <h4 className="text-sm font-black text-foreground">
                      Supabase SQL Migration Helper
                    </h4>
                  </div>

                  <div className="p-3 bg-muted/40 border border-border rounded-xl font-mono text-xs text-foreground/80 overflow-x-auto text-left" dir="ltr">
                    <code>
                      -- Customers &amp; Telegram<br />
                      ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS telegram_chat_id BIGINT UNIQUE;<br />
                      CREATE POLICY "Allow all access to customers" ON public.customers FOR ALL USING (true) WITH CHECK (true);<br />
                      GRANT ALL ON TABLE public.customers TO anon, authenticated;<br /><br />
                      -- Users Management<br />
                      ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;<br />
                      DROP POLICY IF EXISTS "Allow all access to users" ON public.users;<br />
                      CREATE POLICY "Allow all access to users" ON public.users FOR ALL USING (true) WITH CHECK (true);<br />
                      GRANT ALL ON TABLE public.users TO anon, authenticated;<br /><br />
                      -- Purchases &amp; Vendors (Local Purchase)<br />
                      ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;<br />
                      CREATE POLICY "Allow all access to purchases" ON public.purchases FOR ALL USING (true) WITH CHECK (true);<br />
                      GRANT ALL ON TABLE public.purchases TO anon, authenticated;<br />
                      ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;<br />
                      CREATE POLICY "Allow all access to vendors" ON public.vendors FOR ALL USING (true) WITH CHECK (true);<br />
                      GRANT ALL ON TABLE public.vendors TO anon, authenticated;
                    </code>
                  </div>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
      <UserDialog
        open={userDialogOpen}
        onOpenChange={(open) => setUserDialogOpen(open)}
        user={selectedUser}
        onSave={() => { }}
      />
      <CustomerDisplayOfferDialog
        open={isOfferDialogOpen}
        onOpenChange={setIsOfferDialogOpen}
        onSave={handleAddOffer}
      />
    </div>
  );
};

export default Admin;