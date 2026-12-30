/**
 * In-memory mock backend.
 *
 * It implements the same REST contract as the FastAPI service so page components
 * never need to know whether they are talking to mocks or the real API. Data is
 * persisted in localStorage, which means admin edits survive page reloads.
 */
import { seedDatabase, type MockDatabase } from '@/data/seed';
import type {
  DiscountCode,
  AffiliateDashboard,
  AffiliateProfile,
  AuditLog,
  AuthResponse,
  Course,
  Enrollment,
  Invoice,
  AdminRole,
  AdminRoleInput,
  KycDetail,
  KycForm,
  Order,
  Package,
  Paginated,
  PaymentMethodType,
  PublicSettings,
  Tokens,
  User,
  CommunityLink,
  ContentKind,
  Faq,
  Referral,
  Review,
  TeamMember,
  AdminProduct,
  ProductCategory,
  ShopOrder,
  ShopOrderStatus,
} from '@/types';
import { ApiError } from './errors';
import { tokenStorage } from '@/utils/tokens';

const DB_KEY = 'skilltree_mock_db_v2';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Params = Record<string, string | number | boolean | undefined>;
type Body = Record<string, any> | undefined;

function loadDb(): MockDatabase {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDatabase;
      if (parsed?.users?.length && parsed?.packages?.length) {
        // Databases saved before site content existed get the starting copy.
        const defaults = seedDatabase();
        parsed.reviews ??= defaults.reviews;
        parsed.team ??= defaults.team;
        parsed.faqs ??= defaults.faqs;
        parsed.community ??= defaults.community;
        parsed.products ??= [];
        parsed.shopOrders ??= [];
        parsed.productReviews ??= [];
        parsed.shopReturnPolicy ??= { html: '', updatedAt: null };
        parsed.leads ??= [];
        parsed.kyc ??= defaults.kyc;
        parsed.adminRoles ??= defaults.adminRoles;
        parsed.staffRoles ??= defaults.staffRoles;
        parsed.settings.paymentMethods = parsed.settings.paymentMethods.filter((item) => item.type !== 'gateway');
        return parsed;
      }
    }
  } catch {
    // Fall through to a fresh seed when storage is unavailable or corrupt.
  }
  const fresh = seedDatabase();
  saveDb(fresh);
  return fresh;
}

function saveDb(db: MockDatabase) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Storage may be full or blocked; the in-memory copy still works for this session.
  }
}

export function resetMockDatabase() {
  localStorage.removeItem(DB_KEY);
  loadDb();
}

function delay() {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 180 + Math.random() * 160);
  });
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

const isSuper = (user: User) => user.roles.includes('admin') && user.isSuperAdmin !== false;

function publicUser(user: User): User {
  return { ...user, isSuperAdmin: isSuper(user), permissions: user.permissions ?? [] };
}

/** Copies each administrator's role permissions onto their account. */
function syncStaff(db: MockDatabase) {
  for (const user of db.users) {
    const assigned = db.staffRoles[user.id];
    if (!user.roles.includes('admin') || !assigned) {
      delete user.isSuperAdmin;
      delete user.permissions;
      continue;
    }
    user.isSuperAdmin = assigned === 'super';
    user.permissions = db.adminRoles.find((role) => role.id === assigned)?.permissions ?? [];
  }
}

function currentUser(db: MockDatabase): User {
  const id = tokenStorage.mockUserId();
  const user = db.users.find((item) => item.id === id);
  if (!user) throw new ApiError('Your session has expired. Please sign in again.', 401);
  if (user.status === 'suspended') throw new ApiError('This account has been suspended.', 403);
  return user;
}

function maybeUser(db: MockDatabase): User | null {
  const id = tokenStorage.mockUserId();
  return db.users.find((item) => item.id === id) || null;
}

function tokensFor(user: User): Tokens {
  const stamp = Date.now();
  return {
    accessToken: `mock.${user.id}.${stamp}`,
    refreshToken: `mock-refresh.${user.id}.${stamp}`,
    tokenType: 'Bearer',
  };
}

function authResponse(user: User): AuthResponse {
  return { user: publicUser(user), tokens: tokensFor(user) };
}

function fail(message: string, status = 400): never {
  throw new ApiError(message, status);
}

function paginate<T>(items: T[], params: Params): Paginated<T> {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.max(1, Math.min(100, Number(params.pageSize) || 10));
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize };
}

function matches(value: string | undefined, search: unknown): boolean {
  if (!search) return true;
  return value?.toLowerCase().includes(String(search).toLowerCase()) ?? false;
}

function addLog(
  db: MockDatabase,
  action: string,
  entity: string,
  entityId?: string,
  details?: string,
) {
  const actor = maybeUser(db)?.name || 'System';
  const log: AuditLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    actor,
    action,
    entity,
    entityId,
    details,
    timestamp: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);
}

function withCourses(db: MockDatabase, pkg: Package): Package {
  return {
    ...clone(pkg),
    courses: pkg.courseIds
      .map((id) => db.courses.find((course) => course.id === id))
      .filter((course): course is Course => Boolean(course))
      .map(clone),
  };
}

function adjustEarnings(db: MockDatabase, affiliateId: string, bucket: 'pending' | 'approved' | 'paid', amount: number) {
  const affiliate = db.affiliates.find((item) => item.id === affiliateId);
  if (!affiliate) return;
  affiliate.earnings[bucket] = Number((affiliate.earnings[bucket] + amount).toFixed(2));
  affiliate.earnings.total = Number(
    (affiliate.earnings.pending + affiliate.earnings.approved + affiliate.earnings.paid).toFixed(2),
  );
}

function enrollUserInPackage(db: MockDatabase, order: Order) {
  const pkg = db.packages.find((item) => item.id === order.packageId);
  if (!pkg) return;
  for (const courseId of pkg.courseIds) {
    const exists = db.enrollments.find(
      (item) => item.userId === order.userId && item.courseId === courseId,
    );
    if (exists) continue;
    const course = db.courses.find((item) => item.id === courseId);
    db.enrollments.push({
      id: `e_${Date.now()}_${courseId}`,
      userId: order.userId,
      courseId,
      courseTitle: course?.title || courseId,
      progressPercent: 0,
      completedLessons: [],
      enrolledAt: new Date().toISOString(),
    });
  }
}

/** Resolve an affiliate code from a purchase body (the 30-day ref cookie is sent by checkout). */
function resolveAffiliate(db: MockDatabase, code?: string) {
  if (!code) return undefined;
  return db.affiliates.find(
    (item) => item.code.toLowerCase() === String(code).toLowerCase() && item.status === 'approved',
  );
}

/** Adds the purchasing member's details to a referral. */
function withBuyer(db: MockDatabase, referral: Referral): Referral {
  const order = db.orders.find((item) => item.id === referral.orderId);
  const buyer = db.users.find((item) => item.id === order?.userId);
  if (!buyer) return referral;
  return {
    ...referral,
    buyerName: buyer.name,
    buyerEmail: buyer.email,
    buyerJoinedAt: buyer.createdAt,
    buyerVerified: buyer.emailVerified,
  };
}

/** "Jordan Lee" -> "Jordan L." so the leaderboard does not publish full names. */
function shortName(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
}

function affiliateForUser(db: MockDatabase, userId: string): AffiliateProfile {
  let profile = db.affiliates.find((item) => item.userId === userId);
  if (!profile) {
    const user = db.users.find((item) => item.id === userId)!;
    profile = {
      id: `a_${Date.now()}`,
      userId,
      code: `${user.name.split(' ')[0].toUpperCase()}${Math.floor(100 + Math.random() * 900)}`,
      status: 'pending',
      clicks: 0,
      joinedAt: new Date().toISOString(),
      user: { id: user.id, name: user.name, email: user.email, status: user.status },
      earnings: { pending: 0, approved: 0, paid: 0, total: 0 },
      referralsCount: 0,
      totalSales: 0,
      rank: null,
      nextRank: null,
      rankProgress: 0,
      amountToNextRank: 0,
    };
    db.affiliates.push(profile);
  }
  return profile;
}

