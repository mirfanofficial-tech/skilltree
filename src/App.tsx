import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { RouteSeo } from '@/components/Seo';
import { SiteLayout } from '@/components/layout/SiteLayout';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { GuestRoute, PackageOnly, ProtectedRoute } from '@/routes/ProtectedRoute';
import { AdminGate } from '@/routes/AdminGate';
import { PageLoading } from '@/components/ui/States';
import { scrollToHash, scrollToTop } from '@/components/animation/SmoothScroll';
import { captureRefFromUrl } from '@/utils/referral';

/**
 * Pages are lazy-loaded so the public site stays fast. The route groups below
 * map one-to-one to the public, student, affiliate and admin areas.
 */
const HomePage = lazy(() => import('@/pages/public/HomePage'));
const PackagesPage = lazy(() => import('@/pages/public/PackagesPage'));
const PackageDetailPage = lazy(() => import('@/pages/public/PackageDetailPage'));
const CourseDetailPage = lazy(() => import('@/pages/public/CourseDetailPage'));
const AboutPage = lazy(() => import('@/pages/public/AboutPage'));
const CoursesPage = lazy(() => import('@/pages/public/CoursesPage'));
const ReviewsPage = lazy(() => import('@/pages/public/ReviewsPage'));
const ShopPage = lazy(() => import('@/pages/public/ShopPage'));
const ProductPage = lazy(() => import('@/pages/public/ProductPage'));
const OrderProductPage = lazy(() => import('@/pages/public/OrderProductPage'));
const CartPage = lazy(() => import('@/pages/public/CartPage'));
const PaymentReturnPage = lazy(() => import('@/pages/public/PaymentReturnPage'));
const BuyNowPage = lazy(() => import('@/pages/public/BuyNowPage'));
const TrackOrderPage = lazy(() => import('@/pages/public/TrackOrderPage'));
const BlogsPage = lazy(() => import('@/pages/public/BlogsPage'));
const ContactPage = lazy(() => import('@/pages/public/ContactPage'));
const TermsPage = lazy(() => import('@/pages/public/TermsPage'));
const PrivacyPage = lazy(() => import('@/pages/public/PrivacyPage'));
const RefundPolicyPage = lazy(() => import('@/pages/public/RefundPolicyPage'));
const ShopReturnPolicyPage = lazy(() => import('@/pages/public/ShopReturnPolicyPage'));
const AdminReturnPolicyPage = lazy(() => import('@/pages/admin/AdminReturnPolicyPage'));
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('@/pages/auth/VerifyEmailPage'));
const NotFoundPage = lazy(() => import('@/pages/auth/NotFoundPage'));
const ForbiddenPage = lazy(() => import('@/pages/auth/ForbiddenPage'));

const CheckoutPage = lazy(() => import('@/pages/checkout/CheckoutPage'));
const OrderConfirmationPage = lazy(() => import('@/pages/checkout/OrderConfirmationPage'));
const OrderStatusPage = lazy(() => import('@/pages/checkout/OrderStatusPage'));
const InvoicePage = lazy(() => import('@/pages/checkout/InvoicePage'));

const DashboardHomePage = lazy(() => import('@/pages/dashboard/DashboardHomePage'));
const MyCoursesPage = lazy(() => import('@/pages/dashboard/MyCoursesPage'));
const CoursePlayerPage = lazy(() => import('@/pages/dashboard/CoursePlayerPage'));
const OrdersPage = lazy(() => import('@/pages/dashboard/OrdersPage'));
const ProfilePage = lazy(() => import('@/pages/dashboard/ProfilePage'));

const CertificatesPage = lazy(() => import('@/pages/dashboard/CertificatesPage'));
const CertificatePage = lazy(() => import('@/pages/dashboard/CertificatePage'));
const CommunityPage = lazy(() => import('@/pages/CommunityPage'));
const ComingSoonPage = lazy(() => import('@/pages/ComingSoonPage'));
const AffiliateProductsPage = lazy(() => import('@/pages/affiliate/ProductsPage'));
const LinkGeneratorPage = lazy(() => import('@/pages/affiliate/LinkGeneratorPage'));
const LeaderboardPage = lazy(() => import('@/pages/affiliate/LeaderboardPage'));
const SalesCommissionPage = lazy(() => import('@/pages/affiliate/SalesCommissionPage'));
const CommissionPage = lazy(() => import('@/pages/affiliate/CommissionPage'));
const UpgradePlanPage = lazy(() => import('@/pages/affiliate/UpgradePlanPage'));

