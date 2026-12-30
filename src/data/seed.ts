/**
 * Seed data for the offline demo. Everything here is copied into localStorage on
 * first load, so admin edits survive a refresh until "Reset demo data" is used.
 */
import type {
  AffiliateProfile,
  AuditLog,
  Course,
  Enrollment,
  Lesson,
  Order,
  Package,
  Payout,
  Referral,
  Settings,
  User,
  AdminRole, CommunityLink, Faq, KycDetail,
  Review,
  TeamMember,
  AdminProduct,
  ProductCategory,
  AdminProductReview,
  Lead,
  ShopOrder,
} from '@/types';

const now = Date.now();
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
const monthsAgo = (months: number) => new Date(now - months * 30 * 86_400_000).toISOString();

/** Seed lessons may omit defaults (isFree, sortOrder) which makeCourse fills in. */
type LessonSeed = Partial<Lesson> & Pick<Lesson, 'title' | 'description' | 'videoUrl' | 'durationSeconds'>;

function makeCourse(
  id: string,
  slug: string,
  title: string,
  description: string,
  category: string,
  level: Course['level'],
  instructor: string,
  sortOrder: number,
  lessonSeeds: LessonSeed[],
  status: CourseStatus = 'published',
): Course {
  return {
    id,
    slug,
    title,
    description,
    category,
    level,
    instructor,
    status,
    sortOrder,
    lessons: lessonSeeds.map((lesson, index) => ({
      ...lesson,
      id: lesson.id || `${id}-l${index + 1}`,
      courseId: id,
      sortOrder: lesson.sortOrder ?? index + 1,
      isFree: lesson.isFree ?? index === 0,
    })),
    createdAt: monthsAgo(8),
    updatedAt: daysAgo(3),
  };
}

type CourseStatus = Course['status'];

