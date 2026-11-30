export type UserRole = 'FREE' | 'VIP' | 'ADMIN';

export interface SafeUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  role: UserRole;
  effectiveRole: UserRole;
  vipActive: boolean;
  vipExpiresAt: string | null;
  vipPlanName: string | null;
  createdAt: string;
}

export interface TagCount {
  name: string;
  count: number;
}

export interface BlogPostSummary {
  id: string;
  slug: string;
  legacyPath: string;
  title: string;
  excerpt: string;
  contentType: 'resource' | 'standard' | 'product' | 'software' | string;
  content: Record<string, unknown>;
  featuredImage: string;
  thumbWidth: number | null;
  thumbHeight: number | null;
  authorName: string;
  accessBadge: 'Free' | 'Premium' | 'Product';
  tags: string[];
  resourceId: string | null;
  publishedAt: string;
  updatedAt: string;
}

export interface SearchIndexItem {
  id: string;
  title: string;
  url: string;
  image: string;
  badge: string;
  tags: string[];
}

export interface ResourceItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  fileSize: string;
  fileFormat: string;
  accessLevel: 'FREE' | 'VIP';
  downloadCount: number;
  categorySlug: string | null;
  categoryName: string;
  hasDriveFile: boolean;
  canDownload: boolean;
  postPath: string | null;
  createdAt: string;
}

export interface ResourceCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  resource_count: number;
}

export interface CommentItem {
  id: string;
  postId: string;
  parentId: string | null;
  userId: string | null;
  authorName: string;
  authorAvatar: string;
  isAdminAuthor: boolean;
  body: string;
  createdAt: string;
}

export interface VipPlan {
  id: string;
  slug: string;
  name: string;
  description: string;
  priceVnd: number;
  originalPriceVnd: number | null;
  durationDays: number;
  badge: string;
  features: string[];
  sortOrder: number;
}

export interface TransactionItem {
  id: string;
  order_code: string;
  plan_id: string;
  plan_name?: string;
  duration_days?: number;
  amount_vnd: number;
  currency: string;
  status: 'Pending' | 'Success' | 'Failed' | 'Expired';
  payment_provider: string;
  provider_tx_id?: string | null;
  created_at: string;
  paid_at?: string | null;
  expires_at?: string | null;
  user_email?: string;
  user_name?: string;
}

export interface SessionItem {
  id: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  isCurrent: boolean;
}

export interface DownloadHistoryItem {
  id: string;
  resource_id: string;
  resource_title: string;
  access_level: 'FREE' | 'VIP';
  file_format: string;
  file_size: string;
  status: string;
  created_at: string;
}