const AffiliateDashboardPage = lazy(() => import('@/pages/affiliate/AffiliateDashboardPage'));
const ReferralsPage = lazy(() => import('@/pages/affiliate/ReferralsPage'));
const PayoutsPage = lazy(() => import('@/pages/affiliate/PayoutsPage'));

const AdminKycPage = lazy(() => import('@/pages/admin/AdminKycPage'));
const AdminProductsPage = lazy(() => import('@/pages/admin/AdminProductsPage'));
const AdminProductReviewsPage = lazy(() => import('@/pages/admin/AdminProductReviewsPage'));
const AdminLeadsPage = lazy(() => import('@/pages/admin/AdminLeadsPage'));
const AdminProductOrdersPage = lazy(() => import('@/pages/admin/AdminProductOrdersPage'));
const AdminShopReportsPage = lazy(() => import('@/pages/admin/AdminShopReportsPage'));
const ProductOrderPrintPage = lazy(() => import('@/pages/admin/ProductOrderPrintPage'));
const AdminBackupsPage = lazy(() => import('@/pages/admin/AdminBackupsPage'));
const AdminRolesPage = lazy(() => import('@/pages/admin/AdminRolesPage'));
const AdminDashboardPage = lazy(() => import('@/pages/admin/AdminDashboardPage'));
const AdminPackagesPage = lazy(() => import('@/pages/admin/AdminPackagesPage'));
const PackageFormPage = lazy(() => import('@/pages/admin/PackageFormPage'));
const AdminCoursesPage = lazy(() => import('@/pages/admin/AdminCoursesPage'));
const CourseFormPage = lazy(() => import('@/pages/admin/CourseFormPage'));
const AdminUsersPage = lazy(() => import('@/pages/admin/AdminUsersPage'));
const AdminOrdersPage = lazy(() => import('@/pages/admin/AdminOrdersPage'));
const AdminAffiliatesPage = lazy(() => import('@/pages/admin/AdminAffiliatesPage'));
const AdminRanksPage = lazy(() => import('@/pages/admin/AdminRanksPage'));
const AdminDiscountsPage = lazy(() => import('@/pages/admin/AdminDiscountsPage'));
const AdminContentPage = lazy(() => import('@/pages/admin/AdminContentPage'));
const AdminPayoutsPage = lazy(() => import('@/pages/admin/AdminPayoutsPage'));
const AdminSettingsPage = lazy(() => import('@/pages/admin/AdminSettingsPage'));
const AdminAuditLogPage = lazy(() => import('@/pages/admin/AdminAuditLogPage'));