const video = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export const seedCourses: Course[] = [
  makeCourse(
    'c_web',
    'web-development-foundations',
    'Web Development Foundations',
    'Build a solid base in HTML, CSS and modern JavaScript. Learn by shipping small, real projects.',
    'Development',
    'beginner',
    'Maria Chen',
    1,
    [
      { id: 'c_web_l1', title: 'How the web works', description: 'Requests, responses, browsers and servers.', videoUrl: video('Ke90Tje7VS0'), durationSeconds: 480, isFree: true, sortOrder: 1 },
      { id: 'c_web_l2', title: 'Semantic HTML', description: 'Structure documents that are accessible and meaningful.', videoUrl: video('kekDKL6jf6I'), durationSeconds: 720, sortOrder: 2 },
      { id: 'c_web_l3', title: 'Modern CSS layout', description: 'Flexbox and Grid with practical examples.', videoUrl: video('9ZPj7op9s2o'), durationSeconds: 900, sortOrder: 3 },
      { id: 'c_web_l4', title: 'JavaScript essentials', description: 'Variables, functions, arrays and the DOM.', videoUrl: video('W6NZfCO5SIk'), durationSeconds: 1080, sortOrder: 4 },
      { id: 'c_web_l5', title: 'Your first project', description: 'Put everything together in a responsive landing page.', videoUrl: video('nu_poC-t8MA'), durationSeconds: 1260, sortOrder: 5 },
    ],
  ),
  makeCourse(
    'c_react',
    'react-from-scratch',
    'React From Scratch',
    'Understand components, state, effects and data fetching by building a complete product dashboard.',
    'Development',
    'intermediate',
    'Daniel Okafor',
    2,
    [
      { id: 'c_react_l1', title: 'Why React?', description: 'The component mental model in ten minutes.', videoUrl: video('Ke90Tje7VS0'), durationSeconds: 600, isFree: true, sortOrder: 1 },
      { id: 'c_react_l2', title: 'Components and props', description: 'Compose small pieces into bigger interfaces.', videoUrl: video('Tn6-PIqc4UM'), durationSeconds: 840, sortOrder: 2 },
      { id: 'c_react_l3', title: 'State and events', description: 'Make interfaces respond to the user.', videoUrl: video('8aGhZQkoFbQ'), durationSeconds: 960, sortOrder: 3 },
      { id: 'c_react_l4', title: 'Effects and data', description: 'Fetch, cache and clean up correctly.', videoUrl: video('0zG4TQh5l7Q'), durationSeconds: 1020, sortOrder: 4 },
      { id: 'c_react_l5', title: 'Shipping the dashboard', description: 'Polish, error states and deployment.', videoUrl: video('MkZb2A7oCvw'), durationSeconds: 1140, sortOrder: 5 },
    ],
  ),
  makeCourse(
    'c_api',
    'apis-and-data',
    'APIs & Data for Developers',
    'Design and consume REST APIs, handle authentication and work with reliable loading and error states.',
    'Development',
    'intermediate',
    'Priya Nair',
    3,
    [
      { id: 'c_api_l1', title: 'REST basics', description: 'Resources, verbs and status codes.', videoUrl: video('7YvZYZeITc8'), durationSeconds: 540, isFree: true, sortOrder: 1 },
      { id: 'c_api_l2', title: 'Authentication with JWT', description: 'Access tokens, refresh tokens and safe storage.', videoUrl: video('l7s0-d7_GSQ'), durationSeconds: 780, sortOrder: 2 },
      { id: 'c_api_l3', title: 'Loading and error states', description: 'Interfaces that never leave users guessing.', videoUrl: video('Rj0mCu_X9gk'), durationSeconds: 660, sortOrder: 3 },
      { id: 'c_api_l4', title: 'Testing your client', description: 'Mock servers and predictable tests.', videoUrl: video('A2n8wGq6T5Y'), durationSeconds: 900, sortOrder: 4 },
    ],
  ),
  makeCourse(
    'c_ui',
    'ui-design-essentials',
    'UI Design Essentials',
    'Create clear, consistent interfaces with typography, spacing, colour and reusable components.',
    'Design',
    'beginner',
    'Aisha Bello',
    4,
    [
      { id: 'c_ui_l1', title: 'Design thinking', description: 'Start with the user problem, not the screen.', videoUrl: video('ZbBv86ySoRE'), durationSeconds: 420, isFree: true, sortOrder: 1 },
      { id: 'c_ui_l2', title: 'Type and hierarchy', description: 'Make meaning obvious at a glance.', videoUrl: video('1ZWD8SjBPSs'), durationSeconds: 660, sortOrder: 2 },
      { id: 'c_ui_l3', title: 'Colour and accessibility', description: 'Contrast, dark mode and one good accent.', videoUrl: video('Oq7TtDLWzZk'), durationSeconds: 720, sortOrder: 3 },
      { id: 'c_ui_l4', title: 'Component systems', description: 'Buttons, cards, tables and states that scale.', videoUrl: video('x1T3p1yG2k4'), durationSeconds: 900, sortOrder: 4 },
    ],
  ),
  makeCourse(
    'c_data',
    'data-analytics-practical',
    'Practical Data Analytics',
    'Go from raw spreadsheets to decisions with cleaning, formulas, charts and clear reporting.',
    'Data',
    'beginner',
    'Grace Kim',
    5,
    [
      { id: 'c_data_l1', title: 'Ask better questions', description: 'Frame the decision before opening the file.', videoUrl: video('dQw4w9WgXcQ'), durationSeconds: 480, isFree: true, sortOrder: 1 },
      { id: 'c_data_l2', title: 'Cleaning messy data', description: 'Types, duplicates and missing values.', videoUrl: video('VzV6-mArJ_k'), durationSeconds: 780, sortOrder: 2 },
      { id: 'c_data_l3', title: 'Charts that communicate', description: 'Pick the right visual for the story.', videoUrl: video('HyF6fbtZrt0'), durationSeconds: 840, sortOrder: 3 },
      { id: 'c_data_l4', title: 'The one-page report', description: 'Insight, evidence, recommendation.', videoUrl: video('k4m3-4Wcrf0'), durationSeconds: 720, sortOrder: 4 },
    ],
  ),
  makeCourse(
    'c_career',
    'career-brand-and-interviews',
    'Career Brand & Interviews',
    'Position your experience, build a portfolio story and practise interviews with confidence.',
    'Career',
    'beginner',
    'Sofia Alvarez',
    6,
    [
      { id: 'c_career_l1', title: 'Your career story', description: 'A simple framework for talking about your work.', videoUrl: video('p5C_2sZAnYU'), durationSeconds: 540, isFree: true, sortOrder: 1 },
      { id: 'c_career_l2', title: 'Portfolio that gets read', description: 'Case studies over galleries.', videoUrl: video('OxT3boF_FJw'), durationSeconds: 720, sortOrder: 2 },
      { id: 'c_career_l3', title: 'Interview practice', description: 'Structured answers and thoughtful questions.', videoUrl: video('Hnv3IxXvYA8'), durationSeconds: 840, sortOrder: 3 },
    ],
  ),
  makeCourse(
    'c_cloud',
    'cloud-deployment-basics',
    'Cloud Deployment Basics',
    'Ship a real application: environments, secrets, domains, monitoring and sane rollback plans.',
    'DevOps',
    'advanced',
    'Tom Becker',
    7,
    [
      { id: 'c_cloud_l1', title: 'Deployment mental model', description: 'Build, release, run.', videoUrl: video('I6CON2g3LWQ'), durationSeconds: 600, isFree: true, sortOrder: 1 },
      { id: 'c_cloud_l2', title: 'Environment variables', description: 'Configuration without leaking secrets.', videoUrl: video('iU8qnv0q5xU'), durationSeconds: 780, sortOrder: 2 },
      { id: 'c_cloud_l3', title: 'Monitoring and logs', description: 'Know when something is broken.', videoUrl: video('W4u5s9Gv0QY'), durationSeconds: 900, sortOrder: 3 },
      { id: 'c_cloud_l4', title: 'Rollbacks', description: 'Make deploys boring.', videoUrl: video('lYy5y2QXfDk'), durationSeconds: 660, sortOrder: 4 },
    ],
  ),
  makeCourse(
    'c_writing',
    'writing-for-the-web',
    'Writing for the Web',
    'Write clear product copy, documentation and emails that people actually finish reading.',
    'Writing',
    'beginner',
    'Nora Ellis',
    8,
    [
      { id: 'c_writing_l1', title: 'Write for scanning', description: 'Headings, short paragraphs and front-loaded value.', videoUrl: video('5Y7d1Fnk_5c'), durationSeconds: 420, isFree: true, sortOrder: 1 },
      { id: 'c_writing_l2', title: 'Product copy', description: 'Benefits first, features second.', videoUrl: video('pJ7UuVc9Fpo'), durationSeconds: 660, sortOrder: 2 },
      { id: 'c_writing_l3', title: 'Documentation people use', description: 'Tasks, examples and searchability.', videoUrl: video('0Gz-2dZCz7Q'), durationSeconds: 780, sortOrder: 3 },
    ],
  ),
];

