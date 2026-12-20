# Graph Report - sleepymeerkatglow-main  (2026-12-20)

## Corpus Check
- 184 files · ~498,837 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: (none) 3, .ico 3, .css 2)

## Summary
- 1169 nodes · 4793 edges · 81 communities (50 shown, 31 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d47f1764`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- react
- ProductDialog.tsx
- supabase
- cn
- dependencies
- devDependencies
- Shop.tsx
- AppContext.tsx
- sidebar.tsx
- package.json
- Layout.tsx
- App.tsx
- build-vercel.mjs
- Product
- compilerOptions
- pagination.tsx
- components.json
- manifest.json
- drawer.tsx
- compilerOptions
- build
- compilerOptions
- carousel.tsx
- vite.config.ts
- POS.tsx
- index.ts
- form.tsx
- scripts
- chart.tsx
- sheet.tsx
- AddCreditSaleDialog.tsx
- toast.tsx
- generate-pwa-icons.mjs
- ShopHelperMascot.tsx
- AuthContext.tsx
- ErrorBoundary.tsx
- electron
- navigation-menu.tsx
- telegramService.ts
- hooks/use-toast.ts
- class-variance-authority
- AppProviderWithPriceDialog.tsx
- ThemeProvider.tsx
- llamaService.ts
- vercel.json
- breadcrumb.tsx
- input-otp.tsx
- @radix-ui/react-aspect-ratio
- AppContext.tsx
- framer-motion
- @hookform/resolvers@^3.9.0
- auth.ts
- slider.tsx
- jsbarcode
- html5-qrcode
- @radix-ui/react-toggle-group
- next-themes
- recharts
- @radix-ui/react-toast
- x64
- @radix-ui/react-accordion
- @radix-ui/react-checkbox
- @radix-ui/react-dialog
- Admin.tsx
- @radix-ui/react-dropdown-menu
- @radix-ui/react-popover
- @radix-ui/react-select
- @radix-ui/react-separator
- @radix-ui/react-switch
- @radix-ui/react-slot
- @radix-ui/react-tabs
- react-dom
- react-hook-form
- @radix-ui/react-menubar
- @types/jsbarcode@^3.11.4
- zod@^3.23.8
- jspdf-autotable.d.ts

## God Nodes (most connected - your core abstractions)
1. `cn()` - 299 edges
2. `Button` - 112 edges
3. `react` - 112 edges
4. `DialogContent` - 97 edges
5. `DialogTitle` - 94 edges
6. `DialogHeader()` - 92 edges
7. `Input` - 92 edges
8. `DialogDescription` - 88 edges
9. `showError()` - 79 edges
10. `showSuccess()` - 78 edges

## Surprising Connections (you probably didn't know these)
- `App()` --calls--> `NotFound()`  [EXTRACTED]
  src/App.tsx → src/pages/NotFound.tsx
- `AlertDialogFooter()` --calls--> `cn()`  [EXTRACTED]
  src/components/ui/alert-dialog.tsx → src/lib/utils.ts
- `AlertDialogHeader()` --calls--> `cn()`  [EXTRACTED]
  src/components/ui/alert-dialog.tsx → src/lib/utils.ts
- `Pagination()` --calls--> `cn()`  [EXTRACTED]
  src/components/ui/pagination.tsx → src/lib/utils.ts
- `PaginationEllipsis()` --calls--> `cn()`  [EXTRACTED]
  src/components/ui/pagination.tsx → src/lib/utils.ts

## Import Cycles
- 2-file cycle: `src/context/AppContext.tsx -> src/services/telegramService.ts -> src/context/AppContext.tsx`
- 2-file cycle: `src/components/BankNotificationsDialog.tsx -> src/context/AppContext.tsx -> src/components/BankNotificationsDialog.tsx`

## Communities (81 total, 31 thin omitted)

### Community 0 - "react"
Cohesion: 0.11
Nodes (103): lucide-react, react, react-i18next, App(), AppCloseConfirmDialog(), BankNotificationsDialog(), CustomerAddDialog(), CustomerDisplayOfferDialog() (+95 more)

### Community 1 - "ProductDialog.tsx"
Cohesion: 0.11
Nodes (33): DropdownMenuContent, DropdownMenuItem, ProductFlavour, InventoryFilterType, Products(), ProductSortKey, buildTranslationMemory(), callGeminiWithRetry() (+25 more)

### Community 3 - "cn"
Cohesion: 0.07
Nodes (44): AccordionContent, AccordionItem, AccordionTrigger, Avatar, AvatarFallback, AvatarImage, CardFooter, ContextMenuCheckboxItem (+36 more)

### Community 4 - "dependencies"
Cohesion: 0.05
Nodes (40): dependencies, axios@^1.13.2, class-variance-authority@^0.7.1, date-fns@^3.6.0, embla-carousel-react@^8.3.0, i18next@^25.7.4, jspdf@^4.0.0, jspdf-autotable@^5.0.7 (+32 more)

### Community 5 - "devDependencies"
Cohesion: 0.07
Nodes (31): devDependencies, autoprefixer@^10.4.20, electron-builder@^26.15.3, eslint@^9.9.0, @eslint/js@^9.9.0, eslint-plugin-react-hooks@^5.1.0-rc.0, eslint-plugin-react-refresh@^0.4.9, globals@^15.9.0 (+23 more)

### Community 6 - "Shop.tsx"
Cohesion: 0.14
Nodes (34): OnlineOrdersDialogProps, ShopHelperMascot(), ShopSettings, Shop(), STATUS_BADGE_MAP, checkRegistrationStatus(), codesMatch(), completeShopPasswordSetup() (+26 more)

### Community 7 - "AppContext.tsx"
Cohesion: 0.07
Nodes (35): BANK_WEBHOOK_ROW_ID, BankNotificationsDialogProps, AccountingSettings, AppContext, AppContextProvider(), AppContextType, Cart, DayOfWeekKey (+27 more)

### Community 8 - "sidebar.tsx"
Cohesion: 0.08
Nodes (27): Sidebar, SidebarContent, SidebarContext, SidebarFooter, SidebarGroup, SidebarGroupAction, SidebarGroupContent, SidebarGroupLabel (+19 more)

### Community 9 - "package.json"
Cohesion: 0.07
Nodes (29): author, clsx@^2.1.1, cmdk@^1.0.0, html2pdf.js@^0.14.0, input-otp@^1.2.4, qrcode.react@^4.2.0, @radix-ui/react-alert-dialog@^1.1.1, @radix-ui/react-avatar@^1.1.0 (+21 more)

### Community 10 - "Layout.tsx"
Cohesion: 0.24
Nodes (8): AmbientBackground, BankAlertPill(), Layout(), LayoutProps, ProtectedRoute(), ProtectedRouteProps, PulsatingDots(), PulsatingDotsProps

### Community 11 - "App.tsx"
Cohesion: 0.17
Nodes (8): react-router-dom@^6.26.2, react-router-dom, queryClient, Toaster(), ToasterProps, resources, updateSW, NotFound()

### Community 12 - "build-vercel.mjs"
Cohesion: 0.05
Nodes (32): { app, BrowserWindow, ipcMain, globalShortcut, Menu }, gotTheLock, path, url, { privateKey, publicKey }, png-to-ico@^3.0.2, png-to-ico, adminPath (+24 more)

### Community 13 - "Product"
Cohesion: 0.10
Nodes (21): NewCreditSale, CustomerAddDialogProps, ExcelImportDialogProps, ParsedProduct, SelectedItem, FlavourSelectionDialogProps, NearExpiryBroadcastDialogProps, PendingRegistrationsDialogProps (+13 more)

### Community 14 - "compilerOptions"
Cohesion: 0.10
Nodes (20): compilerOptions, allowImportingTsExtensions, baseUrl, isolatedModules, jsx, lib, module, moduleDetection (+12 more)

### Community 15 - "pagination.tsx"
Cohesion: 0.13
Nodes (18): AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter(), AlertDialogHeader(), AlertDialogOverlay, AlertDialogTitle (+10 more)

### Community 16 - "components.json"
Cohesion: 0.12
Nodes (16): aliases, components, hooks, lib, ui, utils, rsc, $schema (+8 more)

### Community 17 - "manifest.json"
Cohesion: 0.12
Nodes (15): background_color, categories, description, display, display_override, icons, id, name (+7 more)

### Community 18 - "drawer.tsx"
Cohesion: 0.29
Nodes (6): DrawerContent, DrawerDescription, DrawerFooter(), DrawerHeader(), DrawerOverlay, DrawerTitle

### Community 19 - "compilerOptions"
Cohesion: 0.12
Nodes (15): compilerOptions, allowImportingTsExtensions, isolatedModules, lib, module, moduleDetection, moduleResolution, noEmit (+7 more)

### Community 20 - "build"
Cohesion: 0.13
Nodes (15): build, appId, directories, files, nsis, productName, win, output (+7 more)

### Community 21 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, allowJs, baseUrl, forceConsistentCasingInFileNames, noImplicitAny, noUnusedLocals, noUnusedParameters, paths (+6 more)

### Community 22 - "carousel.tsx"
Cohesion: 0.19
Nodes (13): Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext, CarouselOptions (+5 more)

### Community 23 - "vite.config.ts"
Cohesion: 0.22
Nodes (8): @dyad-sh/react-vite-component-tagger@^0.8.0, vite@^6.3.4, vite-plugin-pwa@^1.3.0, @vitejs/plugin-react-swc@^3.9.0, @dyad-sh/react-vite-component-tagger, vite, vite-plugin-pwa, @vitejs/plugin-react-swc

### Community 24 - "POS.tsx"
Cohesion: 0.14
Nodes (23): PosShortcutSettings(), PosShortcutSettingsProps, RESERVED_COMBOS, TooltipContent, CartQtyStepper(), POS(), fetchAllOnlineOrders(), fetchPendingRegistrations() (+15 more)

### Community 25 - "index.ts"
Cohesion: 0.18
Nodes (4): corsHeaders, getGroupOrOwnerChatId(), getTelegramGroupConfig(), supabase

### Community 26 - "form.tsx"
Cohesion: 0.23
Nodes (10): FormControl, FormDescription, FormFieldContext, FormFieldContextValue, FormItem, FormItemContext, FormItemContextValue, FormLabel (+2 more)

### Community 27 - "scripts"
Cohesion: 0.17
Nodes (12): scripts, build, build:dev, build:vercel, dev, electron:build, electron:build:arm64, electron:build:portable:x64 (+4 more)

### Community 28 - "chart.tsx"
Cohesion: 0.27
Nodes (10): ChartConfig, ChartContainer, ChartContext, ChartContextProps, ChartLegendContent, ChartStyle(), ChartTooltipContent, getPayloadConfigFromPayload() (+2 more)

### Community 29 - "sheet.tsx"
Cohesion: 0.28
Nodes (8): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetTitle, sheetVariants

### Community 30 - "AddCreditSaleDialog.tsx"
Cohesion: 0.21
Nodes (14): AddCreditSaleDialog(), AddCreditSaleDialogProps, Command, CommandDialog(), CommandDialogProps, CommandEmpty, CommandGroup, CommandInput (+6 more)

### Community 31 - "toast.tsx"
Cohesion: 0.38
Nodes (8): Toast, ToastAction, ToastClose, ToastDescription, ToastTitle, toastVariants, ToastViewport, Toaster()

### Community 32 - "generate-pwa-icons.mjs"
Cohesion: 0.28
Nodes (4): crc32(), createPNG(), makeChunk(), publicDir

### Community 33 - "ShopHelperMascot.tsx"
Cohesion: 0.50
Nodes (3): ShopHelperMascotProps, TIPS_GUEST, TIPS_LOGGED_IN

### Community 34 - "AuthContext.tsx"
Cohesion: 0.11
Nodes (22): forwardSlipToGroup(), getTelegramFileUrl(), getTelegramGroupConfig(), handler(), saveTelegramGroupConfig(), sendTelegramMessage(), supabase, @supabase/supabase-js@^2.93.2 (+14 more)

### Community 35 - "ErrorBoundary.tsx"
Cohesion: 0.25
Nodes (3): ErrorBoundary, Props, State

### Community 36 - "electron"
Cohesion: 0.50
Nodes (3): { contextBridge, ipcRenderer }, electron@^45.0.0, electron

### Community 37 - "navigation-menu.tsx"
Cohesion: 0.32
Nodes (7): NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle, NavigationMenuViewport

### Community 38 - "telegramService.ts"
Cohesion: 0.15
Nodes (31): answerCallbackQuery(), calculateExecutiveBriefingData(), checkAndLinkCustomerLive(), deleteTelegramWebhook(), ExecutiveBriefingData, formatAutoTransferToCreditMessage(), formatExecutiveBriefingMessage(), formatNearExpiryClearanceBroadcastMessage() (+23 more)

### Community 39 - "hooks/use-toast.ts"
Cohesion: 0.16
Nodes (17): ToastActionElement, ToastProps, Action, ActionType, _actionTypes, addToRemoveQueue(), dispatch(), genId() (+9 more)

### Community 40 - "class-variance-authority"
Cohesion: 0.14
Nodes (13): class-variance-authority, Alert, AlertDescription, AlertTitle, alertVariants, HoverCardContent, ResizableHandle(), ResizablePanelGroup() (+5 more)

### Community 41 - "AppProviderWithPriceDialog.tsx"
Cohesion: 0.39
Nodes (7): PriceFixDialogProps, ProductPriceUpdate, AppProviderWithPriceDialog(), loadPriceFixDismissals(), PriceFixDialogManager(), PriceFixDismissEntry, savePriceFixDismissal()

### Community 42 - "ThemeProvider.tsx"
Cohesion: 0.25
Nodes (7): initialState, Theme, ThemeProvider(), ThemeProviderContext, ThemeProviderProps, ThemeProviderState, useTheme()

### Community 43 - "llamaService.ts"
Cohesion: 0.33
Nodes (3): LlamaConfig, LlamaResponse, LlamaService

### Community 44 - "vercel.json"
Cohesion: 0.33
Nodes (5): buildCommand, framework, headers, outputDirectory, rewrites

### Community 45 - "breadcrumb.tsx"
Cohesion: 0.25
Nodes (7): Breadcrumb, BreadcrumbEllipsis(), BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator()

### Community 46 - "input-otp.tsx"
Cohesion: 0.40
Nodes (4): InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot

### Community 48 - "AppContext.tsx"
Cohesion: 0.11
Nodes (61): date-fns, jspdf, jspdf-autotable, react-day-picker, xlsx, InvoiceViewDialog(), InvoiceViewDialogProps, SaleEditDialogProps (+53 more)

### Community 52 - "slider.tsx"
Cohesion: 0.50
Nodes (3): @radix-ui/react-slider@^1.2.0, @radix-ui/react-slider, Slider

### Community 59 - "x64"
Cohesion: 0.50
Nodes (3): x64, firstOrDefaultFilePatterns, nodeModuleFilePatterns

### Community 63 - "Admin.tsx"
Cohesion: 0.17
Nodes (15): Props, PWAInstallButton(), Switch, CustomerDisplayOffer, Admin(), DAY_ORDER, DEFAULT_WEEKLY_OPENING_HOURS, BOT_COMMANDS (+7 more)

## Knowledge Gaps
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `react`, `ProductDialog.tsx`, `Shop.tsx`, `AppContext.tsx`, `sidebar.tsx`, `pagination.tsx`, `drawer.tsx`, `carousel.tsx`, `POS.tsx`, `form.tsx`, `chart.tsx`, `sheet.tsx`, `AddCreditSaleDialog.tsx`, `toast.tsx`, `ShopHelperMascot.tsx`, `navigation-menu.tsx`, `class-variance-authority`, `breadcrumb.tsx`, `input-otp.tsx`, `AppContext.tsx`, `slider.tsx`, `Admin.tsx`?**
  _High betweenness centrality (0.226) - this node is a cross-community bridge._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.10610304727951787 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `ProductDialog.tsx`, `cn`, `dependencies`, `Shop.tsx`, `AppContext.tsx`, `sidebar.tsx`, `package.json`, `Layout.tsx`, `App.tsx`, `pagination.tsx`, `drawer.tsx`, `carousel.tsx`, `POS.tsx`, `form.tsx`, `chart.tsx`, `sheet.tsx`, `AddCreditSaleDialog.tsx`, `toast.tsx`, `ShopHelperMascot.tsx`, `AuthContext.tsx`, `ErrorBoundary.tsx`, `navigation-menu.tsx`, `hooks/use-toast.ts`, `class-variance-authority`, `AppProviderWithPriceDialog.tsx`, `ThemeProvider.tsx`, `breadcrumb.tsx`, `input-otp.tsx`, `AppContext.tsx`, `slider.tsx`, `Admin.tsx`?**
  _High betweenness centrality (0.138) - this node is a cross-community bridge._
- **Should `ProductDialog.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11033681765389082 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `react` to `ProductDialog.tsx`, `cn`, `dependencies`, `Shop.tsx`, `AppContext.tsx`, `sidebar.tsx`, `package.json`, `Layout.tsx`, `pagination.tsx`, `carousel.tsx`, `POS.tsx`, `sheet.tsx`, `AddCreditSaleDialog.tsx`, `toast.tsx`, `ShopHelperMascot.tsx`, `ErrorBoundary.tsx`, `navigation-menu.tsx`, `class-variance-authority`, `breadcrumb.tsx`, `input-otp.tsx`, `AppContext.tsx`, `Admin.tsx`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.07013574660633484 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.04878048780487805 - nodes in this community are weakly interconnected._