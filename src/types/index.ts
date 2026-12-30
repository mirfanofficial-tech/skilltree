/**
 * Shared domain types. These mirror the shapes returned by the FastAPI backend.
 * Keeping them in one place makes the mock layer and the real API layer interchangeable.
 */

export type Role = 'student' | 'affiliate' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'pending';
export type PackageStatus = 'active' | 'inactive';
export type CourseStatus = 'draft' | 'published';
export type OrderStatus = 'pending' | 'approved' | 'paid' | 'rejected' | 'refunded';
export type PaymentMethodType = 'gateway' | 'jazzcash' | 'easypaisa' | 'bank_transfer';
export type AffiliateStatus = 'pending' | 'approved' | 'suspended';
export type PayoutStatus = 'pending' | 'approved' | 'rejected' | 'paid';
export type ReferralStatus = 'pending' | 'approved' | 'paid' | 'refunded';

export interface User {
  id: string;
  name: string;
  email: string;
  roles: Role[];
  status: UserStatus;
  emailVerified: boolean;
  avatarUrl?: string;
  createdAt: string;
  affiliateCode?: string;
  /** Whether this person has bought a package. Without one, an affiliate sells products only. */
  hasPackage?: boolean;
  /** The package they bought, shown on their profile. */
  packageName?: string | null;
  /** Set for administrators. */
  isSuperAdmin?: boolean;
  permissions?: string[];
}

export interface AdminRoleInput {
  name: string;
  description: string;
  permissions: string[];
}

export interface AdminRole extends AdminRoleInput {
  id: string;
  members: number;
}

export interface StaffAccess {
  roleId: string | null;
  isSuperAdmin: boolean;
}

export interface StaffInput extends StaffAccess {
  email: string;
  name: string;
  password: string;
}

export interface StaffMember extends StaffAccess {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  roleName: string | null;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  tokenType?: string;
}

export interface AuthResponse {
  user: User;
  tokens: Tokens;
}

export interface Lesson {
  id: string;
  courseId: string;
  title: string;
  description: string;
  videoUrl: string;
  durationSeconds: number;
  isFree: boolean;
  sortOrder: number;
}

export interface Course {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  instructor: string;
  /** Address of the cover image; empty when the course has none. */
  thumbnail?: string;
  /** The stored value to send back when saving: a link or an uploaded file name. */
  thumbnailKey?: string;
  status: CourseStatus;
  sortOrder: number;
  lessons: Lesson[];
  createdAt: string;
  updatedAt: string;
}