const draftCourse = makeCourse(
  'c_graphql',
  'graphql-deep-dive',
  'GraphQL Deep Dive',
  'Schemas, resolvers, caching and when GraphQL is (and is not) the right choice.',
  'Development',
  'advanced',
  'Priya Nair',
  9,
  [
    { id: 'c_graphql_l1', title: 'Schema basics', description: 'Types, queries and mutations.', videoUrl: '', durationSeconds: 600, sortOrder: 1 },
    { id: 'c_graphql_l2', title: 'Resolvers', description: 'Where the data actually comes from.', videoUrl: '', durationSeconds: 720, sortOrder: 2 },
  ],
  'draft',
);

export const seedAllCourses: Course[] = [...seedCourses, draftCourse];

function makePackage(
  id: string,
  slug: string,
  name: string,
  description: string,
  price: number,
  commissionPercent: number,
  courseIds: string[],
  sortOrder: number,
  featured: boolean,
  status: Package['status'] = 'active',
): Package {
  return {
    id,
    slug,
    name,
    description,
    price,
    currency: 'USD',
    commissionPercent,
    networkMarketing: false,
    teamCommissionPercent: 0,
    courseIds,
    courses: courseIds
      .map((courseId) => seedAllCourses.find((course) => course.id === courseId))
      .filter((course): course is Course => Boolean(course)),
    status,
    featured,
    sortOrder,
    createdAt: monthsAgo(6),
    updatedAt: daysAgo(5),
  };
}