function affiliateDashboard(db: MockDatabase, profile: AffiliateProfile): AffiliateDashboard {
  const referrals = db.referrals.filter((item) => item.affiliateId === profile.id);
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const since = (days: number) => midnight.getTime() - days * 86_400_000;
  const earned = (from: number) =>
    Number(
      referrals
        .filter((item) => item.status !== 'refunded' && new Date(item.date).getTime() >= from)
        .reduce((sum, item) => sum + item.commission, 0)
        .toFixed(2),
    );
  const periods = {
    today: earned(since(0)),
    last7Days: earned(since(6)),
    last30Days: earned(since(29)),
    total: earned(0),
  };
  const withdrawn = db.payouts
    .filter((item) => item.affiliateId === profile.id && item.status === 'paid')
    .reduce((sum, item) => sum + item.amount, 0);
  const ownedOrder = db.orders.find((order) => order.userId === profile.userId && ['paid', 'approved'].includes(order.status));
  const hasPackage = Boolean(ownedOrder);
  const recentReferrals = [...referrals]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)
    .map(clone);
  const monthlyMap = new Map<string, { month: string; earnings: number; purchases: number }>();
  for (const referral of referrals) {
    const key = referral.date.slice(0, 7);
    const row = monthlyMap.get(key) || { month: key, earnings: 0, purchases: 0 };
    if (referral.status !== 'refunded') {
      row.earnings += referral.commission;
      row.purchases += 1;
    }
    monthlyMap.set(key, row);
  }
  const monthly = [...monthlyMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6)
    .map((row) => ({
      ...row,
      month: new Date(`${row.month}-01`).toLocaleString('en-US', { month: 'short' }),
      earnings: Number(row.earnings.toFixed(2)),
    }));
  const purchases = referrals.filter((item) => item.status !== 'refunded').length;
  return {
    profile: clone(profile),
    hasPackage,
    packageName: ownedOrder?.packageName ?? null,
    periods,
    withdrawn,
    stats: {
      clicks: profile.clicks,
      purchases,
      conversionRate: profile.clicks ? Number(((purchases / profile.clicks) * 100).toFixed(2)) : 0,
      pending: profile.earnings.pending,
      approved: profile.earnings.approved,
      paid: profile.earnings.paid,
      total: profile.earnings.total,
    },
    monthly,
    recentReferrals,
  };
}