export interface Package {
  id: string;
  slug: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  /** Commission is 0-100 and is set per package by an admin. */
  commissionPercent: number;
  /** Whether the package is part of the network-marketing programme. */
  networkMarketing: boolean;
  /** Team commission is 0-100 and is paid to the upline team. */
  teamCommissionPercent: number;
  /** Cover picture address, and what is stored for it (a link or an uploaded file name). */
  thumbnail?: string;
  thumbnailKey?: string;
  courseIds: string[];
  courses: Course[];
  status: PackageStatus;
  featured: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  number: string;
  userId: string;
  packageId: string;
  packageName: string;
  /** What the student pays, after any discount. */
  amount: number;
  discountCode?: string | null;
  discountAmount?: number;
  currency: string;
  commissionAmount: number;
  affiliateId?: string;
  affiliateCode?: string;
  status: OrderStatus;
  paymentMethod: PaymentMethodType;
  paymentReference?: string;
  proofUrl?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Referral {
  id: string;
  affiliateId: string;
  orderId: string;
  code: string;
  /** The member who made the purchase. */
  buyerName?: string;
  buyerEmail?: string;
  buyerJoinedAt?: string;
  buyerVerified?: boolean;
  date: string;
  packageName: string;
  orderAmount: number;
  commission: number;
  status: ReferralStatus;
  currency: string;
}

export interface RankTier {
  id: string;
  name: string;
  slug: string;
  minSales: number;
  sortOrder: number;
  isActive: boolean;
}

export interface RankInput {
  name: string;
  slug: string;
  minSales: number;
  sortOrder: number;
  isActive: boolean;
}

export interface AffiliateProfile {
  id: string;
  userId: string;
  code: string;
  status: AffiliateStatus;
  clicks: number;
  joinedAt: string;
  user: Pick<User, 'id' | 'name' | 'email' | 'status'>;
  earnings: {
    pending: number;
    approved: number;
    paid: number;
    total: number;
  };
  referralsCount: number;
  totalSales: number;
  rank: RankTier | null;
  nextRank: RankTier | null;
  rankProgress: number;
  amountToNextRank: number;
}

export interface AffiliateDashboard {
  profile: AffiliateProfile;
  hasPackage: boolean;
  /** The most valuable package they bought, if any. */
  packageName?: string | null;
  /** Commission earned in each window, by the visitor's own clock. */
  periods: { today: number; last7Days: number; last30Days: number; total: number };
  /** Total already paid out to the affiliate. */
  withdrawn: number;
  stats: {
    clicks: number;
    purchases: number;
    conversionRate: number;
    pending: number;
    approved: number;
    paid: number;
    total: number;
  };
  monthly: Array<{ month: string; earnings: number; purchases: number }>;
  recentReferrals: Referral[];
}

export interface LeaderboardEntry {
  position: number;
  name: string;
  avatarUrl: string | null;
  rankName: string | null;
  totalSales: number;
  isYou: boolean;
}

export interface Leaderboard {
  last7Days: LeaderboardEntry[];
  last30Days: LeaderboardEntry[];
  allTime: LeaderboardEntry[];
}

export type KycStatus = 'not_submitted' | 'pending' | 'approved' | 'rejected';

export interface KycStatusInfo {
  status: KycStatus;
  note: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface KycForm {
  fullName: string;
  idNumber: string;
  dateOfBirth: string;
  phone: string;
  address: string;
  city: string;
  /** Images as data URLs. */
  idFront: string;
  idBack: string;
  selfie: string;
}

export interface KycSummary extends KycStatusInfo {
  id: string;
  name: string;
  email: string;
}

export type KycDetail = KycSummary & KycForm;

export interface Payout {
  id: string;
  affiliateId: string;
  affiliateName: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  method: string;
  accountDetails: string;
  notes?: string;
  requestedAt: string;
  processedAt?: string;
}

export interface Enrollment {
  id: string;
  userId: string;
  courseId: string;
  courseTitle: string;
  progressPercent: number;
  completedLessons: string[];
  lastLessonId?: string;
  enrolledAt: string;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: PaymentMethodType;
  enabled: boolean;
  description?: string;
  /** Receiving account details for manual methods; omitted when not configured. */
  accountName?: string;
  accountNumber?: string;
  bankName?: string;
}

export interface Settings {
  defaultCommissionPercent: number;
  refundWindowDays: number;
  minimumPayout: number;
  /** One delivery charge for each shop order. */
  deliveryFee: number;
  currency: string;
  paymentMethods: PaymentMethod[];
  supportEmail: string;
}

export interface PublicSettings {
  minimumPayout: number;
  deliveryFee: number;
  currency: string;
  paymentMethods: PaymentMethod[];
  refundWindowDays: number;
  /** Set when sign-in and sign-up ask for a captcha. */
  captchaSiteKey?: string | null;
}

export interface CaptchaConfig {
  enabled: boolean;
  siteKey: string;
  hasSecret: boolean;
  disabledByServer?: boolean;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: string;
  timestamp: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminDashboard {
  revenue: number;
  productSales: number;
  pendingProductOrders: number;
  orders: number;
  newUsers: number;
  activeAffiliates: number;
  revenueSeries: Array<{ month: string; revenue: number; orders: number }>;
  topPackages: Array<{ id: string; name: string; orders: number; revenue: number }>;
  topAffiliates: Array<{ id: string; name: string; purchases: number; earnings: number }>;
  recentOrders: Order[];
  ordersByStatus: Array<{ status: OrderStatus; count: number }>;
}

export interface Invoice {
  order: Order;
  buyer: Pick<User, 'id' | 'name' | 'email'>;
  issuedAt: string;
  business: {
    name: string;
    email: string;
    address: string;
  };
}

export interface DiscountCode {
  id: string;
  code: string;
  kind: 'percent' | 'fixed';
  value: number;
  isActive: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  packageId: string | null;
  packageName: string | null;
  createdAt: string;
}

export interface DiscountInput {
  code: string;
  kind: 'percent' | 'fixed';
  value: number;
  isActive: boolean;
  expiresAt: string | null;
  maxUses: number | null;
  packageId: string | null;
}

export interface DiscountCheck {
  valid: boolean;
  code?: string;
  discount?: number;
  total?: number;
  message: string;
}

export interface PackageInput {
  name: string;
  slug: string;
  description: string;
  price: number;
  commissionPercent: number;
  networkMarketing: boolean;
  teamCommissionPercent: number;
  thumbnail?: string;
  courseIds: string[];
  status: PackageStatus;
  featured: boolean;
  sortOrder: number;
}

export interface CourseInput {
  title: string;
  slug: string;
  description: string;
  category: string;
  level: Course['level'];
  instructor: string;
  thumbnail?: string;
  status: CourseStatus;
  sortOrder: number;
  lessons: LessonDraft[];
}

/** A lesson as edited; the id keeps students' progress attached to it. */
export type LessonDraft = Omit<Lesson, 'id' | 'courseId'> & { id?: string };

/** Marketing content managed from the admin panel. */
interface ContentItem {
  id: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Review extends ContentItem {
  name: string;
  detail: string;
  quote: string;
  rating: number;
  /** Set for video reviews. */
  videoUrl?: string;
}

export interface TeamMember extends ContentItem {
  name: string;
  role: string;
  bio: string;
  tags: string[];
  /** What is stored for the picture: an https link or an uploaded file name. */
  photoKey?: string;
  /** The picture's full address; empty when there is none. */
  photo?: string;
}

export interface Faq extends ContentItem {
  question: string;
  answer: string;
}

export type CommunityPlatform = 'whatsapp' | 'youtube' | 'tiktok' | 'instagram' | 'facebook';

export interface CommunityLink extends ContentItem {
  platform: CommunityPlatform;
  label: string;
  /** Blank until the channel exists. */
  url: string;
}

export interface ContentMap {
  community: CommunityLink;
  reviews: Review;
  team: TeamMember;
  faqs: Faq;
}

export type ContentKind = keyof ContentMap;

export interface ProductImage {
  key: string;
  url: string;
}

/** A product as any visitor sees it; commission is only sent to administrators. */
export interface Product {
  id: string;
  name: string;
  slug: string;
  category: string;
  categoryId: string | null;
  categoryOrder: number;
  description: string;
  returnPolicy: string;
  price: number;
  stock: number;
  images: ProductImage[];
  videos: ProductImage[];
  /** Units sold in confirmed orders. */
  sold: number;
  /** Average stars from 1 to 5, or 0 when nobody has rated it. */
  rating: number;
  reviewCount: number;
  createdAt: string;
}

export interface ProductReview {
  id: string;
  reviewer: string;
  rating: number;
  comment: string;
  /** True when it comes from a delivered order; false when the shop wrote it. */
  verified: boolean;
  createdAt: string;
}

/** The shop-wide return policy page; empty until the admin writes it. */
export interface ShopReturnPolicy {
  html: string;
  updatedAt: string | null;
}

export interface AdminProductReview extends ProductReview {
  isHidden: boolean;
  productId: string;
  productName: string;
  /** Empty when the admin wrote the review by hand. */
  orderNumber: string;
}

export interface AdminReviewInput {
  productId: string;
  reviewer: string;
  rating: number;
  comment: string;
  isHidden: boolean;
  /** ISO date; leave out to use now. */
  createdAt?: string;
}

export interface AdminProductReviewPage {
  items: AdminProductReview[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ReviewInput {
  orderNumber: string;
  phone: string;
  productId: string;
  rating: number;
  comment: string;
}

/** One product in an order. */
export interface OrderLine {
  /** Null when the product has since been deleted. */
  productId: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
  /** The buyer has already rated it from this order. */
  reviewed: boolean;
}

export interface AdminProduct extends Product {
  commissionType: 'percent' | 'fixed';
  commissionValue: number;
  isActive: boolean;
}

export type ShopOrderStatus =
  | 'unpaid'
  | 'pending'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'rejected'
  | 'cancelled'
  | 'returned';

/** What the customer sees when tracking. */
export interface TrackedOrder {
  number: string;
  status: ShopOrderStatus;
  statusNote: string;
  productName: string;
  quantity: number;
  items: OrderLine[];
  goodsTotal: number;
  deliveryFee: number;
  total: number;
  currency: string;
  city: string;
  courier: string;
  trackingNumber: string;
  createdAt: string;
  confirmedAt?: string;
  shippedAt?: string;
  deliveredAt?: string;
  closedAt?: string;
  /** Set when the order is paid online: where to send the buyer to pay. */
  checkoutUrl?: string;
}

export interface ShopOrder extends TrackedOrder {
  id: string;
  customerName: string;
  phone: string;
  email: string;
  address: string;
  note: string;
  paymentMethod: string;
  paymentReference: string;
  affiliate: { name: string; code: string } | null;
  commissionAmount: number;
  /** Things to check before accepting the money. */
  warnings: string[];
}

export interface ShopReportGroup {
  id: string;
  name: string;
  orders: number;
  units: number;
  sales: number;
  commission: number;
  shipped: number;
  returned: number;
  returnRate: number;
}

export interface ShopReport {
  currency: string;
  summary: Omit<ShopReportGroup, 'id' | 'name'> & {
    delivery: number;
    statuses: Partial<Record<ShopOrderStatus, number>>;
  };
  products: ShopReportGroup[];
  affiliates: Array<ShopReportGroup & { code: string }>;
  owed: Array<{ id: string; name: string; code: string; pending: number; approved: number }>;
}

export interface ShopOrderPage {
  items: ShopOrder[];
  total: number;
  page: number;
  pageSize: number;
  counts: Partial<Record<ShopOrderStatus, number>>;
}

export interface ShopOrderInput {
  items: Array<{ productId: string; quantity: number }>;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  note: string;
  paymentMethod: string;
  /** Not needed when paying online. */
  paymentReference?: string;
  receipt?: string;
  affiliateCode?: string | null;
  captchaToken?: string;
}

export interface ShopOrderAction {
  action: 'confirm' | 'reject' | 'ship' | 'deliver' | 'cancel' | 'return';
  note?: string;
  courier?: string;
  trackingNumber?: string;
  restock?: boolean;
}

export interface AffiliateProduct extends Product {
  commissionPerUnit: number;
  commissionLabel: string;
  clicks: number;
  orders: number;
  units: number;
  earned: number;
}

/** A product order credited to the affiliate; only the customer's name and city are shared. */
export interface AffiliateSale {
  id: string;
  number: string;
  status: ShopOrderStatus;
  reason: string;
  productName: string;
  quantity: number;
  items: Array<{ name: string; quantity: number }>;
  amount: number;
  currency: string;
  customerName: string;
  city: string;
  commission: number;
  commissionStatus: 'waiting' | 'none' | 'pending' | 'approved' | 'paid' | 'reversed';
  approvesAfter?: string | null;
  createdAt: string;
  confirmedAt?: string;
  shippedAt?: string;
  deliveredAt?: string;
  closedAt?: string;
}

export interface AffiliateShop {
  code: string;
  summary: {
    clicks: number;
    orders: number;
    conversionRate: number;
    pending: number;
    approved: number;
    paid: number;
    reversed: number;
  };
  products: AffiliateProduct[];
  sales: AffiliateSale[];
}

export interface ProductCategory {
  id: string;
  name: string;
  sortOrder: number;
  productCount: number;
}

export type ProductInput = Omit<
  AdminProduct,
  'id' | 'slug' | 'createdAt' | 'category' | 'categoryOrder' | 'images' | 'videos' | 'sold' | 'rating' | 'reviewCount'
> & { images: string[]; videos: string[] };

export type LeadStatus = 'new' | 'contacted' | 'interested' | 'enrolled' | 'not_interested';

/** Someone who left their details on the website popup or contact form. */
export interface Lead {
  id: string;
  source: 'popup' | 'contact';
  name: string;
  age: string;
  whatsapp: string;
  email: string;
  profession: string;
  subject: string;
  message: string;
  status: LeadStatus;
  staffNote: string;
  contactedAt: string | null;
  createdAt: string;
}

export interface LeadPage {
  items: Lead[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<LeadStatus, number>;
}

export interface LeadInput {
  name: string;
  age?: string;
  whatsapp?: string;
  email?: string;
  profession?: string;
  message?: string;
}