export const seedPackages: Package[] = [
  makePackage('p_starter', 'starter-foundations', 'Starter Foundations', 'Four approachable courses to build a practical base in web, design, data and career skills.', 49, 10, ['c_web', 'c_ui', 'c_data', 'c_career'], 1, true),
  makePackage('p_career', 'career-accelerator', 'Career Accelerator', 'Everything in Foundations plus React, APIs and the interview preparation you need to land the role.', 149, 20, ['c_web', 'c_ui', 'c_data', 'c_career', 'c_react', 'c_api', 'c_writing'], 2, true),
  makePackage('p_fullstack', 'full-stack-pro', 'Full Stack Pro', 'The complete library: development, cloud deployment, analytics and communication for serious builders.', 299, 25, seedAllCourses.map((course) => course.id), 3, false),
  makePackage('p_design', 'design-and-growth', 'Design & Growth', 'Design, write and communicate with confidence. Ideal for founders, marketers and product teams.', 199, 15, ['c_ui', 'c_writing', 'c_data', 'c_career'], 4, false),
  makePackage('p_legacy', 'legacy-bootcamp', 'Legacy Bootcamp', 'An older bundle kept for historical orders. No longer available for purchase.', 99, 10, ['c_web', 'c_career'], 5, false, 'inactive'),
];

export const seedUsers: User[] = [
  { id: 'u_admin', name: 'Alex Morgan', email: 'admin@skilltree.com', roles: ['admin', 'affiliate', 'student'], status: 'active', emailVerified: true, createdAt: monthsAgo(12) },
  { id: 'u_affiliate', name: 'Jordan Lee', email: 'affiliate@skilltree.com', roles: ['student', 'affiliate'], status: 'active', emailVerified: true, createdAt: monthsAgo(9), affiliateCode: 'JORDAN20' },
  { id: 'u_student', name: 'Sam Rivera', email: 'student@skilltree.com', roles: ['student'], status: 'active', emailVerified: true, createdAt: monthsAgo(4) },
  { id: 'u_affiliate2', name: 'Taylor Brooks', email: 'taylor@skilltree.com', roles: ['student', 'affiliate'], status: 'active', emailVerified: true, createdAt: monthsAgo(6), affiliateCode: 'TAYLOR15' },
  { id: 'u_student2', name: 'Casey Nguyen', email: 'casey@skilltree.com', roles: ['student'], status: 'active', emailVerified: true, createdAt: monthsAgo(2) },
  { id: 'u_pending', name: 'Morgan Reed', email: 'morgan@skilltree.com', roles: ['student'], status: 'pending', emailVerified: false, createdAt: daysAgo(3) },
];

export const seedPasswords: Record<string, string> = {
  'admin@skilltree.com': 'password123',
  'affiliate@skilltree.com': 'password123',
  'student@skilltree.com': 'password123',
  'taylor@skilltree.com': 'password123',
  'casey@skilltree.com': 'password123',
  'morgan@skilltree.com': 'password123',
};