/** Affiliate menu entries that have no feature behind them yet. */
const AFFILIATE_UPCOMING = [
  ['discount-code', 'My Discount Code', 'Your personal discount code for the people you refer.'],
  ['marketing', 'Marketing Tools', 'Material to help you promote packages.'],
  ['trainings', 'Trainings', 'Guidance on promoting packages responsibly.'],
  ['discounts', 'Discounts', 'Current offers on packages.'],
  ['rewards', 'Rewards', 'Rewards for your sales achievements.'],
] as const;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteScroll() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (hash) scrollToHash(hash);
      else scrollToTop();
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash]);

  return null;
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoading />}>
      <RouteSeo />
      <Routes>
        {/* Public site */}
        <Route
          element={
            <SiteLayout>
              <Outlet />
            </SiteLayout>
          }
        >
          <Route index element={<HomePage />} />
          <Route path="packages" element={<PackagesPage />} />
          <Route path="packages/:slug" element={<PackageDetailPage />} />
          <Route path="courses/:slug" element={<CourseDetailPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="blogs" element={<BlogsPage />} />
          <Route path="reviews" element={<ReviewsPage />} />
          <Route path="shop" element={<ShopPage />} />
          <Route path="shop/:slug" element={<ProductPage />} />
          <Route path="shop/:slug/order" element={<BuyNowPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="payment/return/:kind/:ref" element={<PaymentReturnPage />} />
          <Route path="cart/checkout" element={<OrderProductPage />} />
          <Route path="track-order" element={<TrackOrderPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="refund-policy" element={<RefundPolicyPage />} />
          <Route path="return-policy" element={<ShopReturnPolicyPage />} />
          <Route path="forbidden" element={<ForbiddenPage />} />

          <Route
            path="login"
            element={
              <GuestRoute>
                <LoginPage />
              </GuestRoute>
            }
          />
          <Route
            path="register"
            element={
              <GuestRoute>
                <RegisterPage />
              </GuestRoute>
            }
          />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="verify-email" element={<VerifyEmailPage />} />

          {/* Checkout requires a signed-in buyer */}
          <Route
            path="checkout/:slug"
            element={
              <ProtectedRoute>
                <CheckoutPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="checkout/success/:orderId"
            element={
              <ProtectedRoute>
                <OrderConfirmationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="orders/:id/status"
            element={
              <ProtectedRoute>
                <OrderStatusPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="orders/:id/invoice"
            element={
              <ProtectedRoute>
                <InvoicePage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Printing has no menus around it; the API checks the admin's permission. */}
        <Route
          path="/print/product-orders/:id"
          element={
            <ProtectedRoute roles={['admin']}>
              <ProductOrderPrintPage />
            </ProtectedRoute>
          }
        />

        {/* Student area */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardLayout>
                <Outlet />
              </DashboardLayout>
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardHomePage />} />
          <Route path="courses" element={<MyCoursesPage />} />
          <Route path="courses/:courseId" element={<CoursePlayerPage />} />
          <Route path="certificates" element={<CertificatesPage />} />
          <Route path="certificates/:courseId" element={<CertificatePage />} />
          <Route path="community" element={<CommunityPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Affiliate area — single-level commissions only */}
        <Route
          path="/affiliate"
          element={
            <ProtectedRoute roles={['affiliate']}>
              <DashboardLayout>
                <Outlet />
              </DashboardLayout>
            </ProtectedRoute>
          }
        >
          <Route index element={<AffiliateDashboardPage />} />
          <Route path="products" element={<AffiliateProductsPage />} />
          <Route path="sales-commission" element={<SalesCommissionPage />} />
          <Route path="referrals" element={<PackageOnly><ReferralsPage /></PackageOnly>} />
          <Route path="payouts" element={<PayoutsPage />} />
          <Route path="links" element={<PackageOnly><LinkGeneratorPage /></PackageOnly>} />
          <Route path="leaderboard" element={<PackageOnly><LeaderboardPage /></PackageOnly>} />
          <Route path="commission" element={<PackageOnly><CommissionPage /></PackageOnly>} />
          <Route path="upgrade" element={<UpgradePlanPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="community" element={<PackageOnly><CommunityPage /></PackageOnly>} />
          {AFFILIATE_UPCOMING.map(([path, title, description]) => (
            <Route key={path} path={path} element={<PackageOnly><ComingSoonPage title={title} description={description} /></PackageOnly>} />
          ))}
        </Route>

        {/* Admin panel */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['admin']}>
              <DashboardLayout>
                <AdminGate>
                  <Outlet />
                </AdminGate>
              </DashboardLayout>
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="packages" element={<AdminPackagesPage />} />
          <Route path="packages/new" element={<PackageFormPage />} />
          <Route path="packages/:id/edit" element={<PackageFormPage />} />
          <Route path="courses" element={<AdminCoursesPage />} />
          <Route path="courses/new" element={<CourseFormPage />} />
          <Route path="courses/:id/edit" element={<CourseFormPage />} />
          <Route path="products" element={<AdminProductsPage />} />
          <Route path="product-orders" element={<AdminProductOrdersPage />} />
          <Route path="product-reviews" element={<AdminProductReviewsPage />} />
          <Route path="return-policy" element={<AdminReturnPolicyPage />} />
          <Route path="leads" element={<AdminLeadsPage />} />
          <Route path="shop-reports" element={<AdminShopReportsPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="affiliates" element={<AdminAffiliatesPage />} />
          <Route path="ranks" element={<AdminRanksPage />} />
          <Route path="discounts" element={<AdminDiscountsPage />} />
          <Route path="payouts" element={<AdminPayoutsPage />} />
          <Route path="kyc" element={<AdminKycPage />} />
          <Route path="reviews" element={<AdminContentPage key="reviews" kind="reviews" />} />
          <Route path="team" element={<AdminContentPage key="team" kind="team" />} />
          <Route path="faqs" element={<AdminContentPage key="faqs" kind="faqs" />} />
          <Route path="community" element={<AdminContentPage key="community" kind="community" />} />
          <Route path="roles" element={<AdminRolesPage />} />
          <Route path="backups" element={<AdminBackupsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="audit-log" element={<AdminAuditLogPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export function App() {
  useEffect(() => {
    captureRefFromUrl();
  }, []);

  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <AuthProvider>
              <CartProvider>
                <RouteScroll />
                <AppRoutes />
              </CartProvider>
            </AuthProvider>
          </BrowserRouter>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3500,
              style: {
                background: '#08120e',
                color: '#f5f7f6',
                borderRadius: '14px',
                fontSize: '13px',
                border: '1px solid rgba(212, 255, 79, 0.18)',
              },
              success: { iconTheme: { primary: '#d4ff4f', secondary: '#08120e' } },
              error: { iconTheme: { primary: '#fb7185', secondary: '#08120e' } },
            }}
          />
        </QueryClientProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