function adminDashboard(db: MockDatabase) {
  const paidOrders = db.orders.filter((order) => ['paid', 'approved'].includes(order.status));
  const revenue = paidOrders.reduce((sum, order) => sum + order.amount, 0);
  const revenueMap = new Map<string, { month: string; revenue: number; orders: number }>();
  for (const order of paidOrders) {
    const key = order.createdAt.slice(0, 7);
    const row = revenueMap.get(key) || { month: key, revenue: 0, orders: 0 };
    row.revenue += order.amount;
    row.orders += 1;
    revenueMap.set(key, row);
  }
  const revenueSeries = [...revenueMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6)
    .map((row) => ({
      ...row,
      month: new Date(`${row.month}-01`).toLocaleString('en-US', { month: 'short' }),
      revenue: Number(row.revenue.toFixed(2)),
    }));

  const packageMap = new Map<string, { id: string; name: string; orders: number; revenue: number }>();
  for (const order of paidOrders) {
    const row = packageMap.get(order.packageId) || { id: order.packageId, name: order.packageName, orders: 0, revenue: 0 };
    row.orders += 1;
    row.revenue += order.amount;
    packageMap.set(order.packageId, row);
  }

  const affiliateMap = new Map<string, { id: string; name: string; purchases: number; earnings: number }>();
  for (const referral of db.referrals) {
    if (referral.status === 'refunded') continue;
    const affiliate = db.affiliates.find((item) => item.id === referral.affiliateId);
    if (!affiliate) continue;
    const row = affiliateMap.get(affiliate.id) || { id: affiliate.id, name: affiliate.user.name, purchases: 0, earnings: 0 };
    row.purchases += 1;
    row.earnings += referral.commission;
    affiliateMap.set(affiliate.id, row);
  }

  const statusOrder: Order['status'][] = ['pending', 'approved', 'paid', 'rejected', 'refunded'];
  return {
    revenue,
    orders: db.orders.length,
    newUsers: db.users.filter((user) => Date.now() - new Date(user.createdAt).getTime() < 30 * 86_400_000).length,
    activeAffiliates: db.affiliates.filter((item) => item.status === 'approved').length,
    revenueSeries,
    topPackages: [...packageMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    topAffiliates: [...affiliateMap.values()].sort((a, b) => b.earnings - a.earnings).slice(0, 5),
    productSales: db.shopOrders
      .filter((item) => ['confirmed', 'shipped', 'delivered'].includes(item.status))
      .reduce((sum, item) => sum + item.goodsTotal, 0),
    pendingProductOrders: db.shopOrders.filter((item) => item.status === 'pending').length,
    recentOrders: [...db.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6).map(clone),
    ordersByStatus: statusOrder.map((status) => ({
      status,
      count: db.orders.filter((order) => order.status === status).length,
    })),
  };
}

/** Main router: mirrors the FastAPI endpoint paths used by the services layer. */
export async function mockRequest<T>(
  method: Method,
  path: string,
  body: Body = undefined,
  params: Params = {},
): Promise<T> {
  await delay();
  const db = loadDb();

  // ---------- Authentication ----------
  const sponsorLookup = path.match(/^\/sponsors\/([^/]+)$/);
  if (sponsorLookup && method === 'GET') {
    const code = decodeURIComponent(sponsorLookup[1]).toUpperCase();
    const found = db.affiliates.find((item) => item.code.toUpperCase() === code && item.status === 'approved');
    if (!found) return { valid: false } as T;
    const [first, ...rest] = found.user.name.split(' ');
    return {
      valid: true,
      name: rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first,
      rank: found.rank?.name ?? null,
      joined: new Date(found.joinedAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
    } as T;
  }

  if (path === '/auth/register' && method === 'POST') {
    const email = String(body?.email || '').toLowerCase().trim();
    if (db.users.some((user) => user.email.toLowerCase() === email)) fail('An account with this email already exists.', 409);
    const user: User = {
      id: `u_${Date.now()}`,
      name: String(body?.name || '').trim(),
      email,
      roles: ['student'],
      status: 'active',
      emailVerified: false,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    db.passwords[email] = String(body?.password || '');
    saveDb(db);
    return authResponse(user) as T;
  }

  if (path === '/auth/login' && method === 'POST') {
    const email = String(body?.email || '').toLowerCase().trim();
    const user = db.users.find((item) => item.email.toLowerCase() === email);
    if (!user || db.passwords[email] !== body?.password) fail('Incorrect email or password.', 401);
    if (user.status === 'suspended') fail('This account has been suspended.', 403);
    saveDb(db);
    return authResponse(user) as T;
  }

  if (path === '/auth/refresh' && method === 'POST') {
    const user = currentUser(db);
    return tokensFor(user) as T;
  }

  if (path === '/auth/me' && method === 'GET') return publicUser(currentUser(db)) as T;
  if (path === '/auth/forgot-password' && method === 'POST') {
    return { success: true, message: 'If that email exists, a reset link is on its way.' } as T;
  }
  if (path === '/auth/reset-password' && method === 'POST') {
    const email = String(body?.email || '').toLowerCase().trim();
    if (db.passwords[email] === undefined) fail('We could not reset that password.', 404);
    db.passwords[email] = String(body?.password || '');
    saveDb(db);
    return { success: true, message: 'Your password has been reset.' } as T;
  }
  if (path === '/auth/verify-email' && method === 'POST') {
    const user = currentUser(db);
    user.emailVerified = true;
    saveDb(db);
    return { success: true, user: publicUser(user) } as T;
  }

  // ---------- Public catalog ----------
  if (path === '/packages' && method === 'GET') {
    let items = [...db.packages].sort((a, b) => a.sortOrder - b.sortOrder);
    if (params.activeOnly) items = items.filter((item) => item.status === 'active');
    if (params.featured) items = items.filter((item) => item.featured && item.status === 'active');
    if (params.search) {
      items = items.filter(
        (item) => matches(item.name, params.search) || matches(item.description, params.search),
      );
    }
    return paginate(items.map((item) => withCourses(db, item)), params) as T;
  }

  const packageSlug = path.match(/^\/packages\/([^/]+)$/);
  if (packageSlug && method === 'GET') {
    const pkg = db.packages.find((item) => item.slug === packageSlug[1] || item.id === packageSlug[1]);
    if (!pkg) fail('Package not found.', 404);
    return withCourses(db, pkg) as T;
  }

  if (path === '/courses' && method === 'GET') {
    let items = [...db.courses].sort((a, b) => a.sortOrder - b.sortOrder);
    if (params.publishedOnly) items = items.filter((item) => item.status === 'published');
    if (params.packageId) {
      const ids = String(params.packageId).split(',');
      items = items.filter((item) => ids.includes(item.id));
    }
    if (params.search) {
      items = items.filter((item) => matches(item.title, params.search) || matches(item.description, params.search));
    }
    return items.map(clone) as T;
  }

  const courseSlug = path.match(/^\/courses\/([^/]+)$/);
  if (courseSlug && method === 'GET') {
    const course = db.courses.find((item) => item.slug === courseSlug[1] || item.id === courseSlug[1]);
    if (!course) fail('Course not found.', 404);
    if (course.status !== 'published') {
      const viewer = maybeUser(db);
      if (!viewer?.roles.includes('admin')) fail('Course not found.', 404);
    }
    return clone(course) as T;
  }

  // ---------- Product orders ----------
  const digits = (value: unknown) => String(value ?? '').replace(/\D/g, '').slice(-10);
  if (path === '/shop-orders' && method === 'POST') {
    const wanted = new Map<string, number>();
    for (const line of (body?.items ?? []) as Array<{ productId: string; quantity: number }>) {
      wanted.set(line.productId, (wanted.get(line.productId) ?? 0) + Number(line.quantity));
    }
    if (wanted.size === 0) fail('Your cart is empty.', 422);
    const lines = [...wanted].map(([productId, quantity]) => {
      const product = db.products.find((item) => item.id === productId && item.isActive);
      if (!product) fail('A product in your cart is no longer on sale. Remove it and try again.', 404);
      if (quantity > product.stock) fail(`Only ${product.stock} of ${product.name} left in stock.`, 409);
      return { product, quantity };
    });
    const goodsTotal = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
    const deliveryFee = db.settings.deliveryFee ?? 0;
    const names = lines.map((line) => line.product.name);
    const order = {
      ...body,
      id: `so_${Date.now()}`,
      number: `ST-${Date.now().toString(36).toUpperCase()}`,
      status: 'pending',
      statusNote: '',
      productName: names.length === 1 ? names[0] : `${names[0]} + ${names.length - 1} more`,
      items: lines.map((line) => ({
        productId: line.product.id,
        name: line.product.name,
        quantity: line.quantity,
        unitPrice: line.product.price,
        reviewed: false,
      })),
      quantity: lines.reduce((sum, line) => sum + line.quantity, 0),
      goodsTotal,
      deliveryFee,
      total: goodsTotal + deliveryFee,
      currency: db.settings.currency,
      customerName: String(body?.name),
      courier: '',
      trackingNumber: '',
      affiliate: null,
      commissionAmount: 0,
      warnings: [],
      createdAt: new Date().toISOString(),
    } as unknown as ShopOrder & { receipt: string };
    db.shopOrders.unshift(order);
    saveDb(db);
    return clone(order) as T;
  }
  if (path === '/shop-orders/track' && method === 'POST') {
    const order = db.shopOrders.find(
      (item) => item.number === String(body?.orderNumber).toUpperCase() && digits(item.phone) === digits(body?.phone),
    );
    if (!order) fail('No order matches that number and phone.', 404);
    const rated = new Set(db.productReviews.filter((item) => item.orderNumber === order.number).map((item) => item.productId));
    return clone({ ...order, items: order.items.map((line) => ({ ...line, reviewed: rated.has(String(line.productId)) })) }) as T;
  }
  if (path === '/shop-orders/review' && method === 'POST') {
    const order = db.shopOrders.find(
      (item) => item.number === String(body?.orderNumber).toUpperCase() && digits(item.phone) === digits(body?.phone),
    );
    if (!order) fail('No order matches that number and phone.', 404);
    if (order.status !== 'delivered') fail('You can review a product once your order has been delivered.', 409);
    if (!order.items.some((line) => line.productId === body?.productId)) fail('That product is not in this order.', 404);
    if (db.productReviews.some((item) => item.orderNumber === order.number && item.productId === body?.productId)) {
      fail('You have already reviewed this product.', 409);
    }
    const review = {
      id: `rv_${Date.now()}`,
      productId: String(body?.productId),
      productName: order.items.find((line) => line.productId === body?.productId)?.name ?? '',
      orderNumber: order.number,
      reviewer: order.customerName.split(' ')[0],
      rating: Number(body?.rating),
      comment: String(body?.comment ?? ''),
      verified: true,
      isHidden: false,
      createdAt: new Date().toISOString(),
    };
    db.productReviews.unshift(review);
    saveDb(db);
    return clone(review) as T;
  }
  const productReviews = path.match(/^\/products\/([^/]+)\/reviews$/);
  if (productReviews && method === 'GET') {
    const product = db.products.find((item) => item.slug === productReviews[1]);
    if (!product) fail('Product not found.', 404);
    return clone(db.productReviews.filter((item) => item.productId === product.id && !item.isHidden)) as T;
  }
  if (path === '/shop-return-policy' && method === 'GET') return clone(db.shopReturnPolicy) as T;
  if (path === '/admin/shop-return-policy') {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    if (method === 'PUT') {
      const html = String(body?.html ?? '');
      db.shopReturnPolicy = { html, updatedAt: html ? new Date().toISOString() : null };
      saveDb(db);
    }
    return clone(db.shopReturnPolicy) as T;
  }
  if (path === '/admin/product-reviews' && method === 'GET') {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    return clone({ items: db.productReviews, total: db.productReviews.length, page: 1, pageSize: 20 }) as T;
  }
  const reviewDesk = path.match(/^\/admin\/product-reviews\/([^/]+)(?:\/(hide))?$/);
  if (reviewDesk) {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    const index = db.productReviews.findIndex((item) => item.id === reviewDesk[1]);
    if (index < 0) fail('Review not found.', 404);
    if (method === 'PUT') {
      const product = db.products.find((item) => item.id === body?.productId);
      if (!product) fail('Product not found.', 404);
      Object.assign(db.productReviews[index], {
        productId: product.id,
        productName: product.name,
        reviewer: String(body?.reviewer ?? ''),
        rating: Number(body?.rating),
        comment: String(body?.comment ?? ''),
        isHidden: Boolean(body?.isHidden),
        createdAt: body?.createdAt ? String(body.createdAt) : db.productReviews[index].createdAt,
      });
      saveDb(db);
      return clone(db.productReviews[index]) as T;
    }
    if (method === 'DELETE') db.productReviews.splice(index, 1);
    else db.productReviews[index].isHidden = Boolean(body?.hidden);
    saveDb(db);
    return (method === 'DELETE' ? { deleted: true } : { id: reviewDesk[1], isHidden: db.productReviews[index].isHidden }) as T;
  }
  if (path === '/admin/product-reviews' && method === 'POST') {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    const product = db.products.find((item) => item.id === body?.productId);
    if (!product) fail('Product not found.', 404);
    const review = {
      id: `rv_${Date.now()}`,
      productId: product.id,
      productName: product.name,
      orderNumber: '',
      reviewer: String(body?.reviewer ?? ''),
      rating: Number(body?.rating),
      comment: String(body?.comment ?? ''),
      verified: false,
      isHidden: Boolean(body?.isHidden),
      createdAt: body?.createdAt ? String(body.createdAt) : new Date().toISOString(),
    };
    db.productReviews.unshift(review);
    saveDb(db);
    return clone(review) as T;
  }
  if (path === '/affiliate/shop' && method === 'GET') {
    const code = db.affiliates.find((item) => item.userId === currentUser(db).id)?.code;
    if (!code) fail('An active affiliate profile is required.', 403);
    return clone({
      code,
      summary: { clicks: 0, orders: 0, conversionRate: 0, pending: 0, approved: 0, paid: 0, reversed: 0 },
      products: db.products
        .filter((item) => item.isActive)
        .map((item) => ({
          ...item,
          commissionPerUnit: item.commissionType === 'percent' ? (item.price * item.commissionValue) / 100 : item.commissionValue,
          commissionLabel: item.commissionType === 'percent' ? `${item.commissionValue}% of the price` : 'Fixed amount',
          clicks: 0,
          orders: 0,
          units: 0,
          earned: 0,
        })),
      sales: [],
    }) as T;
  }
  if (path === '/admin/shop-reports' && method === 'GET') {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    const kept = db.shopOrders.filter((item) => ['confirmed', 'shipped', 'delivered'].includes(item.status));
    const empty = { units: 0, sales: 0, commission: 0, shipped: 0, returned: 0, returnRate: 0 };
    const statuses: Record<string, number> = {};
    db.shopOrders.forEach((item) => (statuses[item.status] = (statuses[item.status] ?? 0) + 1));
    return {
      currency: db.settings.currency,
      summary: {
        ...empty,
        orders: db.shopOrders.length,
        sales: kept.reduce((sum, item) => sum + item.goodsTotal, 0),
        delivery: kept.reduce((sum, item) => sum + item.deliveryFee, 0),
        statuses,
      },
      products: [],
      affiliates: [],
      owed: [],
    } as T;
  }
  const desk = path.match(/^\/admin\/product-orders(?:\/([^/]+)(?:\/(receipt|status))?)?$/);
  if (desk) {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    const [, id, part] = desk;
    if (!id) {
      const words = String(params.search ?? '').toLowerCase();
      const found = db.shopOrders.filter(
        (item) =>
          (!params.status || item.status === params.status) &&
          (!words || `${item.number} ${item.customerName} ${item.phone}`.toLowerCase().includes(words)),
      );
      const counts: Record<string, number> = {};
      db.shopOrders.forEach((item) => (counts[item.status] = (counts[item.status] ?? 0) + 1));
      const page = Number(params.page ?? 1);
      const pageSize = Number(params.pageSize ?? 20);
      return clone({ items: found.slice((page - 1) * pageSize, page * pageSize), total: found.length, page, pageSize, counts }) as T;
    }
    const order = db.shopOrders.find((item) => item.id === id);
    if (!order) fail('Order not found.', 404);
    if (part === 'receipt') return { image: order.receipt } as T;
    if (part === 'status') {
      const next: Record<string, ShopOrderStatus> = { confirm: 'confirmed', reject: 'rejected', ship: 'shipped', deliver: 'delivered', cancel: 'cancelled', return: 'returned' };
      const action = String(body?.action);
      const now = new Date().toISOString();
      order.status = next[action];
      if (action === 'confirm') order.confirmedAt = now;
      else if (action === 'ship') Object.assign(order, { shippedAt: now, courier: body?.courier, trackingNumber: body?.trackingNumber });
      else if (action === 'deliver') order.deliveredAt = now;
      else Object.assign(order, { closedAt: now, statusNote: body?.note });
      addLog(db, `product_orders.${action}`, 'product_orders', id);
      saveDb(db);
    }
    return clone(order) as T;
  }

  // Mock photos are kept as data URLs, which serve as both key and address.
  if (path === '/admin/course-images' && method === 'POST') {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    return { key: String(body?.image), url: String(body?.image) } as T;
  }
  if (path === '/admin/product-images' && method === 'POST') {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    return { key: String(body?.image), url: String(body?.image) } as T;
  }
  const shelf = path.match(/^\/admin\/product-categories(?:\/([^/]+))?$/);
  if (shelf) {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    const [, ref] = shelf;
    const list = (db.productCategories ??= []);
    const counted = (item: ProductCategory) => ({
      ...item,
      productCount: db.products.filter((product) => product.categoryId === item.id).length,
    });
    if (method === 'GET') {
      return clone([...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)).map(counted)) as T;
    }
    const index = list.findIndex((item) => item.id === ref);
    if (ref && index < 0) fail('Category not found.', 404);
    if (method === 'DELETE') {
      list.splice(index, 1);
      db.products.forEach((product) => {
        if (product.categoryId === ref) Object.assign(product, { categoryId: null, category: '', categoryOrder: 0 });
      });
      saveDb(db);
      return { deleted: true } as T;
    }
    const name = String(body?.name).trim();
    if (list.some((item) => item.id !== ref && item.name.toLowerCase() === name.toLowerCase())) {
      fail('There is already a category with that name.', 409);
    }
    const row = { id: ref ?? `category_${Date.now()}`, name, sortOrder: Number(body?.sortOrder ?? 0), productCount: 0 };
    if (ref) list[index] = row;
    else list.push(row);
    db.products.forEach((product) => {
      if (product.categoryId === row.id) Object.assign(product, { category: row.name, categoryOrder: row.sortOrder });
    });
    saveDb(db);
    return clone(counted(row)) as T;
  }

  const catalog = path.match(/^(\/admin)?\/products(?:\/([^/]+))?$/);
  if (catalog) {
    const [, adminPrefix, ref] = catalog;
    if (adminPrefix && !currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    const standing = (id: string) => {
      const sold = db.shopOrders
        .filter((order) => ['confirmed', 'shipped', 'delivered'].includes(order.status))
        .flatMap((order) => order.items)
        .filter((line) => line.productId === id)
        .reduce((sum, line) => sum + line.quantity, 0);
      const stars = db.productReviews.filter((item) => item.productId === id && !item.isHidden);
      const rating = stars.length ? Math.round((stars.reduce((sum, item) => sum + item.rating, 0) / stars.length) * 10) / 10 : 0;
      return { sold, rating, reviewCount: stars.length };
    };
    const publicView = ({ commissionType, commissionValue, isActive, ...rest }: AdminProduct) => ({ ...rest, ...standing(rest.id) });
    if (method === 'GET' && !adminPrefix) {
      const active = db.products.filter((item) => item.isActive);
      if (!ref) return clone(active.map(publicView)) as T;
      const found = active.find((item) => item.slug === ref);
      if (!found) fail('Product not found.', 404);
      return clone(publicView(found)) as T;
    }
    if (method === 'GET') return clone(db.products) as T;
    const index = db.products.findIndex((item) => item.id === ref);
    if (ref && index < 0) fail('Product not found.', 404);
    if (method === 'DELETE') {
      db.products.splice(index, 1);
      addLog(db, 'products.deleted', 'products', ref);
      saveDb(db);
      return { deleted: true } as T;
    }
    const images = ((body?.images ?? []) as string[]).map((key) => ({ key, url: key }));
    const videos = ((body?.videos ?? []) as string[]).map((key) => ({ key, url: key }));
    const category = db.productCategories?.find((item) => item.id === body?.categoryId);
    const id = ref ?? `product_${Date.now()}`;
    const base = String(body?.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'product';
    const row = {
      ...body,
      id,
      images,
      videos,
      category: category?.name ?? '',
      categoryOrder: category?.sortOrder ?? 0,
      slug: ref ? db.products[index].slug : db.products.some((item) => item.slug === base) ? `${base}-${Date.now()}` : base,
      createdAt: ref ? db.products[index].createdAt : new Date().toISOString(),
    } as AdminProduct;
    if (ref) db.products[index] = row;
    else db.products.unshift(row);
    addLog(db, ref ? 'products.updated' : 'products.created', 'products', id);
    saveDb(db);
    return clone(row) as T;
  }

  const content = path.match(/^(\/admin)?\/(reviews|team|faqs|community)(?:\/([^/]+))?$/);
  if (content) {
    const [, adminPrefix, kind, id] = content;
    const rows = db[kind as ContentKind] as Array<Review | TeamMember | Faq | CommunityLink>;
    if (adminPrefix && !currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    if (method === 'GET' && !id) {
      const visible = adminPrefix ? rows : rows.filter((row) => row.isActive);
      return clone([...visible].sort((a, b) => a.sortOrder - b.sortOrder)) as T;
    }
    if (adminPrefix && method === 'POST' && !id) {
      const row = { ...body, id: `${kind}_${Date.now()}` } as Review;
      rows.push(row);
      addLog(db, `${kind}.created`, kind, row.id);
      saveDb(db);
      return clone(row) as T;
    }
    if (adminPrefix && id && (method === 'PUT' || method === 'DELETE')) {
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) fail('Item not found.', 404);
      if (method === 'PUT') Object.assign(rows[index], body, { id });
      const row = method === 'DELETE' ? rows.splice(index, 1)[0] : rows[index];
      addLog(db, `${kind}.${method === 'PUT' ? 'updated' : 'deleted'}`, kind, row.id);
      saveDb(db);
      return clone(method === 'PUT' ? row : { deleted: true }) as T;
    }
  }

  if (path === '/settings/public' && method === 'GET') {
    const settings: PublicSettings = {
      minimumPayout: db.settings.minimumPayout,
      deliveryFee: db.settings.deliveryFee ?? 0,
      currency: db.settings.currency,
      refundWindowDays: db.settings.refundWindowDays,
      paymentMethods: db.settings.paymentMethods.filter((item) => item.enabled),
    };
    return settings as T;
  }

  if (path === '/leads' && method === 'POST') {
    if (!body?.whatsapp && !body?.email) fail('Please leave a WhatsApp number or an email so we can reach you.', 422);
    db.leads.unshift({
      id: crypto.randomUUID(), source: 'popup', name: String(body?.name ?? ''), age: body?.age ?? '', whatsapp: body?.whatsapp ?? '',
      email: body?.email ?? '', profession: body?.profession ?? '', subject: '', message: body?.message ?? '', status: 'new',
      staffNote: '', contactedAt: null, createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return { success: true, message: 'Thanks! Our team will contact you soon.' } as T;
  }
  if (path === '/admin/leads' && method === 'GET') {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    const term = String(params?.search ?? '').toLowerCase();
    const wanted = String(params?.status ?? 'all');
    const items = db.leads.filter(
      (item) => (wanted === 'all' || item.status === wanted) && (!term || `${item.name} ${item.whatsapp} ${item.email}`.toLowerCase().includes(term)),
    );
    const counts = { new: 0, contacted: 0, interested: 0, enrolled: 0, not_interested: 0 };
    for (const item of db.leads) counts[item.status] += 1;
    return clone({ items, total: items.length, page: 1, pageSize: 20, counts }) as T;
  }
  const leadDesk = path.match(/^\/admin\/leads\/([^/]+)$/);
  if (leadDesk) {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    const index = db.leads.findIndex((item) => item.id === leadDesk[1]);
    if (index < 0) fail('Lead not found.', 404);
    if (method === 'DELETE') {
      db.leads.splice(index, 1);
      saveDb(db);
      return { deleted: true } as T;
    }
    const lead = db.leads[index];
    if (body?.status) {
      lead.status = body.status;
      if (body.status !== 'new' && !lead.contactedAt) lead.contactedAt = new Date().toISOString();
    }
    if (body?.staffNote !== undefined) lead.staffNote = body.staffNote;
    saveDb(db);
    return clone(lead) as T;
  }
  if (path === '/contact' && method === 'POST') {
    if (body?.name) {
      db.leads.unshift({
        id: crypto.randomUUID(), source: 'contact', name: body.name, age: '', whatsapp: '', email: body.email ?? '', profession: '',
        subject: body.subject ?? '', message: body.message ?? '', status: 'new', staffNote: '', contactedAt: null, createdAt: new Date().toISOString(),
      });
      saveDb(db);
    }
    return { success: true, message: 'Thanks! We will reply within two business days.' } as T;
  }

  // ---------- Current user ----------
  if (path === '/users/me' && method === 'GET') return publicUser(currentUser(db)) as T;
  if (path === '/users/me/avatar' && method === 'POST') {
    const user = currentUser(db);
    user.avatarUrl = String(body?.image);
    saveDb(db);
    return publicUser(user) as T;
  }
  if (path === '/users/me' && method === 'PATCH') {
    const user = currentUser(db);
    const allowed = ['name', 'avatarUrl'] as const;
    for (const key of allowed) {
      if (body?.[key] !== undefined) (user as any)[key] = body[key];
    }
    saveDb(db);
    return publicUser(user) as T;
  }
  if (path === '/users/me/change-password' && method === 'POST') {
    const user = currentUser(db);
    if (db.passwords[user.email] !== body?.currentPassword) fail('Your current password is incorrect.', 400);
    if (String(body?.newPassword || '').length < 8) fail('New password must be at least 8 characters.', 400);
    db.passwords[user.email] = body.newPassword;
    saveDb(db);
    return { success: true, message: 'Password updated.' } as T;
  }
  if (path === '/users/me/become-affiliate' && method === 'POST') {
    const user = currentUser(db);
    if (!user.roles.includes('affiliate')) user.roles.push('affiliate');
    const profile = affiliateForUser(db, user.id);
    user.affiliateCode = profile.code;
    addLog(db, 'affiliate.requested', 'Affiliate', profile.id, 'User requested affiliate access');
    saveDb(db);
    return clone(profile) as T;
  }

  // ---------- Discount codes ----------
  const holder = db as MockDatabase & { discounts?: DiscountCode[] };
  holder.discounts ??= [
    { id: 'd_welcome', code: 'WELCOME10', kind: 'percent', value: 10, isActive: true, expiresAt: null, maxUses: null, usedCount: 0, packageId: null, packageName: null, createdAt: new Date().toISOString() },
  ];
  const discounts = holder.discounts;
  const priceOff = (row: DiscountCode, price: number) => Math.min(row.kind === 'percent' ? Number(((price * row.value) / 100).toFixed(2)) : row.value, price);
  const usable = (code: unknown, packageId: unknown) => {
    const row = discounts.find((item) => item.code === String(code || '').trim().toUpperCase());
    const pkg = db.packages.find((item) => item.id === packageId || item.slug === packageId);
    if (!row || !row.isActive || !pkg) return { error: 'That discount code is not valid.' };
    if (row.expiresAt && new Date(row.expiresAt) < new Date()) return { error: 'That discount code has expired.' };
    if (row.maxUses !== null && row.usedCount >= row.maxUses) return { error: 'That discount code has been fully used.' };
    if (row.packageId && row.packageId !== pkg.id) return { error: 'That discount code does not apply to this package.' };
    return { row, pkg, off: priceOff(row, pkg.price) };
  };
  if (path === '/discounts/check' && method === 'POST') {
    const found = usable(body?.code, body?.packageId);
    if ('error' in found) return { valid: false, message: found.error } as T;
    return { valid: true, code: found.row.code, discount: found.off, total: found.pkg.price - found.off, message: 'Discount applied.' } as T;
  }
  if (path === '/admin/discounts' && method === 'GET') return discounts as T;
  if (path === '/admin/discounts' && method === 'POST') {
    const code = String(body?.code || '').trim().toUpperCase();
    if (discounts.some((item) => item.code === code)) fail('That code already exists.', 409);
    const row: DiscountCode = {
      id: `d_${Date.now()}`, code, kind: body?.kind === 'fixed' ? 'fixed' : 'percent', value: Number(body?.value), isActive: body?.isActive !== false,
      expiresAt: body?.expiresAt || null, maxUses: body?.maxUses ?? null, usedCount: 0, packageId: body?.packageId || null,
      packageName: db.packages.find((item) => item.id === body?.packageId)?.name ?? null, createdAt: new Date().toISOString(),
    };
    discounts.push(row);
    saveDb(db);
    return row as T;
  }
  const discountPath = path.match(/^\/admin\/discounts\/([^/]+)$/);
  if (discountPath) {
    const row = discounts.find((item) => item.id === discountPath[1]);
    if (!row) fail('Discount code not found.', 404);
    if (method === 'DELETE') {
      discounts.splice(discounts.indexOf(row), 1);
      saveDb(db);
      return { deleted: true } as T;
    }
    if (method === 'PUT') {
      Object.assign(row, { ...body, code: String(body?.code || row.code).toUpperCase(), packageName: db.packages.find((item) => item.id === body?.packageId)?.name ?? null });
      saveDb(db);
      return row as T;
    }
  }

  // ---------- Orders, invoices and enrollments ----------
  if (path === '/orders' && method === 'POST') {
    const user = currentUser(db);
    const pkg = db.packages.find((item) => item.id === body?.packageId || item.slug === body?.packageId);
    if (!pkg || pkg.status !== 'active') fail('This package is not available.', 404);
    const requestedMethod = body?.paymentMethod as PaymentMethodType | undefined;
    const manualMethods: PaymentMethodType[] = ['jazzcash', 'easypaisa', 'bank_transfer'];
    if (!requestedMethod || !manualMethods.includes(requestedMethod)) fail('This payment method is not available.', 422);
    if (!body?.proofUrl) fail('Upload an image of your payment receipt.', 422);
    const methodType: PaymentMethodType = requestedMethod;
    const affiliate = resolveAffiliate(db, body?.affiliateCode);
    let off = 0;
    let usedCode: string | null = null;
    if (body?.discountCode) {
      const found = usable(body.discountCode, pkg.id);
      if ('error' in found) fail(found.error ?? 'Invalid code.', 422);
      off = found.off;
      usedCode = found.row.code;
      found.row.usedCount += 1;
    }
    const payable = pkg.price - off;
    const order: Order = {
      id: `o_${Date.now()}`,
      number: `SOF-${db.orders.length + 1001}`,
      userId: user.id,
      packageId: pkg.id,
      packageName: pkg.name,
      amount: payable,
      discountCode: usedCode,
      discountAmount: off,
      currency: pkg.currency,
      commissionAmount: affiliate ? Number(((payable * pkg.commissionPercent) / 100).toFixed(2)) : 0,
      affiliateId: affiliate?.id,
      affiliateCode: affiliate?.code,
      status: 'pending',
      paymentMethod: methodType,
      paymentReference: body?.paymentReference,
      proofUrl: body?.proofUrl,
      notes: body?.notes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.orders.push(order);
    if (affiliate) {
      db.referrals.push({
        id: `r_${Date.now()}`,
        affiliateId: affiliate.id,
        orderId: order.id,
        code: affiliate.code,
        date: order.createdAt,
        packageName: pkg.name,
        orderAmount: order.amount,
        commission: order.commissionAmount,
        status: 'pending',
        currency: order.currency,
      });
      affiliate.referralsCount += 1;
      adjustEarnings(db, affiliate.id, 'pending', order.commissionAmount);
    }
    addLog(db, 'order.created', 'Order', order.id, `${pkg.name} via ${methodType}`);
    saveDb(db);
    return clone(order) as T;
  }

  if (path === '/orders' && method === 'GET') {
    const user = currentUser(db);
    const items = db.orders
      .filter((order) => order.userId === user.id)
      .filter((order) => !params.status || order.status === params.status)
      .filter((order) => matches(order.number, params.search) || matches(order.packageName, params.search))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(items.map(clone), params) as T;
  }

  const orderId = path.match(/^\/orders\/([^/]+)$/);
  if (orderId && method === 'GET') {
    const user = currentUser(db);
    const order = db.orders.find((item) => item.id === orderId[1] || item.number === orderId[1]);
    if (!order) fail('Order not found.', 404);
    if (order.userId !== user.id && !user.roles.includes('admin')) fail('Order not found.', 404);
    return clone(order) as T;
  }

  const invoiceMatch = path.match(/^\/orders\/([^/]+)\/invoice$/);
  if (invoiceMatch && method === 'GET') {
    const user = currentUser(db);
    const order = db.orders.find((item) => item.id === invoiceMatch[1]);
    if (!order) fail('Invoice not found.', 404);
    if (order.userId !== user.id && !user.roles.includes('admin')) fail('Invoice not found.', 404);
    const buyer = db.users.find((item) => item.id === order.userId)!;
    const invoice: Invoice = {
      order: clone(order),
      buyer: { id: buyer.id, name: buyer.name, email: buyer.email },
      issuedAt: order.createdAt,
      business: {
        name: 'SkillsTree',
        email: db.settings.supportEmail,
        address: 'Digital learning, delivered worldwide',
      },
    };
    return invoice as T;
  }

  if (path === '/enrollments' && method === 'GET') {
    const user = currentUser(db);
    return db.enrollments.filter((item) => item.userId === user.id).map(clone) as T;
  }

  const enrollmentMatch = path.match(/^\/enrollments\/([^/]+)$/);
  if (enrollmentMatch && method === 'GET') {
    const user = currentUser(db);
    const enrollment = db.enrollments.find(
      (item) => item.userId === user.id && item.courseId === enrollmentMatch[1],
    );
    return (enrollment ? clone(enrollment) : null) as T;
  }

  if (path === '/lessons/complete' && method === 'POST') {
    const user = currentUser(db);
    const enrollment = db.enrollments.find(
      (item) => item.userId === user.id && item.courseId === body?.courseId,
    );
    if (!enrollment) fail('You are not enrolled in this course.', 403);
    const course = db.courses.find((item) => item.id === enrollment.courseId);
    if (!course) fail('Course not found.', 404);
    const lesson = course.lessons.find((item) => item.id === body?.lessonId);
    if (!lesson) fail('Lesson not found.', 404);
    if (!enrollment.completedLessons.includes(lesson.id)) enrollment.completedLessons.push(lesson.id);
    enrollment.lastLessonId = lesson.id;
    enrollment.progressPercent = Math.round((enrollment.completedLessons.length / course.lessons.length) * 100);
    saveDb(db);
    return clone(enrollment) as T;
  }

  // ---------- Admin roles ----------
  const rolesMatch = path.match(/^\/admin\/(roles|staff)(?:\/([^/]+))?$/);
  if (rolesMatch) {
    const actor = currentUser(db);
    if (!isSuper(actor)) fail('Super administrator access required.', 403);
    const [, kind, id] = rolesMatch;
    const roleOut = (role: AdminRole) => ({
      ...role,
      members: db.users.filter((item) => item.roles.includes('admin') && db.staffRoles[item.id] === role.id).length,
    });
    const staffOut = (item: User) => {
      const role = db.adminRoles.find((row) => row.id === db.staffRoles[item.id]);
      return {
        id: item.id,
        name: item.name,
        email: item.email,
        status: item.status,
        isSuperAdmin: isSuper(item),
        roleId: role?.id ?? null,
        roleName: role?.name ?? null,
      };
    };
    if (kind === 'roles') {
      if (method === 'GET') return db.adminRoles.map(roleOut) as T;
      const index = db.adminRoles.findIndex((row) => row.id === id);
      if (id && index < 0) fail('Role not found.', 404);
      if (method === 'DELETE') {
        if (roleOut(db.adminRoles[index]).members) fail('Move its administrators to another role first.', 409);
        db.adminRoles.splice(index, 1);
      } else {
        const role = { ...(body as AdminRoleInput), id: id ?? `role_${Date.now()}`, members: 0 };
        if (id) db.adminRoles[index] = role;
        else db.adminRoles.push(role);
      }
      addLog(db, `role.${method.toLowerCase()}`, 'AdminRole', id, body?.name);
      syncStaff(db);
      saveDb(db);
      return clone({ deleted: true, ...body }) as T;
    }
    if (method === 'GET') return db.users.filter((item) => item.roles.includes('admin')).map(staffOut) as T;
    let target = db.users.find((item) => (id ? item.id === id : item.email === String(body?.email).toLowerCase()));
    if (id && (!target || target.id === actor.id)) fail('You cannot change this account.', 409);
    if (!target) {
      if (!body?.name || String(body?.password).length < 8) fail('A new account needs a name and password.', 422);
      target = {
        id: `u_${Date.now()}`,
        name: body.name,
        email: String(body.email).toLowerCase(),
        roles: ['student'],
        status: 'active',
        emailVerified: true,
        createdAt: new Date().toISOString(),
      };
      db.users.push(target);
      db.passwords[target.email] = body.password;
    }
    target.roles = target.roles.filter((role) => role !== 'admin');
    delete db.staffRoles[target.id];
    if (method !== 'DELETE') {
      target.roles.push('admin');
      db.staffRoles[target.id] = body?.isSuperAdmin ? 'super' : body?.roleId;
    }
    addLog(db, `staff.${method.toLowerCase()}`, 'User', target.id, target.email);
    syncStaff(db);
    saveDb(db);
    return clone(staffOut(target)) as T;
  }

  if (path === '/admin/backups' && method === 'POST') {
    const actor = currentUser(db);
    if (!isSuper(actor)) fail('Super administrator access required.', 403);
    if (db.passwords[actor.email] !== body?.password) fail('That password is not correct.', 403);
    addLog(db, 'backup.downloaded', 'Backup');
    saveDb(db);
    return clone({ ...db, passwords: undefined }) as T;
  }

  // Demo data mode has no server to verify tokens, so the captcha stays off.
  if (path === '/admin/captcha') {
    if (!isSuper(currentUser(db))) fail('Super administrator access required.', 403);
    if (method === 'PUT') fail('Captcha can only be set up against the real server.', 422);
    return { enabled: false, siteKey: '', hasSecret: false } as T;
  }

  // ---------- KYC ----------
  const ownStatus = (row?: KycDetail) => ({
    status: row?.status ?? 'not_submitted',
    note: row?.note ?? null,
    submittedAt: row?.submittedAt ?? null,
    reviewedAt: row?.reviewedAt ?? null,
  });
  if (path === '/kyc') {
    const user = currentUser(db);
    const index = db.kyc.findIndex((row) => row.email === user.email);
    const existing = db.kyc[index];
    if (method === 'GET') return ownStatus(existing) as T;
    if (existing && existing.status !== 'rejected') fail('Your KYC is already submitted.', 409);
    const row: KycDetail = {
      ...(body as KycForm),
      id: `kyc_${user.id}`,
      name: user.name,
      email: user.email,
      status: 'pending',
      note: null,
      submittedAt: new Date().toISOString(),
      reviewedAt: null,
    };
    if (existing) db.kyc[index] = row;
    else db.kyc.push(row);
    saveDb(db);
    return ownStatus(row) as T;
  }
  const adminKyc = path.match(/^\/admin\/kyc(?:\/([^/]+))?$/);
  if (adminKyc) {
    if (!currentUser(db).roles.includes('admin')) fail('Admin access required.', 403);
    if (!adminKyc[1]) {
      return paginate(db.kyc.filter((row) => !params.status || row.status === params.status).map(clone), params) as T;
    }
    const row = db.kyc.find((item) => item.id === adminKyc[1]);
    if (!row) fail('KYC request not found.', 404);
    if (method === 'PATCH') {
      row.status = body?.status === 'approved' ? 'approved' : 'rejected';
      row.note = body?.note || null;
      row.reviewedAt = new Date().toISOString();
      addLog(db, `kyc.${row.status}`, 'Kyc', row.id, row.email);
      saveDb(db);
    }
    return clone(row) as T;
  }

  // ---------- Affiliate area ----------
  if (path === '/affiliate/me' && method === 'GET') {
    const user = currentUser(db);
    const profile = db.affiliates.find((item) => item.userId === user.id);
    return (profile ? clone(profile) : null) as T;
  }

  if (path === '/affiliate/dashboard' && method === 'GET') {
    const user = currentUser(db);
    const profile = affiliateForUser(db, user.id);
    return affiliateDashboard(db, profile) as T;
  }

  if (path === '/affiliate/commissions' && method === 'GET') {
    const user = currentUser(db);
    const profile = affiliateForUser(db, user.id);
    const kind = String(params.kind ?? 'product');
    const items = kind === 'package' ? db.referrals.filter((item) => item.affiliateId === profile.id) : [];
    const sum = (status: string[]) =>
      Number(items.filter((item) => status.includes(item.status)).reduce((total, item) => total + item.commission, 0).toFixed(2));
    const earned = (from: number) =>
      Number(items.filter((item) => item.status !== 'refunded' && new Date(item.date).getTime() >= from).reduce((t, item) => t + item.commission, 0).toFixed(2));
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const since = (days: number) => midnight.getTime() - days * 86_400_000;
    return clone({
      kind,
      periods: { today: earned(since(0)), last7Days: earned(since(6)), last30Days: earned(since(29)), total: earned(0) },
      earnings: { pending: sum(['pending']), approved: sum(['approved']), paid: sum(['paid']), total: sum(['pending', 'approved', 'paid']) },
      items: [...items].sort((x, y) => y.date.localeCompare(x.date)),
    }) as T;
  }

  if (path === '/affiliate/leaderboard' && method === 'GET') {
    const user = currentUser(db);
    if (!db.affiliates.some((item) => item.userId === user.id)) fail('Affiliate account required.', 403);
    const board = (days?: number) => {
      const since = days ? Date.now() - days * 86_400_000 : 0;
      return db.affiliates
        .filter((item) => item.status === 'approved')
        .map((affiliate) => ({
          affiliate,
          totalSales: db.referrals
            .filter((item) => item.affiliateId === affiliate.id && item.status === 'paid')
            .filter((item) => new Date(item.date).getTime() >= since)
            .reduce((sum, item) => sum + item.orderAmount, 0),
        }))
        .filter((row) => row.totalSales > 0)
        .sort((a, b) => b.totalSales - a.totalSales)
        .slice(0, 20)
        .map((row, index) => ({
          position: index + 1,
          name: shortName(row.affiliate.user.name),
          avatarUrl: db.users.find((item) => item.id === row.affiliate.userId)?.avatarUrl ?? null,
          rankName: row.affiliate.rank?.name ?? null,
          totalSales: row.totalSales,
          isYou: row.affiliate.userId === user.id,
        }));
    };
    return { last7Days: board(7), last30Days: board(30), allTime: board() } as T;
  }

  if (path === '/affiliate/referrals' && method === 'GET') {
    const user = currentUser(db);
    const profile = db.affiliates.find((item) => item.userId === user.id);
    if (!profile) return paginate([], params) as T;
    const items = db.referrals
      .filter((item) => item.affiliateId === profile.id)
      .map((item) => withBuyer(db, item))
      .filter((item) => !params.status || item.status === params.status)
      .filter((item) =>
        [item.packageName, item.code, item.buyerName ?? '', item.buyerEmail ?? ''].some((value) =>
          matches(value, params.search),
        ),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    return paginate(items.map(clone), params) as T;
  }

  if (path === '/affiliate/payouts' && method === 'GET') {
    const user = currentUser(db);
    const profile = db.affiliates.find((item) => item.userId === user.id);
    if (!profile) return paginate([], params) as T;
    const items = db.payouts
      .filter((item) => item.affiliateId === profile.id)
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    return paginate(items.map(clone), params) as T;
  }

  if (path === '/affiliate/payouts' && method === 'POST') {
    const user = currentUser(db);
    const profile = db.affiliates.find((item) => item.userId === user.id);
    if (!profile || profile.status !== 'approved') fail('Your affiliate account is not approved yet.', 403);
    if (!db.kyc.some((row) => row.email === user.email && row.status === 'approved')) {
      fail('KYC approval is required before a withdrawal.', 403);
    }
    const amount = Number(body?.amount);
    if (!Number.isFinite(amount) || amount < db.settings.minimumPayout) {
      fail(`Minimum payout is ${db.settings.currency} ${db.settings.minimumPayout}.`, 400);
    }
    if (amount > profile.earnings.approved) fail('Amount exceeds your approved earnings.', 400);
    const payout = {
      id: `po_${Date.now()}`,
      affiliateId: profile.id,
      affiliateName: profile.user.name,
      amount,
      currency: db.settings.currency,
      status: 'pending' as const,
      method: String(body?.method || 'Bank transfer'),
      accountDetails: String(body?.accountDetails || ''),
      requestedAt: new Date().toISOString(),
    };
    db.payouts.push(payout);
    addLog(db, 'payout.requested', 'Payout', payout.id, `Requested ${amount} ${payout.currency}`);
    saveDb(db);
    return clone(payout) as T;
  }

  // ---------- Admin ----------
  if (path === '/admin/dashboard' && method === 'GET') return adminDashboard(db) as T;

  if (path === '/admin/packages' && method === 'GET') {
    const items = [...db.packages]
      .filter((item) => !params.status || item.status === params.status)
      .filter((item) => matches(item.name, params.search) || matches(item.slug, params.search))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return paginate(items.map((item) => withCourses(db, item)), params) as T;
  }
  if (path === '/admin/packages' && method === 'POST') {
    const input = body!;
    if (db.packages.some((item) => item.slug === input.slug)) fail('That slug is already in use.', 409);
    const pkg: Package = {
      id: `p_${Date.now()}`,
      slug: input.slug,
      name: input.name,
      description: input.description,
      price: Number(input.price),
      currency: db.settings.currency,
      commissionPercent: Number(input.commissionPercent),
      networkMarketing: Boolean(input.networkMarketing),
      teamCommissionPercent: Number(input.teamCommissionPercent || 0),
      thumbnail: input.thumbnail || '',
      thumbnailKey: input.thumbnail || '',
      courseIds: input.courseIds || [],
      courses: [],
      status: input.status,
      featured: Boolean(input.featured),
      sortOrder: Number(input.sortOrder || db.packages.length + 1),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.packages.push(pkg);
    addLog(db, 'package.created', 'Package', pkg.id, pkg.name);
    saveDb(db);
    return withCourses(db, pkg) as T;
  }
  const adminPackage = path.match(/^\/admin\/packages\/([^/]+)$/);
  if (adminPackage && method === 'GET') {
    const pkg = db.packages.find((item) => item.id === adminPackage[1] || item.slug === adminPackage[1]);
    if (!pkg) fail('Package not found.', 404);
    return withCourses(db, pkg) as T;
  }
  if (adminPackage && method === 'PUT') {
    const pkg = db.packages.find((item) => item.id === adminPackage[1]);
    if (!pkg) fail('Package not found.', 404);
    Object.assign(pkg, body, {
      price: Number(body?.price),
      commissionPercent: Number(body?.commissionPercent),
      networkMarketing: Boolean(body?.networkMarketing),
      teamCommissionPercent: Number(body?.teamCommissionPercent || 0),
      thumbnail: body && 'thumbnail' in body ? body.thumbnail || '' : pkg.thumbnail,
      thumbnailKey: body && 'thumbnail' in body ? body.thumbnail || '' : pkg.thumbnailKey,
      sortOrder: Number(body?.sortOrder),
      updatedAt: new Date().toISOString(),
    });
    addLog(db, 'package.updated', 'Package', pkg.id, pkg.name);
    saveDb(db);
    return withCourses(db, pkg) as T;
  }
  const packageStatus = path.match(/^\/admin\/packages\/([^/]+)\/status$/);
  if (packageStatus && method === 'PATCH') {
    const pkg = db.packages.find((item) => item.id === packageStatus[1]);
    if (!pkg) fail('Package not found.', 404);
    pkg.status = body?.status === 'inactive' ? 'inactive' : 'active';
    addLog(db, `package.${pkg.status}`, 'Package', pkg.id, pkg.name);
    saveDb(db);
    return withCourses(db, pkg) as T;
  }
  if (path === '/admin/packages/reorder' && method === 'POST') {
    const ids: string[] = Array.isArray(body?.ids) ? body.ids : [];
    ids.forEach((id, index) => {
      const pkg = db.packages.find((item) => item.id === id);
      if (pkg) pkg.sortOrder = index + 1;
    });
    saveDb(db);
    return ids.map((id) => withCourses(db, db.packages.find((item) => item.id === id)!)) as T;
  }

  const courseMove = path.match(/^\/admin\/courses\/([^/]+)\/move$/);
  if (courseMove && method === 'POST') {
    const ordered = [...db.courses].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
    const index = ordered.findIndex((item) => item.id === courseMove[1]);
    if (index < 0) fail('Course not found.', 404);
    const target = body?.direction === 'up' ? index - 1 : index + 1;
    if (target >= 0 && target < ordered.length) [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    ordered.forEach((item, position) => {
      item.sortOrder = position + 1;
    });
    saveDb(db);
    return { moved: true, sortOrder: ordered.findIndex((item) => item.id === courseMove[1]) + 1 } as T;
  }

  if (path === '/admin/courses' && method === 'GET') {
    const items = [...db.courses]
      .filter((item) => !params.status || item.status === params.status)
      .filter((item) => matches(item.title, params.search))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return paginate(items.map(clone), params) as T;
  }
  if (path === '/admin/courses' && method === 'POST') {
    const input = body!;
    if (db.courses.some((item) => item.slug === input.slug)) fail('That slug is already in use.', 409);
    const id = `c_${Date.now()}`;
    const course: Course = {
      id,
      slug: input.slug,
      title: input.title,
      description: input.description,
      category: input.category,
      level: input.level,
      instructor: input.instructor,
      thumbnail: input.thumbnail || '',
      thumbnailKey: input.thumbnail || '',
      status: input.status,
      sortOrder: Number(input.sortOrder || db.courses.length + 1),
      lessons: (input.lessons || []).map((lesson: any, index: number) => ({
        ...lesson,
        id: `l_${Date.now()}_${index}`,
        courseId: id,
        sortOrder: Number(lesson.sortOrder || index + 1),
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.courses.push(course);
    addLog(db, 'course.created', 'Course', id, course.title);
    saveDb(db);
    return clone(course) as T;
  }
  const adminCourse = path.match(/^\/admin\/courses\/([^/]+)$/);
  if (adminCourse && method === 'GET') {
    const course = db.courses.find((item) => item.id === adminCourse[1] || item.slug === adminCourse[1]);
    if (!course) fail('Course not found.', 404);
    return clone(course) as T;
  }
  if (adminCourse && method === 'PUT') {
    const course = db.courses.find((item) => item.id === adminCourse[1]);
    if (!course) fail('Course not found.', 404);
    // Saving lessons alone sends no course fields; those stay as they are.
    const input = { ...course, ...body! };
    Object.assign(course, {
      title: input.title,
      slug: input.slug,
      description: input.description,
      category: input.category,
      level: input.level,
      instructor: input.instructor,
      thumbnail: body && 'thumbnail' in body ? body.thumbnail || '' : course.thumbnail,
      thumbnailKey: body && 'thumbnail' in body ? body.thumbnail || '' : course.thumbnailKey,
      status: input.status,
      sortOrder: Number(input.sortOrder),
      updatedAt: new Date().toISOString(),
    });
    course.lessons = (input.lessons || []).map((lesson: any, index: number) => ({
      ...lesson,
      id: lesson.id || `l_${Date.now()}_${index}`,
      courseId: course.id,
      durationSeconds: Number(lesson.durationSeconds || 0),
      sortOrder: Number(lesson.sortOrder || index + 1),
      isFree: Boolean(lesson.isFree),
    }));
    addLog(db, 'course.updated', 'Course', course.id, course.title);
    saveDb(db);
    return clone(course) as T;
  }
  const courseStatus = path.match(/^\/admin\/courses\/([^/]+)\/status$/);
  if (courseStatus && method === 'PATCH') {
    const course = db.courses.find((item) => item.id === courseStatus[1]);
    if (!course) fail('Course not found.', 404);
    course.status = body?.status === 'draft' ? 'draft' : 'published';
    addLog(db, `course.${course.status}`, 'Course', course.id, course.title);
    saveDb(db);
    return clone(course) as T;
  }
  const lessonReorder = path.match(/^\/admin\/courses\/([^/]+)\/lessons\/reorder$/);
  if (lessonReorder && method === 'POST') {
    const course = db.courses.find((item) => item.id === lessonReorder[1]);
    if (!course) fail('Course not found.', 404);
    const ids: string[] = Array.isArray(body?.ids) ? body.ids : [];
    ids.forEach((id, index) => {
      const lesson = course.lessons.find((item) => item.id === id);
      if (lesson) lesson.sortOrder = index + 1;
    });
    course.lessons.sort((a, b) => a.sortOrder - b.sortOrder);
    saveDb(db);
    return clone(course) as T;
  }

  if (path === '/admin/users' && method === 'GET') {
    const items = db.users
      .filter((user) => !params.role || user.roles.includes(params.role as User['roles'][number]))
      .filter((user) => !params.status || user.status === params.status)
      .filter((user) => matches(user.name, params.search) || matches(user.email, params.search))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(items.map(publicUser), params) as T;
  }
  const adminUser = path.match(/^\/admin\/users\/([^/]+)$/);
  if (adminUser && method === 'GET') {
    const user = db.users.find((item) => item.id === adminUser[1]);
    if (!user) fail('User not found.', 404);
    return publicUser(user) as T;
  }
  const adminUserStatus = path.match(/^\/admin\/users\/([^/]+)\/status$/);
  if (adminUserStatus && method === 'PATCH') {
    const user = db.users.find((item) => item.id === adminUserStatus[1]);
    if (!user) fail('User not found.', 404);
    user.status = body?.status === 'suspended' ? 'suspended' : 'active';
    addLog(db, `user.${user.status}`, 'User', user.id, user.email);
    saveDb(db);
    return publicUser(user) as T;
  }

  if (path === '/admin/orders' && method === 'GET') {
    const items = db.orders
      .filter((order) => !params.status || order.status === params.status)
      .filter((order) => matches(order.number, params.search) || matches(order.packageName, params.search))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(items.map(clone), params) as T;
  }
  const adminOrder = path.match(/^\/admin\/orders\/([^/]+)$/);
  if (adminOrder && method === 'GET') {
    const order = db.orders.find((item) => item.id === adminOrder[1]);
    if (!order) fail('Order not found.', 404);
    return clone(order) as T;
  }
  const orderAction = path.match(/^\/admin\/orders\/([^/]+)\/(approve|refund|reject)$/);
  if (orderAction && method === 'POST') {
    const order = db.orders.find((item) => item.id === orderAction[1]);
    if (!order) fail('Order not found.', 404);
    const action = orderAction[2];
    const affiliate = db.affiliates.find((item) => item.id === order.affiliateId);
    const referral = db.referrals.find((item) => item.orderId === order.id);
    if (action === 'approve') {
      order.status = 'approved';
      if (referral && referral.status === 'pending') {
        referral.status = 'approved';
        if (affiliate) {
          adjustEarnings(db, affiliate.id, 'pending', -order.commissionAmount);
          adjustEarnings(db, affiliate.id, 'approved', order.commissionAmount);
        }
      }
      enrollUserInPackage(db, order);
    } else if (action === 'refund') {
      order.status = 'refunded';
      if (referral && referral.status !== 'refunded') {
        const previous = referral.status;
        referral.status = 'refunded';
        if (affiliate) adjustEarnings(db, affiliate.id, previous as 'pending' | 'approved', -order.commissionAmount);
      }
    } else {
      order.status = 'rejected';
      if (referral && referral.status === 'pending') {
        referral.status = 'refunded';
        if (affiliate) adjustEarnings(db, affiliate.id, 'pending', -order.commissionAmount);
      }
    }
    order.updatedAt = new Date().toISOString();
    order.notes = body?.notes ? String(body.notes) : order.notes;
    addLog(db, `order.${action}`, 'Order', order.id, order.number);
    saveDb(db);
    return clone(order) as T;
  }

  if (path === '/admin/commissions/approve-due' && method === 'POST') {
    const dueBefore = Date.now() - db.settings.refundWindowDays * 86_400_000;
    const due = db.referrals.filter((item) => item.status === 'pending' && new Date(item.date).getTime() <= dueBefore);
    for (const referral of due) {
      referral.status = 'approved';
      adjustEarnings(db, referral.affiliateId, 'pending', -referral.commission);
      adjustEarnings(db, referral.affiliateId, 'approved', referral.commission);
    }
    addLog(db, 'commission.approve_due', 'Commission', 'all', `${due.length} approved`);
    saveDb(db);
    return { approved: due.length } as T;
  }

  if (path === '/admin/affiliates' && method === 'GET') {
    const items = db.affiliates
      .filter((item) => !params.status || item.status === params.status)
      .filter((item) => matches(item.user.name, params.search) || matches(item.code, params.search));
    return paginate(items.map(clone), params) as T;
  }
  const adminAffiliateStatus = path.match(/^\/admin\/affiliates\/([^/]+)\/status$/);
  if (adminAffiliateStatus && method === 'PATCH') {
    const affiliate = db.affiliates.find((item) => item.id === adminAffiliateStatus[1]);
    if (!affiliate) fail('Affiliate not found.', 404);
    affiliate.status = body?.status === 'suspended' ? 'suspended' : 'approved';
    addLog(db, `affiliate.${affiliate.status}`, 'Affiliate', affiliate.id, affiliate.code);
    saveDb(db);
    return clone(affiliate) as T;
  }
  const adminAffiliate = path.match(/^\/admin\/affiliates\/([^/]+)$/);
  if (adminAffiliate && method === 'DELETE') {
    const index = db.affiliates.findIndex((item) => item.id === adminAffiliate[1]);
    if (index < 0) fail('Affiliate not found.', 404);
    const hasHistory =
      db.referrals.some((item) => item.affiliateId === adminAffiliate[1]) ||
      db.payouts.some((item) => item.affiliateId === adminAffiliate[1]);
    if (hasHistory) fail('This affiliate has commissions, payouts or orders on record. Suspend the account instead.', 409);
    db.affiliates.splice(index, 1);
    saveDb(db);
    return { deleted: true } as T;
  }
  const affiliateReferrals = path.match(/^\/admin\/affiliates\/([^/]+)\/referrals$/);
  if (affiliateReferrals && method === 'GET') {
    const items = db.referrals.filter((item) => item.affiliateId === affiliateReferrals[1]);
    return paginate(items.map(clone), params) as T;
  }

  if (path === '/admin/payouts' && method === 'GET') {
    const items = db.payouts
      .filter((item) => !params.status || item.status === params.status)
      .filter((item) => matches(item.affiliateName, params.search) || matches(item.id, params.search))
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    return paginate(items.map(clone), params) as T;
  }
  const adminPayout = path.match(/^\/admin\/payouts\/([^/]+)$/);
  if (adminPayout && method === 'PATCH') {
    const payout = db.payouts.find((item) => item.id === adminPayout[1]);
    if (!payout) fail('Payout not found.', 404);
    const next = body?.status;
    if (!['pending', 'approved', 'rejected', 'paid'].includes(next)) fail('Invalid payout status.', 400);
    const previous = payout.status;
    payout.status = next;
    payout.notes = body?.notes !== undefined ? String(body.notes) : payout.notes;
    if (next === 'paid' && previous !== 'paid') {
      payout.processedAt = new Date().toISOString();
      const affiliate = db.affiliates.find((item) => item.id === payout.affiliateId);
      if (affiliate) {
        adjustEarnings(db, affiliate.id, 'approved', -payout.amount);
        adjustEarnings(db, affiliate.id, 'paid', payout.amount);
      }
    }
    addLog(db, `payout.${next}`, 'Payout', payout.id, payout.notes || payout.affiliateName);
    saveDb(db);
    return clone(payout) as T;
  }

  if (path === '/admin/settings' && method === 'GET') return clone(db.settings) as T;
  if (path === '/admin/settings' && method === 'PUT') {
    Object.assign(db.settings, body);
    addLog(db, 'settings.updated', 'Settings', undefined, 'Platform settings updated');
    saveDb(db);
    return clone(db.settings) as T;
  }

  if (path === '/admin/audit-logs' && method === 'GET') {
    const items = db.auditLogs
      .filter((log) => !params.search || matches(log.action, params.search) || matches(log.actor, params.search) || matches(log.entity, params.search))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return paginate(items.map(clone), params) as T;
  }

  if (path === '/admin/demo/reset' && method === 'POST') {
    const fresh = seedDatabase();
    localStorage.setItem(DB_KEY, JSON.stringify(fresh));
    return { success: true } as T;
  }

  fail(`No mock handler for ${method} ${path}`, 404);
}

export type { Enrollment };