export const seedAffiliates: AffiliateProfile[] = [
  { id: 'a_jordan', userId: 'u_affiliate', code: 'JORDAN20', status: 'approved', clicks: 1842, joinedAt: monthsAgo(9), user: { id: 'u_affiliate', name: 'Jordan Lee', email: 'affiliate@skilltree.com', status: 'active' }, earnings: { pending: 148, approved: 296, paid: 920, total: 1364 }, referralsCount: 18, totalSales: 0, rank: null, nextRank: null, rankProgress: 0, amountToNextRank: 0 },
  { id: 'a_taylor', userId: 'u_affiliate2', code: 'TAYLOR15', status: 'approved', clicks: 936, joinedAt: monthsAgo(6), user: { id: 'u_affiliate2', name: 'Taylor Brooks', email: 'taylor@skilltree.com', status: 'active' }, earnings: { pending: 74, approved: 148, paid: 410, total: 632 }, referralsCount: 9, totalSales: 0, rank: null, nextRank: null, rankProgress: 0, amountToNextRank: 0 },
  { id: 'a_admin', userId: 'u_admin', code: 'ALEX10', status: 'approved', clicks: 210, joinedAt: monthsAgo(12), user: { id: 'u_admin', name: 'Alex Morgan', email: 'admin@skilltree.com', status: 'active' }, earnings: { pending: 0, approved: 0, paid: 0, total: 0 }, referralsCount: 0, totalSales: 0, rank: null, nextRank: null, rankProgress: 0, amountToNextRank: 0 },
];

const orderSeeds: Array<[string, string, string, number, number, Order['status'], Order['paymentMethod'], string, string]> = [
  ['o_1001', 'u_student', 'p_career', 149, 20, 'paid', 'gateway', 'JORDAN20', daysAgo(2)],
  ['o_1002', 'u_student2', 'p_starter', 49, 10, 'approved', 'bank_transfer', 'TAYLOR15', daysAgo(4)],
  ['o_1003', 'u_student2', 'p_fullstack', 299, 25, 'paid', 'gateway', 'JORDAN20', daysAgo(9)],
  ['o_1004', 'u_student', 'p_design', 199, 15, 'pending', 'bank_transfer', 'TAYLOR15', daysAgo(1)],
  ['o_1005', 'u_student', 'p_starter', 49, 10, 'refunded', 'gateway', '', daysAgo(18)],
  ['o_1006', 'u_student2', 'p_career', 149, 20, 'paid', 'gateway', 'JORDAN20', daysAgo(24)],
  ['o_1007', 'u_student', 'p_fullstack', 299, 25, 'paid', 'gateway', '', daysAgo(36)],
  ['o_1008', 'u_student2', 'p_starter', 49, 10, 'rejected', 'bank_transfer', 'TAYLOR15', daysAgo(40)],
  ['o_1009', 'u_student', 'p_design', 199, 15, 'paid', 'gateway', 'JORDAN20', daysAgo(52)],
  ['o_1010', 'u_student2', 'p_career', 149, 20, 'paid', 'gateway', 'JORDAN20', daysAgo(64)],
  ['o_1011', 'u_student', 'p_starter', 49, 10, 'paid', 'gateway', '', daysAgo(78)],
  ['o_1012', 'u_student2', 'p_fullstack', 299, 25, 'approved', 'bank_transfer', 'TAYLOR15', daysAgo(91)],
];

export const seedOrders: Order[] = orderSeeds.map(([id, userId, packageId, amount, commissionPercent, status, paymentMethod, code, createdAt], index) => {
  const pkg = seedPackages.find((item) => item.id === packageId)!;
  const affiliate = seedAffiliates.find((item) => item.code === code);
  return {
    id,
    number: `SOF-${1001 + index}`,
    userId,
    packageId,
    packageName: pkg.name,
    amount,
    currency: 'USD',
    commissionAmount: affiliate ? Number(((amount * commissionPercent) / 100).toFixed(2)) : 0,
    affiliateId: affiliate?.id,
    affiliateCode: affiliate?.code || undefined,
    status,
    paymentMethod,
    paymentReference: paymentMethod === 'gateway' ? `txn_${id}` : undefined,
    proofUrl: paymentMethod === 'bank_transfer' ? `/uploads/proof-${id}.jpg` : undefined,
    notes: paymentMethod === 'bank_transfer' ? 'Bank transfer submitted, awaiting confirmation.' : undefined,
    createdAt,
    updatedAt: createdAt,
  };
});

