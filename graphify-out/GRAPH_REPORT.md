# Graph Report - sleepymeerkatglow-main  (2026-12-12)

## Corpus Check
- 183 files · ~494,386 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 12 file(s) not represented in the graph (top: (none) 3, .ico 3, .css 2)

## Summary
- 1158 nodes · 4757 edges · 81 communities (49 shown, 32 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `96a5eeae`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- react
- POS.tsx
- AppContext.tsx
- cn
- dependencies
- devDependencies
- Shop.tsx
- utils.ts
- sidebar.tsx
- package.json
- Admin.tsx
- refactor_colors.cjs
- build-vercel.mjs
- prebuild.js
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
- ref_path
- index.ts
- form.tsx
- scripts
- chart.tsx
- sheet.tsx
- AddCreditSaleDialog.tsx
- electron
- generate-pwa-icons.mjs
- ShopHelperMascot.tsx
- telegram-webhook.ts
- DailySales.tsx
- framer-motion
- navigation-menu.tsx
- telegramService.ts
- hooks/use-toast.ts
- class-variance-authority
- restore-to-new-supabase.mjs
- @hookform/resolvers@^3.9.0
- llamaService.ts
- vercel.json
- refactor.cjs
- ErrorBoundary
- html2pdf.js@^0.14.0
- Button
- next-themes
- main.cjs
- auth.ts
- slider.tsx
- main.tsx
- @radix-ui/react-accordion
- @radix-ui/react-avatar
- @radix-ui/react-collapsible
- supabase.ts
- @radix-ui/react-toast
- x64
- react-dom
- @radix-ui/react-checkbox
- @radix-ui/react-navigation-menu
- @radix-ui/react-radio-group
- @radix-ui/react-scroll-area
- @radix-ui/react-alert-dialog
- @radix-ui/react-context-menu
- @radix-ui/react-dialog
- @radix-ui/react-switch
- @radix-ui/react-separator
- @radix-ui/react-toggle
- @radix-ui/react-tabs
- tailwind-merge
- recharts
- @types/jsbarcode@^3.11.4
- zod@^3.23.8
- jspdf-autotable.d.ts

## God Nodes (most connected - your core abstractions)
1. `cn()` - 299 edges
2. `react` - 112 edges
3. `Button` - 112 edges
4. `DialogContent` - 97 edges
5. `DialogTitle` - 94 edges
6. `DialogHeader()` - 92 edges
7. `Input` - 91 edges
8. `DialogDescription` - 88 edges
9. `showError()` - 79 edges
10. `showSuccess()` - 78 edges

## Surprising Connections (you probably didn't know these)
- `CommandShortcut()` --calls--> `cn()`  [EXTRACTED]
  src/components/ui/command.tsx → src/lib/utils.ts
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

## Communities (81 total, 32 thin omitted)

### Community 0 - "react"
Cohesion: 0.10
Nodes (43): react-router-dom@^6.26.2, react, react-router-dom, App(), queryClient, AmbientBackground, BankAlertPill(), ExcelImportDialog() (+35 more)

### Community 1 - "POS.tsx"
Cohesion: 0.07
Nodes (53): PosShortcutSettings(), PosShortcutSettingsProps, RESERVED_COMBOS, ProductDialog(), DropdownMenuContent, DropdownMenuItem, SelectContent, SelectItem (+45 more)

### Community 2 - "AppContext.tsx"
Cohesion: 0.08
Nodes (35): BANK_WEBHOOK_ROW_ID, BankNotificationsDialogProps, AccountingSettings, AppContext, AppContextProvider(), AppContextType, Cart, DayOfWeekKey (+27 more)

### Community 3 - "cn"
Cohesion: 0.06
Nodes (49): AccordionContent, AccordionItem, AccordionTrigger, Avatar, AvatarFallback, AvatarImage, Breadcrumb, BreadcrumbEllipsis() (+41 more)

### Community 4 - "dependencies"
Cohesion: 0.05
Nodes (39): dependencies, axios@^1.13.2, cmdk@^1.0.0, date-fns@^3.6.0, html5-qrcode@^2.3.8, jspdf@^4.0.0, jspdf-autotable@^5.0.7, lucide-react@^0.462.0 (+31 more)

### Community 5 - "devDependencies"
Cohesion: 0.07
Nodes (31): devDependencies, autoprefixer@^10.4.20, electron-builder@^26.15.3, eslint@^9.9.0, @eslint/js@^9.9.0, eslint-plugin-react-hooks@^5.1.0-rc.0, eslint-plugin-react-refresh@^0.4.9, globals@^15.9.0 (+23 more)

### Community 6 - "Shop.tsx"
Cohesion: 0.14
Nodes (35): OnlineOrdersDialogProps, ShopHelperMascot(), ShopSettings, Shop(), STATUS_BADGE_MAP, checkRegistrationStatus(), codesMatch(), completeShopPasswordSetup() (+27 more)

### Community 7 - "utils.ts"
Cohesion: 0.11
Nodes (16): DraftPurchaseItem, isProductZeroTax(), HoverCardContent, InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot, RadioGroup (+8 more)

### Community 8 - "sidebar.tsx"
Cohesion: 0.08
Nodes (29): Separator, SidebarContent, SidebarContext, SidebarFooter, SidebarGroup, SidebarGroupAction, SidebarGroupContent, SidebarGroupLabel (+21 more)

### Community 9 - "package.json"
Cohesion: 0.07
Nodes (29): author, clsx@^2.1.1, embla-carousel-react@^8.3.0, i18next@^25.7.4, input-otp@^1.2.4, jsbarcode@^3.12.3, qrcode.react@^4.2.0, @radix-ui/react-popover@^1.1.1 (+21 more)

### Community 10 - "Admin.tsx"
Cohesion: 0.18
Nodes (14): Props, PWAInstallButton(), CustomerDisplayOffer, Admin(), DAY_ORDER, DEFAULT_WEEKLY_OPENING_HOURS, BOT_COMMANDS, DEFAULT_TELEGRAM_BOT_TOKEN (+6 more)

### Community 11 - "refactor_colors.cjs"
Cohesion: 0.40
Nodes (4): files, fs, path, walkSync()

### Community 12 - "build-vercel.mjs"
Cohesion: 0.18
Nodes (7): { privateKey, publicKey }, __dirname, indexPath, mainPath, modifiedHtml, originalHtml, rootDir

### Community 13 - "prebuild.js"
Cohesion: 0.40
Nodes (4): fs, html, indexPath, path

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
Cohesion: 0.24
Nodes (9): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetTitle, sheetVariants (+1 more)

### Community 30 - "AddCreditSaleDialog.tsx"
Cohesion: 0.08
Nodes (33): AddCreditSaleDialog(), AddCreditSaleDialogProps, NewCreditSale, CustomerAddDialogProps, ExcelImportDialogProps, ParsedProduct, SelectedItem, FlavourSelectionDialogProps (+25 more)

### Community 31 - "electron"
Cohesion: 0.50
Nodes (3): { contextBridge, ipcRenderer }, electron@^45.0.0, electron

### Community 32 - "generate-pwa-icons.mjs"
Cohesion: 0.28
Nodes (4): crc32(), createPNG(), makeChunk(), publicDir

### Community 33 - "ShopHelperMascot.tsx"
Cohesion: 0.50
Nodes (3): ShopHelperMascotProps, TIPS_GUEST, TIPS_LOGGED_IN

### Community 34 - "telegram-webhook.ts"
Cohesion: 0.43
Nodes (7): forwardSlipToGroup(), getTelegramFileUrl(), getTelegramGroupConfig(), handler(), saveTelegramGroupConfig(), sendTelegramMessage(), supabase

### Community 35 - "DailySales.tsx"
Cohesion: 0.10
Nodes (55): date-fns, jspdf, jspdf-autotable, react-day-picker, xlsx, InvoiceViewDialog(), InvoiceViewDialogProps, SaleEditDialogProps (+47 more)

### Community 37 - "navigation-menu.tsx"
Cohesion: 0.32
Nodes (7): NavigationMenu, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle, NavigationMenuViewport

### Community 38 - "telegramService.ts"
Cohesion: 0.16
Nodes (30): answerCallbackQuery(), calculateExecutiveBriefingData(), checkAndLinkCustomerLive(), deleteTelegramWebhook(), ExecutiveBriefingData, formatAutoTransferToCreditMessage(), formatExecutiveBriefingMessage(), formatNearExpiryClearanceBroadcastMessage() (+22 more)

### Community 39 - "hooks/use-toast.ts"
Cohesion: 0.13
Nodes (25): Toast, ToastAction, ToastActionElement, ToastClose, ToastDescription, ToastProps, ToastTitle, toastVariants (+17 more)

### Community 40 - "class-variance-authority"
Cohesion: 0.20
Nodes (11): class-variance-authority@^0.7.1, class-variance-authority, Alert, AlertDescription, AlertTitle, alertVariants, ToggleGroup, ToggleGroupContext (+3 more)

### Community 41 - "restore-to-new-supabase.mjs"
Cohesion: 0.28
Nodes (8): @supabase/supabase-js@^2.93.2, @supabase/supabase-js, backupDir, main(), [rawUrl, rawKey], restoreImages(), restoreTable(), supabase

### Community 43 - "llamaService.ts"
Cohesion: 0.33
Nodes (3): LlamaConfig, LlamaResponse, LlamaService

### Community 44 - "vercel.json"
Cohesion: 0.33
Nodes (5): buildCommand, framework, headers, outputDirectory, rewrites

### Community 45 - "refactor.cjs"
Cohesion: 0.33
Nodes (5): adminPath, content, fs, path, sections

### Community 48 - "Button"
Cohesion: 0.13
Nodes (78): lucide-react, react-i18next, AppCloseConfirmDialog(), BankNotificationsDialog(), CustomerAddDialog(), CustomerDisplayOfferDialog(), Props, State (+70 more)

### Community 50 - "main.cjs"
Cohesion: 0.29
Nodes (4): { app, BrowserWindow, ipcMain, globalShortcut, Menu }, gotTheLock, path, url

### Community 52 - "slider.tsx"
Cohesion: 0.50
Nodes (3): @radix-ui/react-slider@^1.2.0, @radix-ui/react-slider, Slider

### Community 53 - "main.tsx"
Cohesion: 0.11
Nodes (16): PriceFixDialogProps, initialState, Theme, ThemeProvider(), ThemeProviderContext, ThemeProviderProps, ThemeProviderState, useTheme() (+8 more)

### Community 57 - "supabase.ts"
Cohesion: 0.29
Nodes (5): Database, DEFAULT_SETTINGS_USER_ID, supabase, supabaseAnonKey, SalesSummaryMetrics

### Community 59 - "x64"
Cohesion: 0.50
Nodes (3): x64, firstOrDefaultFilePatterns, nodeModuleFilePatterns

## Knowledge Gaps
- **32 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `cn` to `react`, `POS.tsx`, `Shop.tsx`, `utils.ts`, `sidebar.tsx`, `Admin.tsx`, `pagination.tsx`, `drawer.tsx`, `carousel.tsx`, `form.tsx`, `chart.tsx`, `sheet.tsx`, `AddCreditSaleDialog.tsx`, `ShopHelperMascot.tsx`, `DailySales.tsx`, `navigation-menu.tsx`, `hooks/use-toast.ts`, `class-variance-authority`, `Button`, `slider.tsx`?**
  _High betweenness centrality (0.222) - this node is a cross-community bridge._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.10189452124935997 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `POS.tsx`, `AppContext.tsx`, `cn`, `dependencies`, `Shop.tsx`, `utils.ts`, `sidebar.tsx`, `package.json`, `Admin.tsx`, `pagination.tsx`, `drawer.tsx`, `carousel.tsx`, `form.tsx`, `chart.tsx`, `sheet.tsx`, `AddCreditSaleDialog.tsx`, `ShopHelperMascot.tsx`, `DailySales.tsx`, `navigation-menu.tsx`, `hooks/use-toast.ts`, `class-variance-authority`, `Button`, `slider.tsx`, `main.tsx`?**
  _High betweenness centrality (0.125) - this node is a cross-community bridge._
- **Should `POS.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07323943661971831 - nodes in this community are weakly interconnected._
- **Why does `@supabase/supabase-js` connect `restore-to-new-supabase.mjs` to `react`, `package.json`, `telegram-webhook.ts`, `supabase.ts`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Should `AppContext.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07539118065433854 - nodes in this community are weakly interconnected._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.06298701298701298 - nodes in this community are weakly interconnected._