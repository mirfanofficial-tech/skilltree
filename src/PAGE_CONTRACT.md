# Page implementation contract (internal)

All page files are default-exported React components and live under `src/pages/`.
Use the `@/` alias for imports. Read the existing foundation files before coding:
`src/types/index.ts`, `src/services/*.ts`, `src/components/ui/*`, `src/components/layout/*`,
`src/hooks/*`, `src/utils/*`, `src/data/seed.ts`, `src/services/mockRequest.ts`.

## Rules

1. Never hardcode packages, prices or commission percentages. Load them with TanStack Query from the service layer.
2. Every data view must render loading (skeleton), empty and error states. `DataTable` already handles loading/empty; wrap it in `ErrorState` when `isError`.
3. Forms use React Hook Form + Zod (`@hookform/resolvers/zod`) and show validation errors with `FormField`/`Input`/`Select`/`Textarea`. Use `notify.success/error` for mutation feedback and invalidate relevant queries.
4. Use `PageHeader`, `Card`, `Badge`/`StatusBadge`, `Tabs`, `Pagination`, `SearchInput`, `StatCard`, `ProgressBar`, `Modal`, `ConfirmDialog`, `CopyButton`, `InfoNote`, `CourseThumb` where appropriate.
5. Keep everything responsive (mobile-first) and dark-mode compatible using Tailwind utility classes. Add accessible labels/roles.
6. Do not edit shared/foundation files or `src/routes/*`; only create the files you were assigned. If you need a new shared primitive, inline it in your own page file.
7. Clean, commented code. Avoid `any` unless unavoidable. Match existing style.

## Service signatures

```ts
catalogService.packages(params?)            // Paginated<Package>  params: page,pageSize,search,activeOnly,featured
catalogService.packageBySlug(slug)          // Package
catalogService.courses(params?)             // Course[]             params: publishedOnly,packageId,search
catalogService.courseBySlug(slug)           // Course
catalogService.publicSettings()             // PublicSettings
catalogService.contact({name,email,subject?,message})

authService.login({email,password}) via useAuth().login(email,password)
useAuth().register({name,email,password})
authService.forgotPassword(email)
authService.resetPassword({email,token?,password})
authService.verifyEmail(token?)

orderService.create({packageId,paymentMethod,proofUrl?,paymentReference?,notes?,affiliateCode?})
orderService.list(params?)                  // Paginated<Order> for current user
orderService.detail(id)                     // Order
orderService.invoice(id)                    // Invoice

userService.me/updateProfile/changePassword/becomeAffiliate
userService.enrollments()                   // Enrollment[]
userService.enrollmentForCourse(courseId)   // Enrollment | null
userService.completeLesson({courseId,lessonId})

affiliateService.me()                       // AffiliateProfile | null
affiliateService.dashboard()                // AffiliateDashboard
affiliateService.referrals(params?)         // Paginated<Referral>
affiliateService.payouts(params?)           // Paginated<Payout>
affiliateService.requestPayout({amount,method,accountDetails})

adminService.dashboard()                    // AdminDashboard
adminService.packages/createPackage/updatePackage/setPackageStatus/reorderPackages
adminService.courses/createCourse/updateCourse/setCourseStatus/reorderLessons
adminService.users/user/setUserStatus
adminService.orders/order/orderAction
adminService.affiliates/setAffiliateStatus/affiliateReferrals
adminService.payouts/updatePayout
adminService.settings/updateSettings/auditLogs/resetDemo
```

All admin list params accept `page`, `pageSize`, `search`, `status`, and `role` for users.

## Routes to support (wired separately in `App.tsx`)

Public: `/`, `/packages`, `/packages/:slug`, `/courses/:slug`, `/about`, `/contact`,
`/terms`, `/privacy`, `/refund-policy`, `/login`, `/register`, `/forgot-password`,
`/reset-password`, `/verify-email`, `/forbidden`, `*`.

Checkout: `/checkout/:slug`, `/checkout/success/:orderId`, `/orders/:id/status`, `/orders/:id/invoice`.
Student (inside `/dashboard` layout): `/dashboard`, `/dashboard/courses`,
`/dashboard/courses/:courseId`, `/dashboard/orders`, `/dashboard/profile`.
Affiliate: `/affiliate`, `/affiliate/referrals`, `/affiliate/payouts`.
Admin: `/admin`, `/admin/packages`, `/admin/packages/new`, `/admin/packages/:id/edit`,
`/admin/courses`, `/admin/courses/new`, `/admin/courses/:id/edit`, `/admin/users`,
`/admin/orders`, `/admin/affiliates`, `/admin/payouts`, `/admin/settings`, `/admin/audit-log`.

## Useful details

- `useAuth()` exposes `user`, `login`, `register`, `logout`, `refreshUser`, `setUser`.
- The 30-day referral cookie is in `utils/referral.ts`: `getRefCookie()`. Checkout must send it as `affiliateCode` when creating an order.
- Affiliate share link uses `window.location.origin + '/?ref=' + profile.code`.
- Course player: `getEmbedUrl()`/`isPlayableVideo()` in `utils/video.ts`; free preview lessons (`lesson.isFree`) are viewable without enrollment on course detail pages. Player itself requires enrollment.
- `formatCurrency`, `formatDate`, `formatDuration`, `titleCase`, `gradientFor`, `percent`, `slugify` are in `utils/format.ts`.
- `USE_MOCKS` is exported from `services/apiClient.ts` if a page wants to show a demo hint.