export const seedReferrals: Referral[] = seedOrders
  .filter((order) => order.affiliateId)
  .map((order, index) => ({
    id: `r_${index + 1}`,
    affiliateId: order.affiliateId!,
    orderId: order.id,
    code: order.affiliateCode!,
    date: order.createdAt,
    packageName: order.packageName,
    orderAmount: order.amount,
    commission: order.commissionAmount,
    status: order.status === 'refunded' || order.status === 'rejected' ? 'refunded' : order.status === 'paid' ? 'paid' : 'approved',
    currency: order.currency,
  }));

export const seedPayouts: Payout[] = [
  { id: 'po_1', affiliateId: 'a_jordan', affiliateName: 'Jordan Lee', amount: 320, currency: 'USD', status: 'paid', method: 'Bank transfer', accountDetails: 'Bank •••• 4412', requestedAt: daysAgo(58), processedAt: daysAgo(52), notes: 'Paid in monthly batch.' },
  { id: 'po_2', affiliateId: 'a_jordan', affiliateName: 'Jordan Lee', amount: 480, currency: 'USD', status: 'approved', method: 'PayPal', accountDetails: 'jordan@example.com', requestedAt: daysAgo(21), notes: 'Approved, scheduled for next run.' },
  { id: 'po_3', affiliateId: 'a_taylor', affiliateName: 'Taylor Brooks', amount: 210, currency: 'USD', status: 'pending', method: 'Bank transfer', accountDetails: 'Bank •••• 9081', requestedAt: daysAgo(6) },
  { id: 'po_4', affiliateId: 'a_taylor', affiliateName: 'Taylor Brooks', amount: 150, currency: 'USD', status: 'rejected', method: 'PayPal', accountDetails: 'taylor@example.com', requestedAt: daysAgo(72), processedAt: daysAgo(70), notes: 'Account details did not match the profile.' },
];

export const seedEnrollments: Enrollment[] = [
  { id: 'e_1', userId: 'u_student', courseId: 'c_web', courseTitle: 'Web Development Foundations', progressPercent: 60, completedLessons: ['c_web_l1', 'c_web_l2', 'c_web_l3'], lastLessonId: 'c_web_l3', enrolledAt: daysAgo(30) },
  { id: 'e_2', userId: 'u_student', courseId: 'c_react', courseTitle: 'React From Scratch', progressPercent: 20, completedLessons: ['c_react_l1'], lastLessonId: 'c_react_l1', enrolledAt: daysAgo(12) },
  { id: 'e_3', userId: 'u_student2', courseId: 'c_web', courseTitle: 'Web Development Foundations', progressPercent: 100, completedLessons: ['c_web_l1', 'c_web_l2', 'c_web_l3', 'c_web_l4', 'c_web_l5'], enrolledAt: daysAgo(80) },
];

export const seedSettings: Settings = {
  defaultCommissionPercent: 15,
  refundWindowDays: 14,
  minimumPayout: 100,
  deliveryFee: 200,
  currency: 'USD',
  supportEmail: 'support@skillstree.online',
  paymentMethods: [
    { id: 'pm_jazzcash', name: 'JazzCash', type: 'jazzcash', enabled: true, description: 'Send to our JazzCash wallet, then submit the transaction ID and screenshot.' },
    { id: 'pm_easypaisa', name: 'EasyPaisa', type: 'easypaisa', enabled: true, description: 'Send to our EasyPaisa wallet, then submit the transaction ID and screenshot.' },
    { id: 'pm_bank', name: 'Bank account', type: 'bank_transfer', enabled: true, description: 'Transfer to our bank account, then upload the deposit slip or screenshot.' },
  ],
};

export const seedAuditLogs: AuditLog[] = [
  { id: 'log_1', actor: 'Alex Morgan', action: 'package.updated', entity: 'Package', entityId: 'p_career', details: 'Price changed to $149', timestamp: daysAgo(5) },
  { id: 'log_2', actor: 'Alex Morgan', action: 'order.approved', entity: 'Order', entityId: 'o_1002', details: 'Bank transfer proof verified', timestamp: daysAgo(4) },
  { id: 'log_3', actor: 'Alex Morgan', action: 'affiliate.approved', entity: 'Affiliate', entityId: 'a_taylor', details: 'Affiliate account approved', timestamp: daysAgo(30) },
  { id: 'log_4', actor: 'Alex Morgan', action: 'payout.paid', entity: 'Payout', entityId: 'po_1', details: 'Marked as paid', timestamp: daysAgo(52) },
  { id: 'log_5', actor: 'Alex Morgan', action: 'settings.updated', entity: 'Settings', details: 'Minimum payout set to $100', timestamp: daysAgo(15) },
  { id: 'log_6', actor: 'Alex Morgan', action: 'order.refunded', entity: 'Order', entityId: 'o_1005', details: 'Refund requested by customer', timestamp: daysAgo(18) },
];

/** Starting marketing content; admins can edit it from the admin panel. */
export const seedReviews = [
  {
    "id": "rev_1",
    "name": "Hira S.",
    "detail": "Digital Marketing Basics",
    "quote": "I finally finished a course instead of collecting bookmarks. The package structure kept me moving from one lesson to the next.",
    "rating": 5,
    "sortOrder": 1,
    "isActive": true
  },
  {
    "id": "rev_2",
    "name": "Ali R.",
    "detail": "Affiliate partner",
    "quote": "The affiliate side is refreshingly simple: share a package, earn on real sales and skip the team-building pressure.",
    "rating": 5,
    "sortOrder": 2,
    "isActive": true
  },
  {
    "id": "rev_3",
    "name": "Fatima N.",
    "detail": "Freelancing Essentials",
    "quote": "Paying with JazzCash took a minute, and the lessons unlocked after approval. Clear and straightforward from start to finish.",
    "rating": 5,
    "sortOrder": 3,
    "isActive": true
  },
  {
    "id": "rev_4",
    "name": "Hamza T.",
    "detail": "Video Editing Starter",
    "quote": "Short lessons, practical tasks and no fluff. I used the editing checklist on my first client project the same week.",
    "rating": 5,
    "sortOrder": 4,
    "isActive": true
  },
  {
    "id": "rev_5",
    "name": "Zainab M.",
    "detail": "Basic Bundle",
    "quote": "The free previews helped me choose the right bundle before spending anything. More platforms should work this way.",
    "rating": 5,
    "sortOrder": 5,
    "isActive": true
  },
  {
    "id": "rev_6",
    "name": "Umar K.",
    "detail": "Design & Growth",
    "quote": "Support replied with actual answers instead of canned responses, and the refund policy was easy to understand.",
    "rating": 5,
    "sortOrder": 6,
    "isActive": true
  }
];

export const seedTeam = [
  {
    "id": "tm_1",
    "name": "Ayesha Khan",
    "role": "Digital Marketing Lead",
    "bio": "Turns campaigns into repeatable playbooks learners can run for their own projects.",
    "tags": [
      "SEO",
      "Paid social"
    ],
    "sortOrder": 1,
    "isActive": true
  },
  {
    "id": "tm_2",
    "name": "Bilal Ahmed",
    "role": "Freelancing & Growth Mentor",
    "bio": "Helps learners package their first service and find their first paying client.",
    "tags": [
      "Upwork",
      "Positioning"
    ],
    "sortOrder": 2,
    "isActive": true
  },
  {
    "id": "tm_3",
    "name": "Sana Malik",
    "role": "Video Editing Coach",
    "bio": "Teaches story-first editing for short-form video that holds attention.",
    "tags": [
      "Premiere Pro",
      "Short-form"
    ],
    "sortOrder": 3,
    "isActive": true
  },
  {
    "id": "tm_4",
    "name": "Usman Raza",
    "role": "Web & Product Trainer",
    "bio": "Builds practical web projects with learners instead of teaching theory in isolation.",
    "tags": [
      "React",
      "Product"
    ],
    "sortOrder": 4,
    "isActive": true
  }
];

export const seedFaqs = [
  {
    "id": "faq_1",
    "question": "How do I get access to the courses?",
    "answer": "Choose a package, complete checkout and the courses included in that package appear in your student dashboard. You can start the first free preview lesson on any course page before you buy.",
    "sortOrder": 1,
    "isActive": true
  },
  {
    "id": "faq_2",
    "question": "Can I preview a lesson before purchasing?",
    "answer": "Yes. Lessons marked “Free preview” can be watched directly on the course page. The remaining lessons unlock after your purchase is approved.",
    "sortOrder": 2,
    "isActive": true
  },
  {
    "id": "faq_3",
    "question": "How does the affiliate commission work?",
    "answer": "It is a single-level programme: you earn a commission only when someone buys a package through your referral link. You never earn anything for signing people up or recruiting other affiliates. Each package has its own commission rate, shown on its detail page.",
    "sortOrder": 3,
    "isActive": true
  },
  {
    "id": "faq_4",
    "question": "What if a course is not right for me?",
    "answer": "We want learning to feel low-risk. Review our refund policy for the current refund window and how to submit a request; the policy page always reflects the admin-configurable setting.",
    "sortOrder": 4,
    "isActive": true
  }
];

export const seedCommunity = (
  [
    ['whatsapp', 'WhatsApp Channel'],
    ['whatsapp', 'WhatsApp Community'],
    ['youtube', 'YouTube'],
    ['tiktok', 'TikTok'],
    ['instagram', 'Instagram'],
  ] as const
).map(([platform, label], index) => ({
  id: `community_${index + 1}`,
  platform,
  label,
  url: '',
  sortOrder: index + 1,
  isActive: true,
}));

export function seedDatabase() {
  return {
    users: structuredClone(seedUsers),
    passwords: { ...seedPasswords },
    affiliates: structuredClone(seedAffiliates),
    courses: structuredClone(seedAllCourses),
    packages: structuredClone(seedPackages),
    orders: structuredClone(seedOrders),
    referrals: structuredClone(seedReferrals),
    payouts: structuredClone(seedPayouts),
    enrollments: structuredClone(seedEnrollments),
    settings: structuredClone(seedSettings),
    auditLogs: structuredClone(seedAuditLogs),
    reviews: structuredClone(seedReviews) as Review[],
    team: structuredClone(seedTeam) as TeamMember[],
    faqs: structuredClone(seedFaqs) as Faq[],
    community: structuredClone(seedCommunity) as CommunityLink[],
    products: [] as AdminProduct[],
    productCategories: [] as ProductCategory[],
    shopOrders: [] as Array<ShopOrder & { receipt: string }>,
    productReviews: [] as Array<AdminProductReview & { productId: string }>,
    shopReturnPolicy: { html: '', updatedAt: null as string | null },
    leads: [] as Lead[],
    kyc: [] as KycDetail[],
    adminRoles: [] as AdminRole[],
    /** Administrator id to role id; administrators without an entry are super admins. */
    staffRoles: {} as Record<string, string>,
  };
}

export type MockDatabase = ReturnType<typeof seedDatabase>;
