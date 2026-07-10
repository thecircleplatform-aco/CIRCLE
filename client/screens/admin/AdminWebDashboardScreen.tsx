import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type DimensionValue,
  type ImageStyle,
} from 'react-native';
import {
  Activity,
  Bot,
  Circle,
  ClipboardList,
  Clock3,
  FileText,
  Flag,
  Ghost,
  Globe,
  Gauge,
  Headphones,
  LayoutGrid,
  LogOut,
  Monitor,
  MoreHorizontal,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  TriangleAlert,
  Upload,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AdminCircleCatalogPanel from '../../components/admin/AdminCircleCatalogPanel';
import AdminMartPanel from '../../components/admin/AdminMartPanel';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { isAdminSkipAuthPreview } from '../../lib/adminWebOrigin';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { ensureSession } from '../../lib/circleSession';
import { markAdminBootPhase } from '../../lib/web/adminLoadingShell';
import {
  bindCircleAdmin,
  createAdminUserFromDashboard,
  createAdminCircle,
  deleteAdminCircle,
  fetchAdminAuditLogs,
  fetchAdminCircles,
  fetchAdminFunnel,
  fetchAdminMe,
  fetchAdminLiveStatus,
  fetchAdminModerationReports,
  fetchAdminOverview,
  fetchAdminUserDropsStats,
  fetchAdminUserStorageUsage,
  fetchAdminUsers,
  fetchAdminUsersInsights,
  fetchAdminSupportQueue,
  postAdminUserFlag,
  deleteAdminUserFlag,
  fetchCircleAdminCandidates,
  fetchCircleAdmins,
  fetchDropsAiReviewQueue,
  fetchDropsAnalytics,
  fetchDropsModerationQueue,
  postAdminModerationReportAction,
  postAdminRoleUpdate,
  postAdminUserAction,
  postAdminUserPostingMute,
  postAdminUserWarn,
  postDropModerationUpdate,
  postDropsAiReviewResolve,
  fetchAdminDownloadLinks,
  fetchAdminCmsBlogPosts,
  fetchAdminPricingPlans,
  unbindCircleAdmin,
  updateAdminCircle,
  type AiReviewItem,
  type AuditLogItem,
  type CircleAdminRow,
  type CircleAdminCandidate,
  type CircleBoundAdmin,
  type AdminUserDropsStats,
  type AdminUserStorageUsage,
  type AdminUsersInsights,
  type AdminSupportQueueItem,
  type AdminDownloadLink,
  type AdminCmsBlogPost,
  type AdminLiveStatusAnalytics,
  type AdminMaintenanceConfig,
  type AdminMe,
  type AdminPricingPlan,
  type AdminSystemHealthSummary,
  type DashboardCounts,
  type DropAnalytics,
  type DropModerationItem,
  type FunnelMetrics,
  type ModerationReportItem,
  type UserAdminRow,
} from '../../lib/adminApi';
import { isAdminDesktopApp } from '../../lib/adminWebOrigin';
import { isAdminNativeBridgeAvailable } from '../../lib/adminNativeBridge';
import { pickWebImageFile, uploadWebImageFileToR2 } from '../../lib/cmsImageUpload';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import { countryFlagSourceFromStoredCountry } from '../../lib/countries';
import { DEFAULT_WEB_BLOG_CATEGORY, DEFAULT_WEB_DOWNLOAD_LINKS, DEFAULT_WEB_PRICING_PLANS } from './web/adminWebDefaults';
import AdminWebHubScreen from './web/AdminWebHubScreen';
import AdminWebAgentsScreen from './web/AdminWebAgentsScreen';
import AdminWebFaqScreen from './web/AdminWebFaqScreen';
import AdminWebPostEditorScreen from './web/AdminWebPostEditorScreen';
import AdminWebPostsListScreen from './web/AdminWebPostsListScreen';
import AdminWebPricingScreen from './web/AdminWebPricingScreen';
import AdminWebReleaseScreen from './web/AdminWebReleaseScreen';
import AdminWebTeamScreen from './web/AdminWebTeamScreen';
import AdminStudioPanel from './AdminStudioPanel';
import AdminOperationsPanel, { loadOperationsData } from './AdminOperationsPanel';
import AdminWorkstationPanel from './AdminWorkstationPanel';
import CircleAdminRegistryPanel from './CircleAdminRegistryPanel';

type Props = {
  darkMode?: boolean;
  onExit: () => void;
  routeTab?: AdminTab;
  routeCircleId?: string | null;
  routeUsersSection?:
    | 'dashboard'
    | 'create'
    | 'directory'
    | 'user'
    | 'banned'
    | 'paid'
    | 'free'
    | 'flagged'
    | 'help';
  routeUserId?: string | null;
  routeWebSection?: string;
  routeWebPostSlug?: string | null;
  onRouteTabChange?: (
    tab: AdminTab,
    circleId?: string | null,
    usersSection?:
      | 'dashboard'
      | 'create'
      | 'directory'
      | 'user'
      | 'banned'
      | 'paid'
      | 'free'
      | 'flagged'
      | 'help',
    userId?: string | null,
    webSection?: string,
    webPostSlug?: string | null
  ) => void;
};

type AdminTab =
  | 'dashboard'
  | 'studio'
  | 'reports'
  | 'users'
  | 'content'
  | 'mart'
  | 'circles'
  | 'web'
  | 'audit'
  | 'operations'
  | 'workstation';
type SortDir = 'asc' | 'desc';
type AdminSection = 'home' | 'studio' | 'app' | 'website' | 'control';
type AdminTabDef = { id: AdminTab; label: string; navLabel: string; Icon: typeof LayoutGrid };
type AdminSectionDef = { id: AdminSection; label: string; navLabel: string; Icon: typeof LayoutGrid };
type AdminTabDefWithSection = AdminTabDef & { section: AdminSection };
type UsersSection =
  | 'dashboard'
  | 'create'
  | 'directory'
  | 'user'
  | 'banned'
  | 'paid'
  | 'free'
  | 'flagged'
  | 'help';

type UsersNavSection = Exclude<UsersSection, 'user'>;

const ADMIN_SECTIONS: AdminSectionDef[] = [
  { id: 'home', label: 'Home', navLabel: 'Home', Icon: LayoutGrid },
  { id: 'studio', label: 'Studio', navLabel: 'Studio', Icon: Palette },
  { id: 'app', label: 'App', navLabel: 'App', Icon: Smartphone },
  { id: 'website', label: 'Website', navLabel: 'Site', Icon: Globe },
  { id: 'control', label: 'Control', navLabel: 'Control', Icon: ShieldCheck },
];

const MOBILE_BOTTOM_NAV: {
  slot: 'home' | 'studio' | 'app' | 'more';
  label: string;
  Icon: typeof LayoutGrid;
  sections: AdminSection[];
}[] = [
  { slot: 'home', label: 'Home', Icon: LayoutGrid, sections: ['home'] },
  { slot: 'studio', label: 'Studio', Icon: Palette, sections: ['studio'] },
  { slot: 'app', label: 'App', Icon: Smartphone, sections: ['app'] },
  { slot: 'more', label: 'More', Icon: MoreHorizontal, sections: ['website', 'control'] },
];

const USER_TREE_ITEMS: { id: UsersNavSection; label: string }[] = [
  { id: 'help', label: 'Help queue' },
  { id: 'directory', label: 'Directory' },
  { id: 'banned', label: 'Banned' },
  { id: 'paid', label: 'Paid' },
  { id: 'free', label: 'Free' },
  { id: 'flagged', label: 'Flagged' },
  { id: 'create', label: 'Create admin' },
];

const WEB_CMS_TREE_ITEMS: { id: string; label: string }[] = [
  { id: 'posts', label: 'Blog posts' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'faq', label: 'FAQ' },
  { id: 'team', label: 'Team' },
  { id: 'agents', label: 'AI agents' },
];

const ALL_TAB_DEFS: AdminTabDefWithSection[] = [
  { id: 'dashboard', section: 'home', label: 'Dashboard', navLabel: 'Home', Icon: LayoutGrid },
  { id: 'studio', section: 'studio', label: 'Studio hub', navLabel: 'Studio', Icon: Palette },
  { id: 'reports', section: 'app', label: 'Reports', navLabel: 'Reports', Icon: Flag },
  { id: 'users', section: 'app', label: 'Users', navLabel: 'Users', Icon: Users },
  { id: 'content', section: 'app', label: 'Content', navLabel: 'Content', Icon: FileText },
  { id: 'mart', section: 'app', label: 'Mart', navLabel: 'Mart', Icon: ShoppingBag },
  { id: 'circles', section: 'app', label: 'Circles', navLabel: 'Circles', Icon: Circle },
  { id: 'web', section: 'website', label: 'Website CMS', navLabel: 'Web', Icon: Globe },
  { id: 'operations', section: 'control', label: 'Operations', navLabel: 'Ops', Icon: Settings },
  { id: 'audit', section: 'control', label: 'Audit log', navLabel: 'Audit', Icon: ClipboardList },
  { id: 'workstation', section: 'control', label: 'Workstation', navLabel: 'PC', Icon: Monitor },
];

function sectionForTab(tab: AdminTab): AdminSection {
  return ALL_TAB_DEFS.find((t) => t.id === tab)?.section ?? 'home';
}

function defaultTabForSection(section: AdminSection, includeWorkstation: boolean): AdminTab {
  if (section === 'control' && !includeWorkstation) {
    const ops = ALL_TAB_DEFS.find((t) => t.section === 'control' && t.id !== 'workstation');
    return ops?.id ?? 'operations';
  }
  const hit = ALL_TAB_DEFS.find((t) => t.section === section && (t.id !== 'workstation' || includeWorkstation));
  return hit?.id ?? 'dashboard';
}

function tabsForSection(section: AdminSection, includeWorkstation: boolean): AdminTabDef[] {
  return ALL_TAB_DEFS.filter(
    (t) => t.section === section && (t.id !== 'workstation' || includeWorkstation)
  ).map(({ section: _s, ...rest }) => rest);
}

/** At this window width, a persistent left sidebar is shown; below it, use the header menu for a slide-out drawer. */
const ADMIN_SIDEBAR_BREAKPOINT = 860;

function fmt(ts: number | null | undefined): string {
  if (!ts) return '-';
  return new Date(Number(ts)).toLocaleString();
}

function fmtCompact(ts: number | null | undefined): string {
  if (!ts) return '-';
  const d = new Date(Number(ts));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function liveSpeedLabel(pct: number | undefined | null): string {
  if (pct == null || Number.isNaN(pct)) return '— vs prev window';
  if (pct > 0) return `+${pct.toFixed(1)}% vs prev window`;
  if (pct < 0) return `${pct.toFixed(1)}% vs prev window`;
  return '0% vs prev window';
}

function LiveSparkBars({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values, 0);
  return (
    <View style={{ height: 56, flexDirection: 'row', alignItems: 'flex-end', gap: 3, marginTop: 8 }}>
      {values.map((v, i) => {
        const h = Math.max(3, Math.round((v / max) * 48));
        return (
          <View
            key={`${i}-${h}-${v}`}
            style={{
              flex: 1,
              height: h,
              borderRadius: 4,
              backgroundColor: color,
              opacity: v > 0 ? 1 : 0.2,
            }}
          />
        );
      })}
    </View>
  );
}

function EmptyStateCard({
  title,
  subtitle,
  colors,
}: {
  title: string;
  subtitle: string;
  colors: { card: string; border: string; text: string; muted: string };
}) {
  return (
    <View style={[styles.stateCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.small, { color: colors.muted, marginTop: 4 }]}>{subtitle}</Text>
    </View>
  );
}

function LoadingStateCard({
  label,
  colors,
}: {
  label: string;
  colors: { card: string; border: string; text: string; accent: string };
}) {
  return (
    <View style={[styles.stateCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.inlineRow}>
        <ActivityIndicator size="small" color={colors.accent} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{label}</Text>
      </View>
    </View>
  );
}

type AdminSidebarColors = {
  card: string;
  cardSoft: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentStrong: string;
  danger: string;
};

/** Matches `/admin/web/{slug}` download routes in `App.js` */
const ADMIN_WEB_DOWNLOAD_SIDENAV: readonly { id: string; label: string; indent?: boolean }[] = [
  { id: 'release', label: 'All platforms' },
  { id: 'web', label: 'Web', indent: true },
  { id: 'ios', label: 'iOS', indent: true },
  { id: 'android', label: 'Android', indent: true },
  { id: 'windows', label: 'Windows', indent: true },
  { id: 'macos', label: 'macOS', indent: true },
  { id: 'apk', label: 'Direct APK', indent: true },
];

const ADMIN_WEB_DOWNLOAD_ROUTE_IDS = new Set(ADMIN_WEB_DOWNLOAD_SIDENAV.map((r) => r.id));

function adminSidebarExitLabel() {
  return isAdminDesktopApp() ? 'Sign out' : 'Exit to app';
}

function adminDeniedExitLabel() {
  return isAdminDesktopApp() ? 'Sign out' : 'Return to app';
}

function adminHeaderExitLabel() {
  return isAdminDesktopApp() ? 'Sign out' : 'Exit';
}

function supportCountryLabel(country: string | null | undefined): string {
  const raw = String(country ?? '').trim();
  return raw || 'Unknown';
}

function SupportWaitingCarousel({
  items,
  colors,
  onOpenChat,
  onViewAll,
}: {
  items: AdminSupportQueueItem[];
  colors: AdminSidebarColors & { danger: string; ok: string };
  onOpenChat: (userId: string) => void;
  onViewAll: () => void;
}) {
  return (
    <View style={[styles.supportCarouselShell, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.listRowTop}>
        <View style={styles.inlineRow}>
          <Headphones size={18} color={colors.accentStrong} />
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Waiting for support</Text>
        </View>
        <Pressable onPress={onViewAll} hitSlop={8}>
          <Text style={[styles.small, styles.linkCellText, { color: colors.accentStrong }]}>View all</Text>
        </Pressable>
      </View>
      {!items.length ? (
        <Text style={[styles.small, { color: colors.muted, marginTop: 8 }]}>
          No users are waiting right now. New support chats will appear here.
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={292}
          snapToAlignment="start"
          contentContainerStyle={styles.supportCarouselTrack}
        >
          {items.map((row) => {
            const flag = countryFlagSourceFromStoredCountry(row.country);
            const issue = row.lastMessageText?.trim() || 'No message yet';
            return (
              <Pressable
                key={row.chatId}
                accessibilityRole="button"
                onPress={() => onOpenChat(row.userId)}
                style={[
                  styles.supportCarouselCard,
                  { backgroundColor: colors.cardSoft, borderColor: colors.border },
                ]}
              >
                <View style={styles.supportCarouselCardTop}>
                  <Text style={[styles.supportCarouselName, { color: colors.text }]} numberOfLines={1}>
                    {row.displayName}
                  </Text>
                  {row.unreadCount > 0 ? (
                    <View style={[styles.supportCarouselBadge, { backgroundColor: colors.danger }]}>
                      <Text style={styles.supportCarouselBadgeText}>{row.unreadCount}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.supportCarouselMetaRow}>
                  {flag ? (
                    <Image source={flag} style={styles.supportCarouselFlag} resizeMode="cover" />
                  ) : (
                    <View style={[styles.supportCarouselFlagFallback, { borderColor: colors.border }]}>
                      <Globe size={12} color={colors.muted} />
                    </View>
                  )}
                  <Text style={[styles.small, { color: colors.muted, flex: 1 }]} numberOfLines={1}>
                    {supportCountryLabel(row.country)}
                  </Text>
                </View>
                <Text style={[styles.supportCarouselIssueLabel, { color: colors.muted }]}>Issue</Text>
                <Text style={[styles.bodyText, { color: colors.text }]} numberOfLines={3}>
                  {issue}
                </Text>
                <Text style={[styles.small, { color: colors.muted, marginTop: 8 }]}>{fmtCompact(row.lastActivityAt)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

function NavGroupLabel({ label, colors }: { label: string; colors: AdminSidebarColors }) {
  return <Text style={[styles.sideNavGroupLabel, { color: colors.muted }]}>{label}</Text>;
}

function NavTreeRow({
  label,
  depth,
  active,
  onPress,
  colors,
  Icon,
}: {
  label: string;
  depth: number;
  active: boolean;
  onPress: () => void;
  colors: AdminSidebarColors;
  Icon?: typeof LayoutGrid;
}) {
  const TabIcon = Icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        styles.sideNavTreeRow,
        { paddingLeft: 10 + depth * 14 },
        active ? { backgroundColor: 'rgba(37, 99, 235, 0.08)' } : null,
      ]}
    >
      {TabIcon ? <TabIcon size={15} color={active ? colors.accentStrong : colors.muted} /> : null}
      <Text
        style={[
          styles.sideNavTreeLabel,
          { color: active ? colors.accentStrong : colors.text, fontWeight: active ? '700' : '500' },
        ]}
        numberOfLines={2}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function adminBreadcrumbLabel(
  tab: AdminTab,
  usersSection: UsersSection,
  webSection: string
): string {
  const sectionLabel = ADMIN_SECTIONS.find((s) => s.id === sectionForTab(tab))?.label ?? 'Home';
  const tabDef = ALL_TAB_DEFS.find((t) => t.id === tab);
  const parts: string[] = [sectionLabel];
  if (tabDef && tab !== 'dashboard') parts.push(tabDef.label);
  if (tab === 'users' && usersSection === 'user') parts.push('User profile');
  else if (tab === 'users' && usersSection !== 'dashboard') {
    const hit = USER_TREE_ITEMS.find((u) => u.id === usersSection);
    if (hit) parts.push(hit.label);
  }
  if (tab === 'web') {
    if (webSection === 'hub') parts.push('Overview');
    const dl = ADMIN_WEB_DOWNLOAD_SIDENAV.find((r) => r.id === webSection);
    if (dl) parts.push(dl.label);
    else {
      const cms = WEB_CMS_TREE_ITEMS.find((r) => r.id === webSection || (r.id === 'posts' && webSection === 'postEdit'));
      if (cms) parts.push(cms.label);
      else if (webSection === 'postNew') parts.push('New post');
      else if (webSection === 'postEdit') parts.push('Edit post');
    }
  }
  return parts.join(' · ');
}

function AdminSidebarNav({
  colors,
  tab,
  onPickTab,
  usersSection,
  onPickUsersSection,
  webSection,
  webPostSlug,
  onPickWebSection,
  onExitApp,
  variant,
  onDrawerClose,
  topInset,
  bottomInset,
  includeWorkstation,
}: {
  colors: AdminSidebarColors;
  tab: AdminTab;
  onPickTab: (tab: AdminTab) => void;
  usersSection: UsersSection;
  onPickUsersSection: (s: UsersNavSection) => void;
  webSection: string;
  webPostSlug: string | null;
  onPickWebSection: (section: string, postSlug?: string | null) => void;
  onExitApp: () => void;
  variant: 'rail' | 'drawer';
  onDrawerClose?: () => void;
  topInset: number;
  bottomInset: number;
  includeWorkstation: boolean;
}) {
  const closeIfDrawer = () => {
    if (variant === 'drawer') onDrawerClose?.();
  };

  const appTabs = ALL_TAB_DEFS.filter((t) => t.section === 'app');
  const controlTabs = ALL_TAB_DEFS.filter(
    (t) => t.section === 'control' && (t.id !== 'workstation' || includeWorkstation)
  );

  return (
    <View style={styles.sideNavOuter}>
      <ScrollView
        style={styles.sideNavScrollFlex}
        contentContainerStyle={[
          styles.sideNavScrollContent,
          {
            paddingTop: (variant === 'drawer' ? topInset : 8) + 4,
            paddingBottom: 8,
            flexGrow: 1,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {variant === 'drawer' ? (
          <View style={styles.sideNavDrawerHeader}>
            <Text style={[styles.sideNavDrawerTitle, { color: colors.text }]}>Navigation</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              onPress={onDrawerClose}
              style={[styles.sideNavCloseBtn, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}
            >
              <X size={18} color={colors.text} />
            </Pressable>
          </View>
        ) : null}

        <NavGroupLabel label="Home" colors={colors} />
        <NavTreeRow
          label="Dashboard"
          depth={0}
          active={tab === 'dashboard'}
          colors={colors}
          Icon={LayoutGrid}
          onPress={() => {
            onPickTab('dashboard');
            closeIfDrawer();
          }}
        />

        <View style={[styles.sideNavGroupDivider, { borderTopColor: colors.border }]} />
        <NavGroupLabel label="Studio" colors={colors} />
        <NavTreeRow
          label="Studio hub"
          depth={0}
          active={tab === 'studio'}
          colors={colors}
          Icon={Palette}
          onPress={() => {
            onPickTab('studio');
            closeIfDrawer();
          }}
        />

        <View style={[styles.sideNavGroupDivider, { borderTopColor: colors.border }]} />
        <NavGroupLabel label="App" colors={colors} />
        {appTabs.map((t) => {
          if (t.id === 'users') {
            return (
              <React.Fragment key={`tree-${t.id}`}>
                <NavTreeRow
                  label={t.label}
                  depth={0}
                  active={tab === 'users' && usersSection === 'dashboard'}
                  colors={colors}
                  Icon={t.Icon}
                  onPress={() => {
                    onPickTab('users');
                    onPickUsersSection('dashboard');
                    closeIfDrawer();
                  }}
                />
                {USER_TREE_ITEMS.map((u) => (
                  <NavTreeRow
                    key={`tree-users-${u.id}`}
                    label={u.label}
                    depth={1}
                    active={tab === 'users' && usersSection === u.id}
                    colors={colors}
                    onPress={() => {
                      onPickUsersSection(u.id);
                      closeIfDrawer();
                    }}
                  />
                ))}
              </React.Fragment>
            );
          }
          return (
            <NavTreeRow
              key={`tree-${t.id}`}
              label={t.label}
              depth={0}
              active={tab === t.id}
              colors={colors}
              Icon={t.Icon}
              onPress={() => {
                onPickTab(t.id);
                closeIfDrawer();
              }}
            />
          );
        })}

        <View style={[styles.sideNavGroupDivider, { borderTopColor: colors.border }]} />
        <NavGroupLabel label="Website" colors={colors} />
        <NavTreeRow
          label="Overview"
          depth={0}
          active={tab === 'web' && webSection === 'hub'}
          colors={colors}
          Icon={Globe}
          onPress={() => {
            onPickTab('web');
            onPickWebSection('hub', null);
            closeIfDrawer();
          }}
        />
        {ADMIN_WEB_DOWNLOAD_SIDENAV.map((row) => (
          <NavTreeRow
            key={`tree-web-dl-${row.id}`}
            label={row.label}
            depth={row.indent ? 2 : 1}
            active={tab === 'web' && webSection === row.id}
            colors={colors}
            onPress={() => {
              onPickTab('web');
              onPickWebSection(row.id, null);
              closeIfDrawer();
            }}
          />
        ))}
        {WEB_CMS_TREE_ITEMS.map((row) => {
          const active =
            tab === 'web' &&
            (row.id === 'posts'
              ? webSection === 'posts' || webSection === 'postEdit'
              : row.id === 'postNew'
                ? webSection === 'postNew'
                : webSection === row.id);
          return (
            <NavTreeRow
              key={`tree-web-cms-${row.id}`}
              label={row.label}
              depth={1}
              active={active}
              colors={colors}
              onPress={() => {
                onPickTab('web');
                onPickWebSection(row.id === 'postNew' ? 'postNew' : row.id, null);
                closeIfDrawer();
              }}
            />
          );
        })}
        {tab === 'web' && webSection === 'postEdit' && webPostSlug ? (
          <Text style={[styles.sideNavTreeHint, { color: colors.muted }]} numberOfLines={2}>
            Editing {webPostSlug}
          </Text>
        ) : null}

        <View style={[styles.sideNavGroupDivider, { borderTopColor: colors.border }]} />
        <NavGroupLabel label="Control" colors={colors} />
        {controlTabs.map((t) => (
          <NavTreeRow
            key={`tree-${t.id}`}
            label={t.label}
            depth={0}
            active={tab === t.id}
            colors={colors}
            Icon={t.Icon}
            onPress={() => {
              onPickTab(t.id);
              closeIfDrawer();
            }}
          />
        ))}
      </ScrollView>

      <View
        style={[
          styles.sideNavFooter,
          {
            borderTopColor: colors.border,
            backgroundColor: colors.card,
            paddingBottom: Math.max(bottomInset, 10),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={adminSidebarExitLabel()}
          style={styles.sideNavExitRow}
          onPress={onExitApp}
        >
          <LogOut size={16} color={colors.danger} />
          <Text style={[styles.sideNavExitLabel, { color: colors.danger }]}>{adminSidebarExitLabel()}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function AdminWebDashboardScreen({
  darkMode: _darkMode = false,
  onExit,
  routeTab,
  routeCircleId,
  routeUsersSection,
  routeUserId,
  routeWebSection = 'hub',
  routeWebPostSlug = null,
  onRouteTabChange,
}: Props) {
  const { t } = useAppUiLocale();
  const colors = useMemo(
    () => ({
      bg: '#ffffff',
      card: '#ffffff',
      cardSoft: '#f8fafc',
      text: '#0f172a',
      muted: '#64748b',
      border: 'rgba(15,23,42,0.1)',
      accent: '#2563eb',
      accentStrong: '#1d4ed8',
      neutralBtn: '#334155',
      neutralBtnAlt: '#475569',
      infoBtn: '#0f766e',
      warnBtn: '#7c3aed',
      amberBtn: '#b45309',
      danger: '#dc2626',
      ok: '#059669',
    }),
    []
  );
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [usersSection, setUsersSection] = useState<UsersSection>('dashboard');
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const showPersistentSidebar = windowWidth >= ADMIN_SIDEBAR_BREAKPOINT;
  const [sideDrawerOpen, setSideDrawerOpen] = useState(false);
  const [mainTabBarWidth, setMainTabBarWidth] = useState(0);
  const nativeBridgeReady = isAdminNativeBridgeAvailable();
  const activeSection = useMemo(() => sectionForTab(tab), [tab]);
  const useEqualMainTabs = mainTabBarWidth >= MOBILE_BOTTOM_NAV.length * 64;
  const breadcrumb = useMemo(
    () => adminBreadcrumbLabel(tab, usersSection, routeWebSection || 'hub'),
    [tab, usersSection, routeWebSection]
  );

  useEffect(() => {
    if (showPersistentSidebar) setSideDrawerOpen(false);
  }, [showPersistentSidebar]);

  const [homeSupportQueue, setHomeSupportQueue] = useState<AdminSupportQueueItem[]>([]);

  const waitingSupportQueue = useMemo(
    () => homeSupportQueue.filter((row) => row.unreadCount > 0),
    [homeSupportQueue]
  );

  const [counts, setCounts] = useState<DashboardCounts | null>(null);
  const [funnel, setFunnel] = useState<FunnelMetrics | null>(null);
  const [dropAnalytics, setDropAnalytics] = useState<DropAnalytics | null>(null);
  const [liveStatus, setLiveStatus] = useState<AdminLiveStatusAnalytics | null>(null);
  const [liveStatusRange, setLiveStatusRange] = useState<'24h' | '7d' | '30d' | '90d'>('7d');
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [users, setUsers] = useState<UserAdminRow[]>([]);
  const [userInsights, setUserInsights] = useState<AdminUsersInsights | null>(null);
  const [helpQueuePreview, setHelpQueuePreview] = useState<AdminSupportQueueItem[]>([]);
  const [supportQueue, setSupportQueue] = useState<AdminSupportQueueItem[]>([]);
  const [flagReasonDraft, setFlagReasonDraft] = useState('');
  const [dropsQueue, setDropsQueue] = useState<DropModerationItem[]>([]);
  const [aiQueue, setAiQueue] = useState<AiReviewItem[]>([]);
  const [circles, setCircles] = useState<CircleAdminRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [searchUsers, setSearchUsers] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [searchCircles, setSearchCircles] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastRefreshAt, setLastRefreshAt] = useState<number | null>(null);
  const [newCircleTitle, setNewCircleTitle] = useState('');
  const [newCircleSlug, setNewCircleSlug] = useState('');
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  const [circleAdminSearch, setCircleAdminSearch] = useState('');
  const [circleAdminBadgeLabel, setCircleAdminBadgeLabel] = useState('Circle Admin');
  const [circleBoundAdmins, setCircleBoundAdmins] = useState<CircleBoundAdmin[]>([]);
  const [circleAdminCandidates, setCircleAdminCandidates] = useState<CircleAdminCandidate[]>([]);
  const [circleIconUrlDraft, setCircleIconUrlDraft] = useState('');
  const [circleIconUploadBusy, setCircleIconUploadBusy] = useState(false);
  const [reportStatusFilter, setReportStatusFilter] = useState<'all' | 'pending' | 'resolved' | 'rejected'>('all');
  const [reportSortDir, setReportSortDir] = useState<SortDir>('desc');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [userSortDir, setUserSortDir] = useState<SortDir>('asc');
  const [openUserActionMenuId, setOpenUserActionMenuId] = useState<string | null>(null);
  const [showCreateAdminForm, setShowCreateAdminForm] = useState(false);
  const [activeEmail, setActiveEmail] = useState<{ userId: string; email: string } | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedUserDropsStats, setSelectedUserDropsStats] = useState<AdminUserDropsStats | null>(null);
  const [selectedUserStorageUsage, setSelectedUserStorageUsage] = useState<AdminUserStorageUsage | null>(null);
  const [contentPriorityFilter, setContentPriorityFilter] = useState<'all' | 'urgent' | 'normal'>('all');
  const [circleSortBy, setCircleSortBy] = useState<'members' | 'order' | 'title'>('order');
  const [auditSearch, setAuditSearch] = useState('');
  const [webDownloadLinks, setWebDownloadLinks] = useState<AdminDownloadLink[]>([]);
  const [webPricingPlans, setWebPricingPlans] = useState<AdminPricingPlan[]>([]);
  const [webBlogPosts, setWebBlogPosts] = useState<AdminCmsBlogPost[]>([]);
  const [webBlogSearch, setWebBlogSearch] = useState('');
  const [webBlogStatusFilter, setWebBlogStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [webNewBlogSlug, setWebNewBlogSlug] = useState('');
  const [webNewBlogTitle, setWebNewBlogTitle] = useState('');
  const [webNewBlogCategory, setWebNewBlogCategory] = useState(DEFAULT_WEB_BLOG_CATEGORY);
  const [webNewBlogDek, setWebNewBlogDek] = useState('');
  const [webNewBlogExcerpt, setWebNewBlogExcerpt] = useState('');
  const [webNewBlogCoverImageUrl, setWebNewBlogCoverImageUrl] = useState('');
  const [webNewBlogHtml, setWebNewBlogHtml] = useState('');
  const [webNewBlogFeatured, setWebNewBlogFeatured] = useState(false);
  const [webNewBlogAppWhatsNew, setWebNewBlogAppWhatsNew] = useState(false);
  const [webCoverUploadBusy, setWebCoverUploadBusy] = useState(false);
  const [webLinksDirty, setWebLinksDirty] = useState(false);
  const [webPricingDirty, setWebPricingDirty] = useState(false);
  const [adminMe, setAdminMe] = useState<AdminMe | null>(null);
  const [systemHealth, setSystemHealth] = useState<AdminSystemHealthSummary | null>(null);
  const [maintenanceConfig, setMaintenanceConfig] = useState<AdminMaintenanceConfig | null>(null);
  const [featureFlagsJson, setFeatureFlagsJson] = useState('{}');
  const [dropsLimitsJson, setDropsLimitsJson] = useState('{}');
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const panelFloatAnim = useRef(new Animated.Value(0)).current;
  const ghostDriftAnim = useRef(new Animated.Value(0)).current;

  const boot = useCallback(async () => {
    setAuthErr(null);
    const skipAuthPreview = isAdminSkipAuthPreview();
    if (!skipAuthPreview) setReady(false);
    const standaloneAdminDev =
      typeof __DEV__ !== 'undefined' &&
      __DEV__ &&
      (process.env.EXPO_PUBLIC_ADMIN_APP === '1' || process.env.EXPO_PUBLIC_ADMIN_APP === 'true');
    if (skipAuthPreview) {
      try {
        const session = await ensureSession();
        setSessionUserId(session.userId);
      } catch (e) {
        setAuthErr(humanizeCircleFetchError(e, t));
      } finally {
        setReady(true);
        markAdminBootPhase('dashboard');
      }
      return;
    }
    try {
      const session = await ensureSession();
      setSessionUserId(session.userId);
      const me = await fetchAdminMe(session.userId);
      setAdminMe(me);
      const superOk = Boolean(me?.isSuperAdmin || me?.devMode);
      if (!superOk) {
        if (standaloneAdminDev && session.userId) {
          // Local admin app + ADMIN_DEV_MODE on API: any signed-in user may operate the dashboard.
          return;
        }
        setAuthErr('Superadmin access is required for admin dashboard.');
      }
    } catch (e) {
      setAuthErr(humanizeCircleFetchError(e, t));
    } finally {
      setReady(true);
    }
  }, [t]);

  useEffect(() => {
    void boot();
    markAdminBootPhase('dashboard');
  }, [boot]);

  useEffect(() => {
    if (ready && !authErr) {
      markAdminBootPhase('ready');
    }
  }, [ready, authErr]);

  const loadDashboard = useCallback(async () => {
    if (!sessionUserId) return;
    const [c, f, d, live, support] = await Promise.all([
      fetchAdminOverview(sessionUserId),
      fetchAdminFunnel(sessionUserId),
      fetchDropsAnalytics(sessionUserId),
      fetchAdminLiveStatus(sessionUserId, liveStatusRange).catch(() => null as AdminLiveStatusAnalytics | null),
      fetchAdminSupportQueue(sessionUserId, { limit: 24 }),
    ]);
    setCounts(c);
    setFunnel(f);
    setDropAnalytics(d);
    setLiveStatus(live);
    setHomeSupportQueue(support);
  }, [sessionUserId, liveStatusRange]);

  const loadReports = useCallback(async () => {
    if (!sessionUserId) return;
    setReports(await fetchAdminModerationReports(sessionUserId, { status: '', limit: 100 }));
  }, [sessionUserId]);

  const loadUsers = useCallback(async () => {
    if (!sessionUserId) return;
    const segment =
      usersSection === 'banned'
        ? 'banned'
        : usersSection === 'paid'
          ? 'paid'
          : usersSection === 'free'
            ? 'free'
            : usersSection === 'flagged'
              ? 'flagged'
              : 'all';
    if (usersSection === 'dashboard') {
      const [u, insights, hq] = await Promise.all([
        fetchAdminUsers(sessionUserId, { search: searchUsers, limit: 100, segment: 'all' }),
        fetchAdminUsersInsights(sessionUserId),
        fetchAdminSupportQueue(sessionUserId, { limit: 8 }),
      ]);
      setUsers(u);
      setUserInsights(insights);
      setHelpQueuePreview(hq);
      setSupportQueue([]);
      return;
    }
    if (usersSection === 'help') {
      const [u, hq] = await Promise.all([
        fetchAdminUsers(sessionUserId, { search: searchUsers, limit: 100, segment: 'all' }),
        fetchAdminSupportQueue(sessionUserId, { limit: 120 }),
      ]);
      setUsers(u);
      setSupportQueue(hq);
      setUserInsights(null);
      setHelpQueuePreview([]);
      return;
    }
    setUserInsights(null);
    setHelpQueuePreview([]);
    setSupportQueue([]);
    setUsers(await fetchAdminUsers(sessionUserId, { search: searchUsers, limit: 100, segment }));
  }, [sessionUserId, searchUsers, usersSection]);

  const loadContent = useCallback(async () => {
    if (!sessionUserId) return;
    const [q, ai] = await Promise.all([
      fetchDropsModerationQueue(sessionUserId, 80),
      fetchDropsAiReviewQueue(sessionUserId, 50),
    ]);
    setDropsQueue(q);
    setAiQueue(ai);
  }, [sessionUserId]);

  const loadCircles = useCallback(async () => {
    if (!sessionUserId) return;
    const rows = await fetchAdminCircles(sessionUserId, { search: searchCircles, limit: 120 });
    setCircles(rows);
    if (!selectedCircleId && rows.length) {
      setSelectedCircleId(rows[0].id);
    }
  }, [sessionUserId, searchCircles, selectedCircleId]);

  const loadCircleManagement = useCallback(async () => {
    if (!sessionUserId || !selectedCircleId) return;
    const [admins, candidates] = await Promise.all([
      fetchCircleAdmins(sessionUserId, selectedCircleId),
      fetchCircleAdminCandidates(sessionUserId, selectedCircleId, { search: circleAdminSearch, limit: 80 }),
    ]);
    setCircleBoundAdmins(admins);
    setCircleAdminCandidates(candidates);
  }, [sessionUserId, selectedCircleId, circleAdminSearch]);

  const loadAudit = useCallback(async () => {
    if (!sessionUserId) return;
    setAuditLogs(await fetchAdminAuditLogs(sessionUserId, 100));
  }, [sessionUserId]);

  const loadWebControl = useCallback(async () => {
    if (!sessionUserId) return;
    const [links, plans, blogPosts] = await Promise.all([
      fetchAdminDownloadLinks(sessionUserId),
      fetchAdminPricingPlans(sessionUserId),
      fetchAdminCmsBlogPosts(sessionUserId, { search: webBlogSearch, limit: 150 }),
    ]);
    setWebDownloadLinks(links.length ? links : DEFAULT_WEB_DOWNLOAD_LINKS);
    setWebPricingPlans(plans.length ? plans : DEFAULT_WEB_PRICING_PLANS);
    setWebBlogPosts(
      blogPosts.map((p) => ({
        ...p,
        app_whats_new: Number(p.app_whats_new) === 1 ? 1 : 0,
        status:
          p.status === 'draft' || Number(p.published_at || 0) <= 0 ? ('draft' as const) : ('published' as const),
      }))
    );
    setWebLinksDirty(false);
    setWebPricingDirty(false);
  }, [sessionUserId, webBlogSearch]);

  const loadOperations = useCallback(async () => {
    if (!sessionUserId) return;
    const data = await loadOperationsData(sessionUserId);
    setSystemHealth(data.systemHealth);
    setMaintenanceConfig(data.maintenance);
    setFeatureFlagsJson(data.featureFlagsJson);
    setDropsLimitsJson(data.dropsLimitsJson);
  }, [sessionUserId]);

  const refresh = useCallback(async () => {
    if (!sessionUserId) return;
    setBusy(true);
    setLoadError(null);
    try {
      if (tab === 'dashboard') await loadDashboard();
      if (tab === 'reports') await loadReports();
      if (tab === 'users') await loadUsers();
      if (tab === 'content') await loadContent();
      if (tab === 'circles') {
        await loadCircles();
        if (selectedCircleId) await loadCircleManagement();
      }
      if (tab === 'web') await loadWebControl();
      if (tab === 'audit') await loadAudit();
      if (tab === 'operations') await loadOperations();
      setLastRefreshAt(Date.now());
    } catch (e) {
      const msg = humanizeCircleFetchError(e, t);
      setLoadError(msg);
      Alert.alert('Load failed', msg);
    } finally {
      setBusy(false);
    }
  }, [sessionUserId, tab, loadDashboard, loadReports, loadUsers, loadContent, loadCircles, loadAudit, loadWebControl, loadCircleManagement, loadOperations, selectedCircleId, t]);

  useEffect(() => {
    if (authErr) return;
    void refresh();
  }, [authErr, refresh]);

  useEffect(() => {
    if (!authErr) return;
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 950,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    const panelLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(panelFloatAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(panelFloatAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const ghostLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ghostDriftAnim, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ghostDriftAnim, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();
    panelLoop.start();
    ghostLoop.start();
    return () => {
      pulseLoop.stop();
      panelLoop.stop();
      ghostLoop.stop();
    };
  }, [authErr, ghostDriftAnim, panelFloatAnim, pulseAnim]);

  useEffect(() => {
    if (tab !== 'circles' || !selectedCircleId) return;
    void loadCircleManagement();
  }, [tab, selectedCircleId, circleAdminSearch, loadCircleManagement]);

  useEffect(() => {
    if (!sessionUserId || tab !== 'dashboard' || authErr) return;
    const id = setInterval(() => {
      void fetchAdminLiveStatus(sessionUserId, liveStatusRange)
        .then((next) => setLiveStatus(next))
        .catch(() => null);
    }, 15_000);
    return () => clearInterval(id);
  }, [sessionUserId, tab, liveStatusRange, authErr]);

  const withRefresh = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setLoadError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      Alert.alert('Action failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  const patchWebLink = useCallback(
    (index: number, patch: Partial<AdminDownloadLink>) => {
      setWebDownloadLinks((prev) =>
        prev.map((row, i) => (i === index ? { ...row, ...patch } : row))
      );
      setWebLinksDirty(true);
    },
    []
  );

  const patchWebAction = useCallback(
    (linkIndex: number, actionIndex: number, patch: Partial<{ label: string; href: string; variant: string }>) => {
      setWebDownloadLinks((prev) =>
        prev.map((row, i) =>
          i === linkIndex
            ? {
                ...row,
                actions: row.actions.map((a, ai) => (ai === actionIndex ? { ...a, ...patch } : a)),
              }
            : row
        )
      );
      setWebLinksDirty(true);
    },
    []
  );

  const appendWebDownloadDefaultForId = useCallback((platformId: string) => {
    const pid = String(platformId || '').trim().toLowerCase();
    if (!pid) return;
    const def = DEFAULT_WEB_DOWNLOAD_LINKS.find((d) => String(d.id || '').toLowerCase() === pid);
    if (!def) {
      Alert.alert('Unknown platform', `No default template for “${platformId}”.`);
      return;
    }
    setWebDownloadLinks((prev) => {
      if (prev.some((l) => String(l.id || '').toLowerCase() === pid)) return prev;
      return [
        ...prev,
        {
          ...def,
          actions: (def.actions || []).map((a) => ({ ...a })),
        },
      ];
    });
    setWebLinksDirty(true);
  }, []);

  const patchWebPricingPlan = useCallback(
    (index: number, patch: Partial<AdminPricingPlan>) => {
      setWebPricingPlans((prev) =>
        prev.map((row, i) => (i === index ? { ...row, ...patch } : row))
      );
      setWebPricingDirty(true);
    },
    []
  );

  const appendWebPricingPlan = useCallback(() => {
    setWebPricingPlans((prev) => [
      ...prev,
      {
        id: `plan-${Date.now().toString(36)}`,
        name: 'New Plan',
        priceText: 'LKR 0',
        periodText: '/month',
        description: '',
        ctaLabel: 'Get started',
        ctaUrl: '/pricing',
        comingSoon: false,
        comingSoonBadge: 'Coming Soon',
      },
    ]);
    setWebPricingDirty(true);
  }, []);

  const patchWebBlogPost = useCallback(
    (slug: string, patch: Partial<AdminCmsBlogPost>) => {
      setWebBlogPosts((prev) =>
        prev.map((row) => (row.slug === slug ? { ...row, ...patch } : row))
      );
    },
    []
  );

  const handleWebBlogCoverUpload = useCallback(
    async (target: 'new' | { slug: string }) => {
      if (Platform.OS !== 'web') {
        Alert.alert(
          'Web only',
          'Upload a cover from your computer in the web admin, or paste an image URL. This screen is open in a non-web build.'
        );
        return;
      }
      let file: File | null = null;
      try {
        file = await pickWebImageFile();
      } catch {
        return;
      }
      if (!file) return;
      setWebCoverUploadBusy(true);
      try {
        const publicUrl = await uploadWebImageFileToR2(file);
        if (target === 'new') {
          setWebNewBlogCoverImageUrl(publicUrl);
        } else {
          patchWebBlogPost(target.slug, { cover_image_url: publicUrl });
        }
      } catch (e) {
        Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
      } finally {
        setWebCoverUploadBusy(false);
      }
    },
    [patchWebBlogPost]
  );

  useEffect(() => {
    if (!routeTab) return;
    if (routeTab === 'workstation' && !nativeBridgeReady) {
      setTab('dashboard');
      return;
    }
    if (routeTab === 'studio') {
      setTab('studio');
      return;
    }
    setTab(routeTab);
  }, [routeTab, nativeBridgeReady]);

  useEffect(() => {
    if (!routeCircleId) return;
    setSelectedCircleId(routeCircleId);
  }, [routeCircleId]);

  useEffect(() => {
    if (routeTab !== 'users') return;
    setUsersSection(routeUsersSection || 'dashboard');
    setSelectedUserId(routeUsersSection === 'user' ? (routeUserId || null) : null);
  }, [routeTab, routeUsersSection, routeUserId]);

  useEffect(() => {
    if (tab !== 'users' || usersSection !== 'user' || !selectedUserId || !sessionUserId) return;
    let alive = true;
    (async () => {
      try {
        const [dropsStats, storageUsage] = await Promise.all([
          fetchAdminUserDropsStats(sessionUserId, selectedUserId),
          fetchAdminUserStorageUsage(sessionUserId, selectedUserId),
        ]);
        if (!alive) return;
        setSelectedUserDropsStats(dropsStats);
        setSelectedUserStorageUsage(storageUsage);
      } catch (e) {
        if (!alive) return;
        Alert.alert('User stats failed', e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [tab, usersSection, selectedUserId, sessionUserId]);

  const handleTabChange = useCallback(
    (
      nextTab: AdminTab,
      nextCircleId: string | null = null,
      nextUsersSection: UsersSection = 'dashboard',
      nextUserId: string | null = null,
      nextWebSection?: string,
      nextWebPostSlug?: string | null
    ) => {
      setTab(nextTab);
      if (nextTab === 'users') {
        setUsersSection(nextUsersSection);
        setSelectedUserId(nextUsersSection === 'user' ? nextUserId : null);
      }
      const ws =
        nextTab === 'web'
          ? nextWebSection != null && String(nextWebSection).trim() !== ''
            ? String(nextWebSection).toLowerCase()
            : 'hub'
          : 'hub';
      const wslug = nextTab === 'web' ? (nextWebPostSlug ?? null) : null;
      onRouteTabChange?.(nextTab, nextCircleId, nextUsersSection, nextUserId, ws, wslug);
    },
    [onRouteTabChange]
  );

  const pickTabFromSideNav = useCallback(
    (nextTab: AdminTab) => {
      handleTabChange(
        nextTab,
        null,
        nextTab === 'users' ? 'dashboard' : 'dashboard',
        null,
        nextTab === 'web' ? 'hub' : undefined,
        undefined
      );
      if (!showPersistentSidebar) setSideDrawerOpen(false);
    },
    [handleTabChange, showPersistentSidebar]
  );

  const pickSectionFromSideNav = useCallback(
    (section: AdminSection) => {
      const nextTab = defaultTabForSection(section, nativeBridgeReady);
      handleTabChange(
        nextTab,
        null,
        nextTab === 'users' ? 'dashboard' : 'dashboard',
        null,
        nextTab === 'web' ? 'hub' : undefined,
        undefined
      );
      if (!showPersistentSidebar) setSideDrawerOpen(false);
    },
    [handleTabChange, nativeBridgeReady, showPersistentSidebar]
  );

  const pickUsersSectionFromSideNav = useCallback(
    (section: UsersNavSection) => {
      handleTabChange('users', null, section, null);
      if (!showPersistentSidebar) setSideDrawerOpen(false);
    },
    [handleTabChange, showPersistentSidebar]
  );

  const pickWebSectionFromSideNav = useCallback(
    (section: string, postSlug: string | null = null) => {
      if (section === 'postEdit' && postSlug) {
        handleTabChange('web', null, 'dashboard', null, 'postEdit', postSlug);
      } else {
        handleTabChange('web', null, 'dashboard', null, section, null);
      }
      if (!showPersistentSidebar) setSideDrawerOpen(false);
    },
    [handleTabChange, showPersistentSidebar]
  );

  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const path = (window.location.pathname || '').replace(/\/+$/, '').toLowerCase();
    if (path === '/admin/web') {
      window.history.replaceState({}, '', '/admin/web/hub');
    }
  }, []);

  const handleCopyEmail = useCallback(async (email: string) => {
    const value = String(email || '').trim();
    if (!value) return;
    try {
      if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
    } catch {
      Alert.alert('Copy failed', 'Unable to copy email address.');
    }
  }, []);

  const openAdminChatWithUser = useCallback((userId: string | null) => {
    if (!userId || typeof window === 'undefined') return;
    const path = `/chat/${encodeURIComponent(`support:${userId}`)}`;
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, []);

  const downloadUserUsageJson = useCallback(() => {
    if (!selectedUserId || typeof window === 'undefined') return;
    const userRow = users.find((u) => u.userId === selectedUserId) || null;
    const payload = {
      userId: selectedUserId,
      user: userRow,
      dropsStats: selectedUserDropsStats,
      storageUsage: selectedUserStorageUsage,
      generatedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `admin-user-usage-${selectedUserId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [selectedUserDropsStats, selectedUserId, selectedUserStorageUsage, users]);

  const visibleReports = useMemo(() => {
    const byStatus = reports.filter((r) => reportStatusFilter === 'all' || r.status === reportStatusFilter);
    const sorted = [...byStatus].sort((a, b) => {
      const aTs = Number(a.created_at || 0);
      const bTs = Number(b.created_at || 0);
      return reportSortDir === 'desc' ? bTs - aTs : aTs - bTs;
    });
    return sorted;
  }, [reports, reportStatusFilter, reportSortDir]);

  const visibleUsers = useMemo(() => {
    const byStatus = users.filter((u) => {
      if (userStatusFilter === 'all') return true;
      return userStatusFilter === 'active' ? u.accountStatus === 'active' : u.accountStatus !== 'active';
    });
    return [...byStatus].sort((a, b) => {
      const cmp = (a.displayName || '').localeCompare(b.displayName || '');
      return userSortDir === 'asc' ? cmp : -cmp;
    });
  }, [users, userSortDir, userStatusFilter]);

  const userSegmentListMode =
    usersSection === 'directory' ||
    usersSection === 'banned' ||
    usersSection === 'paid' ||
    usersSection === 'free' ||
    usersSection === 'flagged';

  const userDirectoryTitle = useMemo(() => {
    if (usersSection === 'banned') return 'Banned / suspended';
    if (usersSection === 'paid') return 'Paid users (license holders)';
    if (usersSection === 'free') return 'Free active users';
    if (usersSection === 'flagged') return 'Flagged users';
    return 'User directory';
  }, [usersSection]);

  const visibleDropsQueue = useMemo(() => {
    const items = [...dropsQueue];
    if (contentPriorityFilter === 'urgent') {
      return items.filter((d) => Number(d.pending_reports || 0) >= 3);
    }
    if (contentPriorityFilter === 'normal') {
      return items.filter((d) => Number(d.pending_reports || 0) < 3);
    }
    return items;
  }, [dropsQueue, contentPriorityFilter]);

  const visibleCircles = useMemo(() => {
    const items = [...circles];
    if (circleSortBy === 'members') return items.sort((a, b) => Number(b.member_count || 0) - Number(a.member_count || 0));
    if (circleSortBy === 'title') return items.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    return items.sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  }, [circles, circleSortBy]);

  const visibleAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.action} ${l.actor_user_id || ''} ${l.target_type || ''} ${l.target_id || ''}`.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const selectedCircle = useMemo(
    () => visibleCircles.find((c) => c.id === selectedCircleId) || null,
    [visibleCircles, selectedCircleId]
  );

  useEffect(() => {
    setCircleIconUrlDraft(selectedCircle?.icon_url?.trim() || '');
  }, [selectedCircle?.icon_url, selectedCircle?.id]);

  const handleCircleIconUpload = useCallback(async () => {
    if (!sessionUserId || !selectedCircle) return;
    if (Platform.OS !== 'web') {
      Alert.alert('Web only', 'Upload a circle photo from the browser admin, or paste an image URL below.');
      return;
    }
    let file: File | null = null;
    try {
      file = await pickWebImageFile();
    } catch {
      return;
    }
    if (!file) return;
    setCircleIconUploadBusy(true);
    try {
      const publicUrl = await uploadWebImageFileToR2(file);
      setCircleIconUrlDraft(publicUrl);
      await updateAdminCircle(sessionUserId, selectedCircle.id, { iconUrl: publicUrl });
      await loadCircles();
    } catch (e) {
      Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
    } finally {
      setCircleIconUploadBusy(false);
    }
  }, [loadCircles, selectedCircle, sessionUserId]);

  const userStats = useMemo(() => {
    const all = users;
    const admins = all.filter((u) => (u.roles || []).includes('admin')).length;
    const superadmins = all.filter((u) => (u.roles || []).includes('superadmin')).length;
    if (userInsights) {
      return {
        total: userInsights.totals.users,
        active: userInsights.totals.activeUsers,
        suspended: userInsights.totals.bannedUsers,
        paid: userInsights.totals.paidUsers,
        free: userInsights.totals.freeUsers,
        flagged: userInsights.totals.flaggedUsers,
        helpOpen: userInsights.totals.helpThreadsOpen,
        admins,
        superadmins,
      };
    }
    const active = all.filter((u) => u.accountStatus === 'active').length;
    const suspended = all.length - active;
    return {
      total: all.length,
      active,
      suspended,
      paid: 0,
      free: 0,
      flagged: 0,
      helpOpen: 0,
      admins,
      superadmins,
    };
  }, [users, userInsights]);
  const adminUsers = useMemo(
    () => users.filter((u) => (u.roles || []).includes('admin') || (u.roles || []).includes('superadmin')),
    [users]
  );
  const selectedUserRow = useMemo(
    () => users.find((u) => u.userId === selectedUserId) || null,
    [users, selectedUserId]
  );
  const isCircleDetailPage = Boolean(routeCircleId);

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg, flex: 1 }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (authErr) {
    const ghostTone = 'rgba(248,113,113,0.45)';
    const sciFiBg = '#000000';
    const ghostPositions = [
      { top: 40, left: 22, size: 22, rotate: '-12deg' },
      { top: 82, right: 34, size: 28, rotate: '10deg' },
      { top: 148, left: 78, size: 18, rotate: '-4deg' },
      { top: 196, right: 84, size: 20, rotate: '8deg' },
      { bottom: 180, left: 28, size: 24, rotate: '-7deg' },
      { bottom: 140, right: 24, size: 30, rotate: '12deg' },
      { bottom: 86, left: 96, size: 19, rotate: '5deg' },
      { bottom: 44, right: 112, size: 17, rotate: '-10deg' },
    ] as const;
    return (
      <View style={[styles.center, styles.deniedScreen, { backgroundColor: sciFiBg }]}>
        {ghostPositions.map((ghost, idx) => (
          <Animated.View
            key={`ghost-${idx}`}
            style={[
              styles.floatingGhost,
              ghost,
              {
                opacity: ghostDriftAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.2 + (idx % 3) * 0.13, 0.62 + (idx % 2) * 0.1],
                }),
                transform: [
                  { rotate: ghost.rotate },
                  {
                    translateY: ghostDriftAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, idx % 2 === 0 ? -12 : 12],
                    }),
                  },
                  {
                    translateX: ghostDriftAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, idx % 2 === 0 ? 6 : -6],
                    }),
                  },
                ],
              },
            ]}
          >
            <Ghost size={ghost.size} color={ghostTone} strokeWidth={2} />
          </Animated.View>
        ))}
        <Animated.View
          style={[
            styles.deniedPanel,
            {
              transform: [
                {
                  translateY: panelFloatAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -8],
                  }),
                },
              ],
            },
          ]}
        >
          <Animated.View
            style={[
              styles.deniedIconWrap,
              {
                transform: [
                  {
                    scale: pulseAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.12],
                    }),
                  },
                ],
                opacity: pulseAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.85, 1],
                }),
              },
            ]}
          >
            <TriangleAlert size={44} color="#f87171" strokeWidth={2.3} />
          </Animated.View>
          <Text style={[styles.deniedTitle, { color: '#f8fafc' }]}>Admin access denied</Text>
          <Text style={[styles.deniedSubtitle, { color: '#fecaca' }]}>{authErr}</Text>
          <Pressable style={[styles.exitBtn, styles.deniedExitBtn]} onPress={onExit}>
            <Text style={[styles.buttonText, styles.deniedExitText]}>{adminDeniedExitLabel()}</Text>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerBrandRow}>
            <Text style={[styles.title, { color: colors.text }]}>Circle Admin</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh data"
              style={[styles.iconBtn, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}
              onPress={() => void refresh()}
            >
              <RefreshCw size={14} color={colors.accentStrong} />
            </Pressable>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              style={[styles.smallBtn, { backgroundColor: colors.card, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 6 }]}
              onPress={onExit}
            >
              <LogOut size={16} color={colors.danger} />
              <Text style={[styles.small, { color: colors.danger, fontWeight: '800' }]}>{adminHeaderExitLabel()}</Text>
            </Pressable>
          </View>
        </View>
        <View style={[styles.headerStatusStrip, { borderTopColor: colors.border }]}>
          <View style={styles.inlineRow}>
            <View style={[styles.statusDot, { backgroundColor: busy ? colors.amberBtn : colors.ok }]} />
            <Text style={[styles.small, { color: colors.text }]}>
              {busy ? 'Syncing…' : 'Connected'}
            </Text>
          </View>
          <Text style={[styles.small, { color: colors.muted }]}>
            {lastRefreshAt ? `Updated ${fmtCompact(lastRefreshAt)}` : 'Awaiting first sync'}
          </Text>
        </View>
      </View>

      <View style={styles.workspace}>
        {showPersistentSidebar ? (
          <View style={[styles.sideRail, { borderRightColor: colors.border, backgroundColor: colors.card }]}>
            <AdminSidebarNav
              colors={colors}
              tab={tab}
              onPickTab={pickTabFromSideNav}
              usersSection={usersSection}
              onPickUsersSection={pickUsersSectionFromSideNav}
              webSection={routeWebSection || 'hub'}
              webPostSlug={routeWebPostSlug ?? null}
              onPickWebSection={pickWebSectionFromSideNav}
              onExitApp={onExit}
              variant="rail"
              topInset={insets.top}
              bottomInset={insets.bottom}
              includeWorkstation={nativeBridgeReady}
            />
          </View>
        ) : null}
        <View style={styles.mainColumn}>
          <View style={styles.bodyShell}>
            <View style={[styles.breadcrumbBar, { backgroundColor: colors.cardSoft, borderBottomColor: colors.border }]}>
              <Text style={[styles.breadcrumbText, { color: colors.muted }]} numberOfLines={1}>
                {breadcrumb}
              </Text>
            </View>
            <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {loadError ? (
          <EmptyStateCard title="Data sync warning" subtitle={loadError} colors={colors} />
        ) : null}

        {tab === 'dashboard' && (
          <View style={styles.grid}>
            <SupportWaitingCarousel
              items={waitingSupportQueue}
              colors={colors}
              onOpenChat={openAdminChatWithUser}
              onViewAll={() => handleTabChange('users', null, 'help', null)}
            />

            <View style={[styles.wideCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.quickActionRow}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Operations command center</Text>
                <View style={styles.inlineRow}>
                  <Zap size={14} color={colors.accentStrong} />
                  <Text style={[styles.small, { color: colors.muted }]}>Speed mode</Text>
                </View>
              </View>
              <Text style={[styles.small, { color: colors.muted, marginTop: 6 }]}>
                Throughput: {counts?.events24h ?? 0} events / 24h | Moderation load: {counts?.pendingReports ?? 0} pending | Engagement posts: {dropAnalytics?.engagement?.posts ?? 0}
              </Text>
            </View>

            {[
              { label: 'Users', value: counts?.users, Icon: Users },
              { label: 'Pending reports', value: counts?.pendingReports, Icon: Flag },
              { label: 'Events 24h', value: counts?.events24h, Icon: Activity },
              { label: 'Drops 24h', value: counts?.drops24h, Icon: FileText },
              { label: 'Active users', value: counts?.activeUsersToday, Icon: UserCheck },
              { label: 'AI review pending', value: counts?.aiReviewPending, Icon: Bot },
            ].map(({ label, value, Icon }) => (
              <View key={label} style={[styles.card, styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.metricHeader}>
                  <Text style={[styles.small, { color: colors.muted }]}>{label}</Text>
                  <View style={[styles.metricIconWrap, { borderColor: colors.border, backgroundColor: colors.cardSoft }]}>
                    <Icon size={15} color={colors.accentStrong} />
                  </View>
                </View>
                <Text style={[styles.metric, { color: colors.text }]}>{value ?? '-'}</Text>
              </View>
            ))}

            <View style={[styles.wideCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Funnel ({funnel?.window || '-'})</Text>
              <Text style={[styles.small, { color: colors.muted }]}>
                Signups {funnel?.signups ?? '-'} | Sessions {funnel?.activeSessions ?? '-'} | Drops {funnel?.dropsCreated ?? '-'} | Reports {funnel?.reportsCreated ?? '-'}
              </Text>
            </View>

            <View style={[styles.wideCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.quickActionRow}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Engagement ({dropAnalytics?.engagement?.window || '-'})</Text>
                <Gauge size={16} color={colors.accentStrong} />
              </View>
              <Text style={[styles.small, { color: colors.muted, marginTop: 6 }]}>
                Likes {dropAnalytics?.engagement?.likes ?? '-'} | Replies {dropAnalytics?.engagement?.replies ?? '-'} | Saves {dropAnalytics?.engagement?.saves ?? '-'} | Posts {dropAnalytics?.engagement?.posts ?? '-'}
              </Text>
            </View>

            <View style={[styles.wideCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.quickActionRow}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Live app status (drops, explore, chats, voice)</Text>
                <View style={[styles.inlineRow, { flexWrap: 'wrap' }]}>
                  {(['24h', '7d', '30d', '90d'] as const).map((r) => (
                    <Pressable
                      key={r}
                      style={[
                        styles.controlChip,
                        { borderColor: colors.border, backgroundColor: liveStatusRange === r ? colors.accent : colors.cardSoft },
                      ]}
                      onPress={() => setLiveStatusRange(r)}
                    >
                      <Text style={[styles.controlChipText, { color: liveStatusRange === r ? '#fff' : colors.text }]}>{r}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <Text style={[styles.small, { color: colors.muted, marginTop: 4 }]}>
                Refreshes every 15s while you stay on Dashboard. Active voice rooms:{' '}
                {liveStatus?.live != null ? String(liveStatus.live.activeVoiceRoomsNow) : '—'}
              </Text>
              {liveStatus?.modules ? (
                <View style={[styles.grid, { marginTop: 10 }]}>
                  {(
                    [
                      { label: 'Drops (posts created)', mod: liveStatus.modules.drops, color: '#E66239' },
                      { label: 'Explore (analytics: explore / discover*)', mod: liveStatus.modules.explore, color: '#6f42c1' },
                      { label: 'Chats (messages sent)', mod: liveStatus.modules.chats, color: '#2563eb' },
                      { label: 'Voice rooms (sessions started)', mod: liveStatus.modules.voiceRooms, color: '#16a34a' },
                    ] as const
                  ).map(({ label, mod, color }) => (
                    <View
                      key={label}
                      style={[
                        styles.card,
                        {
                          minWidth: 200,
                          flex: 1,
                          padding: 12,
                          backgroundColor: colors.cardSoft,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.small, { color: colors.muted, fontWeight: '700' }]}>{label}</Text>
                      <Text style={[styles.metric, { color: colors.text, fontSize: 20 }]}>{(mod?.total ?? 0).toLocaleString()}</Text>
                      <Text style={[styles.small, { color: colors.muted }]}>{liveSpeedLabel(mod?.speedPct)}</Text>
                      <LiveSparkBars values={(mod?.series ?? []).map((p) => p.value)} color={color} />
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={[styles.small, { color: colors.muted, marginTop: 8 }]}>
                  No live status yet — your API may not have `/api/admin/analytics/live-status` on this build, the request failed, or the server is unreachable. Use Refresh. Point the app at the same Circle API (see circle env).
                </Text>
              )}
            </View>
          </View>
        )}

        {tab === 'studio' && sessionUserId ? (
          <AdminStudioPanel sessionUserId={sessionUserId} colors={colors} onReload={refresh} />
        ) : null}

        {tab === 'reports' && (
          <View style={styles.stack}>
            <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.panelLabel, { color: colors.muted }]}>Reports controls</Text>
              <View style={styles.actionsWrap}>
                {(['all', 'pending', 'resolved', 'rejected'] as const).map((status) => (
                  <Pressable
                    key={status}
                    style={[styles.controlChip, { borderColor: colors.border, backgroundColor: reportStatusFilter === status ? colors.accent : colors.cardSoft }]}
                    onPress={() => setReportStatusFilter(status)}
                  >
                    <Text style={[styles.controlChipText, { color: reportStatusFilter === status ? '#fff' : colors.text }]}>{status}</Text>
                  </Pressable>
                ))}
                <Pressable
                  style={[styles.controlChip, { borderColor: colors.border, backgroundColor: colors.cardSoft }]}
                  onPress={() => setReportSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                >
                  <Text style={[styles.controlChipText, { color: colors.text }]}>Sort: {reportSortDir === 'desc' ? 'newest' : 'oldest'}</Text>
                </Pressable>
              </View>
            </View>
            {busy && !visibleReports.length ? <LoadingStateCard label="Loading reports..." colors={colors} /> : null}
            {!busy && !visibleReports.length ? (
              <EmptyStateCard title="No reports in this filter" subtitle="Try a different status or refresh." colors={colors} />
            ) : null}
            {visibleReports.map((r) => (
              <View key={r.id} style={[styles.card, styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.listRowTop}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>{r.reason}</Text>
                  <View style={[styles.statusPill, { borderColor: colors.border, backgroundColor: r.status === 'pending' ? '#fee2e2' : colors.cardSoft }]}>
                    <Text style={[styles.statusPillText, { color: r.status === 'pending' ? colors.danger : colors.muted }]}>{r.status}</Text>
                  </View>
                </View>
                <Text style={[styles.small, styles.listMeta, { color: colors.muted }]}>
                  {r.target_type}:{r.target_id} | {fmt(r.created_at)}
                </Text>
                {r.details ? <Text style={[styles.bodyText, { color: colors.text }]}>{r.details}</Text> : null}
                {r.status === 'pending' && sessionUserId ? (
                  <View style={styles.actions}>
                    <Pressable style={[styles.actionBtn, { backgroundColor: colors.ok }]} onPress={() => void withRefresh(() => postAdminModerationReportAction(sessionUserId, r.id, 'resolved'))}>
                      <Text style={styles.actionText}>Resolve</Text>
                    </Pressable>
                    <Pressable style={[styles.actionBtn, { backgroundColor: colors.neutralBtnAlt }]} onPress={() => void withRefresh(() => postAdminModerationReportAction(sessionUserId, r.id, 'rejected'))}>
                      <Text style={styles.actionText}>Reject</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        )}

        {tab === 'users' && (
          <View style={styles.stack}>
            {usersSection === 'dashboard' ? (
              <>
                <View style={styles.grid}>
                  {[
                    ['Total users', userStats.total],
                    ['Active', userStats.active],
                    ['Suspended / non-active', userStats.suspended],
                    ['Paid (licensed)', userStats.paid],
                    ['Free active', userStats.free],
                    ['Flagged', userStats.flagged],
                    ['Help (user waiting)', userStats.helpOpen],
                    ['Admins', userStats.admins],
                    ['Superadmins', userStats.superadmins],
                  ].map(([label, value]) => (
                    <View key={String(label)} style={[styles.card, styles.metricCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                      <Text style={[styles.small, { color: colors.muted }]}>{label}</Text>
                      <Text style={[styles.metric, { color: colors.text }]}>{value}</Text>
                    </View>
                  ))}
                </View>
                {userInsights ? (
                  <View style={styles.grid}>
                    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, minWidth: 200 }]}>
                      <Text style={[styles.sectionTitle, { color: colors.text }]}>Top countries</Text>
                      <LiveSparkBars
                        values={(userInsights.topCountries.length ? userInsights.topCountries : [{ count: 0 }]).map((x) => x.count)}
                        color={colors.accent}
                      />
                      <Text style={[styles.small, { color: colors.muted, marginTop: 6 }]}>
                        {userInsights.topCountries.slice(0, 6).map((x) => `${x.key}: ${x.count}`).join(' · ') || '—'}
                      </Text>
                    </View>
                    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, minWidth: 200 }]}>
                      <Text style={[styles.sectionTitle, { color: colors.text }]}>Top languages</Text>
                      <LiveSparkBars
                        values={(userInsights.topLanguages.length ? userInsights.topLanguages : [{ count: 0 }]).map((x) => x.count)}
                        color={colors.warnBtn}
                      />
                      <Text style={[styles.small, { color: colors.muted, marginTop: 6 }]}>
                        {userInsights.topLanguages.slice(0, 6).map((x) => `${x.key}: ${x.count}`).join(' · ') || '—'}
                      </Text>
                    </View>
                    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, minWidth: 200 }]}>
                      <Text style={[styles.sectionTitle, { color: colors.text }]}>Device class (90d)</Text>
                      <LiveSparkBars
                        values={(userInsights.deviceSplit.length ? userInsights.deviceSplit : [{ count: 0 }]).map((x) => x.count)}
                        color={colors.ok}
                      />
                      <Text style={[styles.small, { color: colors.muted, marginTop: 6 }]}>
                        {userInsights.deviceSplit.map((x) => `${x.key}: ${x.count}`).join(' · ') || '—'}
                      </Text>
                    </View>
                  </View>
                ) : null}
                {helpQueuePreview.length ? (
                  <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={styles.listRowTop}>
                      <Text style={[styles.sectionTitle, { color: colors.text }]}>Help queue</Text>
                      <Pressable onPress={() => handleTabChange('users', null, 'help', null)}>
                        <Text style={[styles.small, styles.linkCellText, { color: colors.accentStrong }]}>Open full queue</Text>
                      </Pressable>
                    </View>
                    {helpQueuePreview.map((row) => (
                      <View key={row.userId} style={styles.tableBodyRow}>
                        <Text style={[styles.small, { color: colors.text, flex: 1.2, fontWeight: '700' }]}>{row.displayName}</Text>
                        <Text numberOfLines={1} style={[styles.small, { color: colors.muted, flex: 1.4 }]}>
                          {row.lastMessageText || '—'}
                        </Text>
                        <Text style={[styles.small, { color: row.unreadCount > 0 ? colors.danger : colors.muted, flex: 0.5 }]}>{row.unreadCount}</Text>
                        <Pressable style={[styles.smallAction, { backgroundColor: colors.accent, alignSelf: 'center' }]} onPress={() => openAdminChatWithUser(row.userId)}>
                          <Text style={styles.actionText}>Open</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : null}
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 8 }]}>Recent user state</Text>
                  {(users.slice(0, 8) || []).map((u) => (
                    <View key={`state-${u.userId}`} style={styles.tableBodyRow}>
                      <Text style={[styles.small, { color: colors.text, flex: 1.5, fontWeight: '700' }]}>{u.displayName}</Text>
                      <View style={{ flex: 1.6, minWidth: 0 }}>
                        {u.email ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="View email"
                            onPress={() => setActiveEmail({ userId: u.userId, email: u.email || '' })}
                          >
                            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.small, styles.linkCellText, { color: colors.muted }]}>
                              {u.email}
                            </Text>
                          </Pressable>
                        ) : (
                          <Text style={[styles.small, { color: colors.muted }]}>-</Text>
                        )}
                      </View>
                      <Text style={[styles.small, { color: u.accountStatus === 'active' ? colors.ok : colors.danger, flex: 1 }]}>{u.accountStatus}</Text>
                      <Text style={[styles.small, { color: colors.muted, flex: 1.3 }]}>{(u.roles || []).join(', ') || 'none'}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            {usersSection === 'create' ? (
              <>
                <View style={[styles.card, styles.fullPageTableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.listRowTop}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Admin Accounts</Text>
                    <Pressable
                      style={[styles.iconBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
                      onPress={() => setShowCreateAdminForm((prev) => !prev)}
                    >
                      <Plus size={15} color="#ffffff" />
                    </Pressable>
                  </View>
                  {showCreateAdminForm ? (
                    <View style={[styles.quickActionBar, { backgroundColor: colors.cardSoft, borderColor: colors.border, marginBottom: 10 }]}>
                      <TextInput placeholder="Display name" placeholderTextColor={colors.muted} value={newAdminName} onChangeText={setNewAdminName} style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]} />
                      <TextInput placeholder="Email" placeholderTextColor={colors.muted} autoCapitalize="none" value={newAdminEmail} onChangeText={setNewAdminEmail} style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]} />
                      <TextInput placeholder="Temp password (min 8 with A,a,1,symbol)" placeholderTextColor={colors.muted} secureTextEntry value={newAdminPassword} onChangeText={setNewAdminPassword} style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]} />
                      <View style={styles.actionsWrap}>
                        <Pressable
                          style={[styles.smallAction, { backgroundColor: colors.accent }]}
                          onPress={() =>
                            sessionUserId
                              ? void withRefresh(async () => {
                                  const out = await createAdminUserFromDashboard(sessionUserId, { displayName: newAdminName, email: newAdminEmail, password: newAdminPassword });
                                  setNewAdminName('');
                                  setNewAdminEmail('');
                                  setNewAdminPassword('');
                                  setShowCreateAdminForm(false);
                                  Alert.alert('Admin created', out ? `User ID: ${out.userId}\nCircle ID: ${out.circleId}\nEmail: ${out.email}` : 'Admin account created.');
                                })
                              : undefined
                          }
                        >
                          <Text style={styles.actionText}>Create Admin</Text>
                        </Pressable>
                        <Pressable style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]} onPress={() => setShowCreateAdminForm(false)}>
                          <Text style={styles.actionText}>Cancel</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.tableHeadRow}>
                    <Text style={[styles.tableHeadCell, styles.userColName, { color: colors.muted }]}>Name</Text>
                    <Text style={[styles.tableHeadCell, styles.userColEmail, { color: colors.muted }]}>Email</Text>
                    <Text style={[styles.tableHeadCell, styles.userColStatus, { color: colors.muted }]}>Status</Text>
                    <Text style={[styles.tableHeadCell, styles.userColRoles, { color: colors.muted }]}>Roles</Text>
                    <Text style={[styles.tableHeadCell, styles.userColCreated, { color: colors.muted }]}>Created</Text>
                    <Text style={[styles.tableHeadCell, styles.userColActions, { color: colors.muted }]}>User ID</Text>
                  </View>
                  {!adminUsers.length ? (
                    <EmptyStateCard title="No admin accounts" subtitle="Create one using the form above." colors={colors} />
                  ) : (
                    adminUsers.map((u, idx) => (
                      <View key={`admin-${u.userId}`} style={[styles.tableBodyRow, idx % 2 === 1 ? styles.tableRowAlt : null]}>
                        <Text style={[styles.small, styles.userColName, { color: colors.text, fontWeight: '700' }]}>{u.displayName}</Text>
                        <View style={[styles.userColEmail, styles.emailCellWrap]}>
                          {u.email ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="View email"
                              onPress={() => setActiveEmail({ userId: u.userId, email: u.email || '' })}
                            >
                              <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.small, styles.linkCellText, { color: colors.text }]}>
                                {u.email}
                              </Text>
                            </Pressable>
                          ) : (
                            <Text style={[styles.small, { color: colors.muted }]}>-</Text>
                          )}
                        </View>
                        <Text style={[styles.small, styles.userColStatus, { color: u.accountStatus === 'active' ? colors.ok : colors.danger }]}>{u.accountStatus}</Text>
                        <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.small, styles.userColRoles, { color: colors.muted }]}>{(u.roles || []).join(', ') || 'none'}</Text>
                        <Text style={[styles.small, styles.userColCreated, { color: colors.muted }]}>{fmtCompact(u.createdAt)}</Text>
                        <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.small, styles.userColActions, { color: colors.muted }]}>{u.userId}</Text>
                      </View>
                    ))
                  )}
                </View>
              </>
            ) : null}

            {userSegmentListMode ? (
              <>
                {busy && !visibleUsers.length ? <LoadingStateCard label="Loading users..." colors={colors} /> : null}
                {!busy && !visibleUsers.length ? <EmptyStateCard title="No users found" subtitle="Adjust search or filters." colors={colors} /> : null}
                {!!visibleUsers.length ? (
                  <View style={[styles.card, styles.fullPageTableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={styles.listRowTop}>
                      <Text style={[styles.sectionTitle, { color: colors.text }]}>{userDirectoryTitle}</Text>
                      <View style={[styles.searchRow, styles.directoryHeaderSearch]}>
                        <Search size={14} color={colors.muted} />
                        <TextInput
                          placeholder="Search users..."
                          placeholderTextColor={colors.muted}
                          value={searchUsers}
                          onChangeText={setSearchUsers}
                          onSubmitEditing={() => void refresh()}
                          style={[styles.input, styles.searchInput, styles.directoryHeaderSearchInput, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
                        />
                      </View>
                      <Pressable
                        style={[styles.iconBtn, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}
                        onPress={() => void refresh()}
                      >
                        <RefreshCw size={14} color={colors.accentStrong} />
                      </Pressable>
                    </View>
                    <View style={styles.tableHeadRow}>
                      <Text style={[styles.tableHeadCell, styles.userColName, { color: colors.muted }]}>Name</Text>
                      <Text style={[styles.tableHeadCell, styles.userColEmail, { color: colors.muted }]}>Email</Text>
                      <Text style={[styles.tableHeadCell, styles.userColStatus, { color: colors.muted }]}>Status</Text>
                      <Text style={[styles.tableHeadCell, styles.userColRoles, { color: colors.muted }]}>Roles</Text>
                      <Text style={[styles.tableHeadCell, styles.userColCreated, { color: colors.muted }]}>Created</Text>
                      <Text style={[styles.tableHeadCell, styles.userColActions, { color: colors.muted }]}>Actions</Text>
                    </View>
                    {visibleUsers.map((u, idx) => (
                      <View key={u.userId} style={[styles.tableBodyRow, idx % 2 === 1 ? styles.tableRowAlt : null]}>
                        <View style={styles.userColName}>
                          <Pressable onPress={() => handleTabChange('users', null, 'user', u.userId)}>
                            <Text style={[styles.small, styles.linkCellText, { color: colors.text, fontWeight: '700' }]}>{u.displayName}</Text>
                          </Pressable>
                          <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.small, { color: colors.muted }]}>{u.userId}</Text>
                          {usersSection === 'flagged' && u.flagReason ? (
                            <Text numberOfLines={2} style={[styles.small, { color: colors.danger, marginTop: 2 }]}>
                              {u.flagReason}
                            </Text>
                          ) : null}
                          <Text numberOfLines={1} style={[styles.small, { color: colors.muted, marginTop: 2 }]}>
                            {u.country || '—'} · {u.translationLang || '—'}
                            {u.paid ? ' · paid' : ''}
                          </Text>
                        </View>
                        <View style={[styles.userColEmail, { minWidth: 0 }]}>
                          {u.email ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="View email"
                              onPress={() => setActiveEmail({ userId: u.userId, email: u.email || '' })}
                            >
                              <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.small, styles.linkCellText, { color: colors.muted }]}>
                                {u.email}
                              </Text>
                            </Pressable>
                          ) : (
                            <Text style={[styles.small, { color: colors.muted }]}>-</Text>
                          )}
                        </View>
                        <Text numberOfLines={1} style={[styles.small, styles.userColStatus, { color: u.accountStatus === 'active' ? colors.ok : colors.danger }]}>{u.accountStatus}</Text>
                        <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.small, styles.userColRoles, { color: colors.muted }]}>{(u.roles || []).join(', ') || 'none'}</Text>
                        <Text numberOfLines={1} style={[styles.small, styles.userColCreated, { color: colors.muted }]}>{fmtCompact(u.createdAt)}</Text>
                        {sessionUserId ? (
                          <View style={[styles.userActionMenuWrap, styles.userColActions]}>
                            <Pressable
                              style={[styles.smallAction, { backgroundColor: colors.neutralBtn, alignSelf: 'flex-start' }]}
                              onPress={() =>
                                setOpenUserActionMenuId((prev) => (prev === u.userId ? null : u.userId))
                              }
                            >
                              <Text style={styles.actionText}>Actions</Text>
                            </Pressable>
                            {openUserActionMenuId === u.userId ? (
                              <View style={[styles.userActionDropdown, { backgroundColor: colors.card, borderColor: colors.border }]}>
                                {u.email ? (
                                  <Pressable
                                    style={styles.userActionDropdownItem}
                                    onPress={() => {
                                      setOpenUserActionMenuId(null);
                                      setActiveEmail({ userId: u.userId, email: u.email || '' });
                                    }}
                                  >
                                    <Text style={[styles.small, { color: colors.text }]}>View email</Text>
                                  </Pressable>
                                ) : null}
                                <Pressable style={styles.userActionDropdownItem} onPress={() => { setOpenUserActionMenuId(null); void withRefresh(() => postAdminUserAction(sessionUserId, u.userId, 'suspend')); }}>
                                  <Text style={[styles.small, { color: colors.text }]}>Suspend</Text>
                                </Pressable>
                                <Pressable style={styles.userActionDropdownItem} onPress={() => { setOpenUserActionMenuId(null); void withRefresh(() => postAdminUserAction(sessionUserId, u.userId, 'unsuspend')); }}>
                                  <Text style={[styles.small, { color: colors.text }]}>Unsuspend</Text>
                                </Pressable>
                                <Pressable style={styles.userActionDropdownItem} onPress={() => { setOpenUserActionMenuId(null); void withRefresh(() => postAdminUserWarn(sessionUserId, u.userId, 'Please review community guidelines.')); }}>
                                  <Text style={[styles.small, { color: colors.text }]}>Warn</Text>
                                </Pressable>
                                <Pressable style={styles.userActionDropdownItem} onPress={() => { setOpenUserActionMenuId(null); void withRefresh(() => postAdminUserPostingMute(sessionUserId, u.userId, Date.now() + 24 * 3600 * 1000)); }}>
                                  <Text style={[styles.small, { color: colors.text }]}>Mute 24h</Text>
                                </Pressable>
                                <Pressable style={styles.userActionDropdownItem} onPress={() => { setOpenUserActionMenuId(null); void withRefresh(() => postAdminRoleUpdate(sessionUserId, u.userId, 'admin', 'grant')); }}>
                                  <Text style={[styles.small, { color: colors.text }]}>Grant Admin</Text>
                                </Pressable>
                                <Pressable style={styles.userActionDropdownItem} onPress={() => { setOpenUserActionMenuId(null); void withRefresh(() => postAdminRoleUpdate(sessionUserId, u.userId, 'admin', 'revoke')); }}>
                                  <Text style={[styles.small, { color: colors.text }]}>Revoke Admin</Text>
                                </Pressable>
                                <Pressable
                                  style={styles.userActionDropdownItem}
                                  onPress={() => {
                                    setOpenUserActionMenuId(null);
                                    void withRefresh(() => postAdminUserFlag(sessionUserId, u.userId, 'Flagged from directory'));
                                  }}
                                >
                                  <Text style={[styles.small, { color: colors.text }]}>Flag user</Text>
                                </Pressable>
                                <Pressable
                                  style={styles.userActionDropdownItem}
                                  onPress={() => {
                                    setOpenUserActionMenuId(null);
                                    void withRefresh(() => deleteAdminUserFlag(sessionUserId, u.userId));
                                  }}
                                >
                                  <Text style={[styles.small, { color: colors.text }]}>Clear flag</Text>
                                </Pressable>
                              </View>
                            ) : null}
                          </View>
                        ) : (
                          <View style={styles.userColActions} />
                        )}
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}

            {usersSection === 'help' ? (
              <>
                {busy && !supportQueue.length ? <LoadingStateCard label="Loading help queue..." colors={colors} /> : null}
                {!busy && !supportQueue.length ? (
                  <EmptyStateCard title="No support threads" subtitle="Threads appear when users message support." colors={colors} />
                ) : null}
                {!!supportQueue.length ? (
                  <View style={[styles.card, styles.fullPageTableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={styles.listRowTop}>
                      <Text style={[styles.sectionTitle, { color: colors.text }]}>Help queue</Text>
                      <Pressable style={[styles.iconBtn, { backgroundColor: colors.cardSoft, borderColor: colors.border }]} onPress={() => void refresh()}>
                        <RefreshCw size={14} color={colors.accentStrong} />
                      </Pressable>
                    </View>
                    {supportQueue.map((row) => (
                      <View key={row.chatId} style={[styles.card, styles.listCard, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                        <View style={styles.listRowTop}>
                          <Text style={[styles.sectionTitle, { color: colors.text }]}>{row.displayName}</Text>
                          <Text style={[styles.small, { color: colors.muted }]}>{fmt(row.lastActivityAt)}</Text>
                        </View>
                        <Text style={[styles.small, { color: colors.muted }]}>Unread from user after last staff reply: {row.unreadCount}</Text>
                        <Text numberOfLines={2} style={[styles.bodyText, { color: colors.text, marginTop: 4 }]}>
                          {row.lastMessageText || '—'}
                        </Text>
                        <View style={[styles.actionsWrap, { marginTop: 8 }]}>
                          <Pressable style={[styles.smallAction, { backgroundColor: colors.accent }]} onPress={() => openAdminChatWithUser(row.userId)}>
                            <Text style={styles.actionText}>Open chat</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}

            {usersSection === 'user' ? (
              <View style={[styles.card, styles.fullPageTableCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.listRowTop}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>User Details</Text>
                  <Pressable style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]} onPress={() => handleTabChange('users', null, 'directory', null)}>
                    <Text style={styles.actionText}>Back to Directory</Text>
                  </Pressable>
                </View>
                {selectedUserId ? (
                  <>
                    <View style={styles.actionsWrap}>
                      <Pressable style={[styles.smallAction, { backgroundColor: colors.accent }]} onPress={() => openAdminChatWithUser(selectedUserId)}>
                        <Text style={styles.actionText}>Chat User</Text>
                      </Pressable>
                      <Pressable style={[styles.smallAction, { backgroundColor: colors.infoBtn }]} onPress={() => downloadUserUsageJson()}>
                        <Text style={styles.actionText}>Download Usage JSON</Text>
                      </Pressable>
                    </View>
                    {sessionUserId ? (
                      <View style={[styles.quickActionBar, { backgroundColor: colors.cardSoft, borderColor: colors.border, marginTop: 10 }]}>
                        <Text style={[styles.small, { color: colors.muted }]}>Admin flag</Text>
                        {selectedUserRow?.flagReason ? (
                          <Text style={[styles.small, { color: colors.danger, marginTop: 4 }]}>Active: {selectedUserRow.flagReason}</Text>
                        ) : null}
                        <TextInput
                          placeholder="Reason (optional)"
                          placeholderTextColor={colors.muted}
                          value={flagReasonDraft}
                          onChangeText={setFlagReasonDraft}
                          style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border, marginTop: 6 }]}
                        />
                        <View style={[styles.actionsWrap, { marginTop: 8 }]}>
                          <Pressable
                            style={[styles.smallAction, { backgroundColor: colors.amberBtn }]}
                            onPress={() =>
                              sessionUserId && selectedUserId
                                ? void withRefresh(async () => {
                                    await postAdminUserFlag(sessionUserId, selectedUserId, flagReasonDraft || 'Flagged');
                                    setFlagReasonDraft('');
                                  })
                                : undefined
                            }
                          >
                            <Text style={styles.actionText}>Flag</Text>
                          </Pressable>
                          <Pressable
                            style={[styles.smallAction, { backgroundColor: colors.neutralBtnAlt }]}
                            onPress={() =>
                              sessionUserId && selectedUserId
                                ? void withRefresh(() => deleteAdminUserFlag(sessionUserId, selectedUserId))
                                : undefined
                            }
                          >
                            <Text style={styles.actionText}>Clear flag</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : null}
                    <Text style={[styles.small, { color: colors.muted, marginTop: 6 }]}>User ID: {selectedUserId}</Text>
                    <View style={[styles.inlineRow, { flexWrap: 'wrap', marginTop: 4 }]}>
                      <Text style={[styles.small, { color: colors.muted }]}>{selectedUserRow?.displayName || 'User'} | </Text>
                      {selectedUserRow?.email ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="View email"
                          onPress={() =>
                            selectedUserId && selectedUserRow.email
                              ? setActiveEmail({ userId: selectedUserId, email: selectedUserRow.email })
                              : undefined
                          }
                        >
                          <Text style={[styles.small, styles.linkCellText, { color: colors.text }]}>{selectedUserRow.email}</Text>
                        </Pressable>
                      ) : (
                        <Text style={[styles.small, { color: colors.muted }]}>-</Text>
                      )}
                      <Text style={[styles.small, { color: colors.muted }]}> | {selectedUserRow?.accountStatus || '-'}</Text>
                    </View>
                    <View style={styles.grid}>
                      <View style={[styles.card, styles.metricCard, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                        <Text style={[styles.small, { color: colors.muted }]}>Posts</Text>
                        <Text style={[styles.metric, { color: colors.text }]}>{selectedUserDropsStats?.postCount ?? '-'}</Text>
                      </View>
                      <View style={[styles.card, styles.metricCard, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                        <Text style={[styles.small, { color: colors.muted }]}>Warnings</Text>
                        <Text style={[styles.metric, { color: colors.text }]}>{selectedUserDropsStats?.warningCount ?? '-'}</Text>
                      </View>
                      <View style={[styles.card, styles.metricCard, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                        <Text style={[styles.small, { color: colors.muted }]}>Reports as target</Text>
                        <Text style={[styles.metric, { color: colors.text }]}>{selectedUserDropsStats?.reportsAsTarget ?? '-'}</Text>
                      </View>
                      <View style={[styles.card, styles.metricCard, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                        <Text style={[styles.small, { color: colors.muted }]}>Total media files</Text>
                        <Text style={[styles.metric, { color: colors.text }]}>{selectedUserStorageUsage?.totalFiles ?? '-'}</Text>
                      </View>
                      <View style={[styles.card, styles.metricCard, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                        <Text style={[styles.small, { color: colors.muted }]}>Approx storage bytes</Text>
                        <Text style={[styles.metric, { color: colors.text }]}>{selectedUserStorageUsage?.approxStoredBytes ?? '-'}</Text>
                      </View>
                    </View>
                    <View style={[styles.card, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                      <Text style={[styles.sectionTitle, { color: colors.text }]}>Storage Buckets</Text>
                      <Text style={[styles.small, { color: colors.muted, marginTop: 6 }]}>
                        Messages: {selectedUserStorageUsage?.buckets?.messages?.files ?? 0} files / {selectedUserStorageUsage?.buckets?.messages?.approxBytes ?? 0} bytes
                      </Text>
                      <Text style={[styles.small, { color: colors.muted }]}>
                        Feed posts: {selectedUserStorageUsage?.buckets?.feedPosts?.files ?? 0} files / {selectedUserStorageUsage?.buckets?.feedPosts?.approxBytes ?? 0} bytes
                      </Text>
                      <Text style={[styles.small, { color: colors.muted }]}>
                        Posts: {selectedUserStorageUsage?.buckets?.posts?.files ?? 0} files / {selectedUserStorageUsage?.buckets?.posts?.approxBytes ?? 0} bytes
                      </Text>
                    </View>
                  </>
                ) : (
                  <EmptyStateCard title="No user selected" subtitle="Open a user from User Directory." colors={colors} />
                )}
              </View>
            ) : null}

          </View>
        )}

        {tab === 'content' && (
          <View style={styles.stack}>
            <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.panelLabel, { color: colors.muted }]}>Content queue controls</Text>
              <View style={styles.actionsWrap}>
                {(['all', 'urgent', 'normal'] as const).map((priority) => (
                  <Pressable key={priority} style={[styles.controlChip, { borderColor: colors.border, backgroundColor: contentPriorityFilter === priority ? colors.accent : colors.cardSoft }]} onPress={() => setContentPriorityFilter(priority)}>
                    <Text style={[styles.controlChipText, { color: contentPriorityFilter === priority ? '#fff' : colors.text }]}>{priority}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Drops Moderation Queue</Text>
            {busy && !visibleDropsQueue.length ? <LoadingStateCard label="Loading queue..." colors={colors} /> : null}
            {!busy && !visibleDropsQueue.length ? <EmptyStateCard title="No drops in this queue" subtitle="Queue is clear for this priority filter." colors={colors} /> : null}
            {visibleDropsQueue.map((d) => (
              <View key={d.id} style={[styles.card, styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.listRowTop}>
                  <Text style={[styles.small, { color: colors.muted }]}>{d.author_display_name} | {d.post_type}</Text>
                  <View style={[styles.statusPill, { borderColor: colors.border, backgroundColor: Number(d.pending_reports || 0) >= 3 ? '#fee2e2' : colors.cardSoft }]}>
                    <Text style={[styles.statusPillText, { color: Number(d.pending_reports || 0) >= 3 ? colors.danger : colors.muted }]}>reports {d.pending_reports}</Text>
                  </View>
                </View>
                <Text style={[styles.bodyText, { color: colors.text }]} numberOfLines={4}>{d.text || '(no text)'}</Text>
                {sessionUserId ? (
                  <View style={styles.actionsWrap}>
                    <Pressable style={[styles.smallAction, { backgroundColor: colors.ok }]} onPress={() => void withRefresh(() => postDropModerationUpdate(sessionUserId, d.id, { moderationState: 'ok', reachState: 'normal' }))}><Text style={styles.actionText}>Set OK</Text></Pressable>
                    <Pressable style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]} onPress={() => void withRefresh(() => postDropModerationUpdate(sessionUserId, d.id, { moderationState: 'review' }))}><Text style={styles.actionText}>Review</Text></Pressable>
                    <Pressable style={[styles.smallAction, { backgroundColor: colors.danger }]} onPress={() => void withRefresh(() => postDropModerationUpdate(sessionUserId, d.id, { moderationState: 'blocked', reachState: 'frozen' }))}><Text style={styles.actionText}>Block</Text></Pressable>
                  </View>
                ) : null}
              </View>
            ))}

            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 8 }]}>AI Review Queue</Text>
            {!busy && !aiQueue.length ? <EmptyStateCard title="AI queue is empty" subtitle="No pending model flags right now." colors={colors} /> : null}
            {aiQueue.map((i) => (
              <View key={i.id} style={[styles.card, styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.listRowTop}>
                  <Text style={[styles.small, { color: colors.muted }]}>score {Number(i.score || 0).toFixed(2)} | {i.kind}</Text>
                  <Text style={[styles.small, { color: colors.muted }]}>{i.author_name}</Text>
                </View>
                <Text style={[styles.bodyText, { color: colors.text }]} numberOfLines={3}>{i.post_preview || '(no preview)'}</Text>
                {sessionUserId ? (
                  <View style={styles.actions}>
                    <Pressable style={[styles.actionBtn, { backgroundColor: colors.neutralBtnAlt }]} onPress={() => void withRefresh(() => postDropsAiReviewResolve(sessionUserId, i.id, 'dismissed'))}><Text style={styles.actionText}>Dismiss</Text></Pressable>
                    <Pressable style={[styles.actionBtn, { backgroundColor: colors.ok }]} onPress={() => void withRefresh(() => postDropsAiReviewResolve(sessionUserId, i.id, 'confirmed'))}><Text style={styles.actionText}>Confirm</Text></Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        )}

        {tab === 'circles' && (
          <View style={styles.stack}>
            {!isCircleDetailPage ? (
              <>
                <Text style={[styles.panelLabel, { color: colors.muted }]}>Circle directory</Text>
                <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.searchRow}>
                    <Search size={14} color={colors.muted} />
                    <TextInput placeholder="Search circles..." placeholderTextColor={colors.muted} value={searchCircles} onChangeText={setSearchCircles} onSubmitEditing={() => void refresh()} style={[styles.input, styles.searchInput, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]} />
                  </View>
                  <View style={styles.actionsWrap}>
                    {(['order', 'members', 'title'] as const).map((sortBy) => (
                      <Pressable key={sortBy} style={[styles.controlChip, { borderColor: colors.border, backgroundColor: circleSortBy === sortBy ? colors.accent : colors.cardSoft }]} onPress={() => setCircleSortBy(sortBy)}>
                        <Text style={[styles.controlChipText, { color: circleSortBy === sortBy ? '#fff' : colors.text }]}>sort {sortBy}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={[styles.card, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>Create circle</Text>
                  <TextInput placeholder="Title" placeholderTextColor={colors.muted} value={newCircleTitle} onChangeText={setNewCircleTitle} style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]} />
                  <TextInput placeholder="Slug (optional)" placeholderTextColor={colors.muted} value={newCircleSlug} onChangeText={setNewCircleSlug} style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]} />
                  <Pressable style={[styles.smallAction, { backgroundColor: colors.accent, alignSelf: 'flex-start' }]} onPress={() => (sessionUserId ? void withRefresh(async () => {
                    await createAdminCircle(sessionUserId, { title: newCircleTitle, slug: newCircleSlug || undefined });
                    setNewCircleTitle('');
                    setNewCircleSlug('');
                  }) : undefined)}>
                    <Text style={styles.actionText}>Create</Text>
                  </Pressable>
                </View>

                {busy && !visibleCircles.length ? <LoadingStateCard label="Loading circles..." colors={colors} /> : null}
                {!busy && !visibleCircles.length ? <EmptyStateCard title="No circles found" subtitle="Try another search query or sort mode." colors={colors} /> : null}
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 8 }]}>Circles table</Text>
                  <View style={styles.tableHeadRow}>
                    <Text style={[styles.tableHeadCell, { color: colors.muted, flex: 2.2 }]}>Circle</Text>
                    <Text style={[styles.tableHeadCell, { color: colors.muted, flex: 1 }]}>Members</Text>
                    <Text style={[styles.tableHeadCell, { color: colors.muted, flex: 1 }]}>Admins</Text>
                    <Text style={[styles.tableHeadCell, { color: colors.muted, flex: 1 }]}>Order</Text>
                    <Text style={[styles.tableHeadCell, { color: colors.muted, flex: 1.6 }]}>Actions</Text>
                  </View>
                  {visibleCircles.map((c) => (
                    <View key={c.id} style={[styles.tableBodyRow, selectedCircleId === c.id ? { backgroundColor: '#eff6ff' } : null]}>
                      <View style={{ flex: 2.2 }}>
                        <Text style={[styles.small, { color: colors.text, fontWeight: '700' }]}>{c.title}</Text>
                        <Text style={[styles.small, { color: colors.muted }]}>@{c.slug}</Text>
                      </View>
                      <Text style={[styles.small, { color: colors.text, flex: 1 }]}>{c.member_count}</Text>
                      <Text style={[styles.small, { color: colors.text, flex: 1 }]}>{c.admin_count ?? 0}</Text>
                      <Text style={[styles.small, { color: colors.text, flex: 1 }]}>{c.sort_order}</Text>
                      <View style={[styles.actionsWrap, { flex: 1.6, marginTop: 0 }]}>
                        <Pressable
                          style={[styles.smallAction, { backgroundColor: colors.accent }]}
                          onPress={() => {
                            setSelectedCircleId(c.id);
                            handleTabChange('circles', c.id);
                          }}
                        >
                          <Text style={styles.actionText}>Manage</Text>
                        </Pressable>
                        {sessionUserId ? (
                          <>
                            <Pressable style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]} onPress={() => void withRefresh(async () => { await updateAdminCircle(sessionUserId, c.id, { sortOrder: Number(c.sort_order || 1000) + 1 }); })}>
                              <Text style={styles.actionText}>Move</Text>
                            </Pressable>
                            {c.id !== 'main' ? (
                              <Pressable style={[styles.smallAction, { backgroundColor: colors.danger }]} onPress={() => Alert.alert('Delete circle?', `${c.title} will be removed.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => void withRefresh(async () => { await deleteAdminCircle(sessionUserId, c.id); }) }])}>
                                <Text style={styles.actionText}>Delete</Text>
                              </Pressable>
                            ) : null}
                          </>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            {selectedCircle ? (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.listRowTop}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>Circle Management: {selectedCircle.title}</Text>
                  <View style={[styles.statusPill, { borderColor: colors.border, backgroundColor: colors.cardSoft }]}>
                    <Text style={[styles.statusPillText, { color: colors.muted }]}>{selectedCircle.id}</Text>
                  </View>
                </View>
                <Text style={[styles.small, styles.listMeta, { color: colors.muted }]}>
                  Assign circle admins, and set the circle profile photo (icon) shown in Explore.
                </Text>
                <View style={[styles.quickActionBar, { backgroundColor: colors.cardSoft, borderColor: colors.border, marginTop: 10 }]}>
                  <View style={styles.inlineRow}>
                    <Image
                      source={{
                        uri: resolveCircleAvatarUrl({
                          iconUrl: circleIconUrlDraft || selectedCircle.icon_url,
                          title: selectedCircle.title,
                          slug: selectedCircle.slug || selectedCircle.id,
                        }),
                      }}
                      style={[styles.avatarSm, { width: 56, height: 56, borderRadius: 28 }] as ImageStyle}
                    />
                    <View style={{ flex: 1, gap: 8 }}>
                      <Text style={[styles.small, { color: colors.muted }]}>Circle profile photo</Text>
                      <TextInput
                        placeholder="Icon image URL"
                        placeholderTextColor={colors.muted}
                        value={circleIconUrlDraft}
                        onChangeText={setCircleIconUrlDraft}
                        style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
                      />
                      <View style={[styles.actionsWrap, { marginTop: 0 }]}>
                        {sessionUserId ? (
                          <Pressable
                            style={[styles.smallAction, { backgroundColor: colors.accent }]}
                            onPress={() =>
                              void withRefresh(async () => {
                                await updateAdminCircle(sessionUserId, selectedCircle.id, {
                                  iconUrl: circleIconUrlDraft.trim() || null,
                                });
                              })
                            }
                          >
                            <Text style={styles.actionText}>Save icon URL</Text>
                          </Pressable>
                        ) : null}
                        {Platform.OS === 'web' ? (
                          <Pressable
                            style={[styles.smallAction, { backgroundColor: colors.neutralBtn, opacity: circleIconUploadBusy ? 0.6 : 1 }]}
                            disabled={circleIconUploadBusy}
                            onPress={() => void handleCircleIconUpload()}
                          >
                            <Text style={styles.actionText}>{circleIconUploadBusy ? 'Uploading…' : 'Upload image'}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  </View>
                </View>
                {isCircleDetailPage ? (
                  <Pressable
                    style={[styles.smallAction, { backgroundColor: colors.neutralBtn, alignSelf: 'flex-start', marginTop: 8 }]}
                    onPress={() => {
                      setSelectedCircleId(null);
                      handleTabChange('circles', null);
                    }}
                  >
                    <Text style={styles.actionText}>Back to circles table</Text>
                  </Pressable>
                ) : null}
                {sessionUserId && selectedCircle ? (
                  <CircleAdminRegistryPanel
                    sessionUserId={sessionUserId}
                    circleId={selectedCircle.id}
                    colors={colors}
                    onSaved={() => void loadCircles()}
                  />
                ) : null}
                <View style={[styles.quickActionBar, { backgroundColor: colors.cardSoft, borderColor: colors.border }]}>
                  <TextInput
                    placeholder="Search normal users for admin selection..."
                    placeholderTextColor={colors.muted}
                    value={circleAdminSearch}
                    onChangeText={setCircleAdminSearch}
                    onSubmitEditing={() => void loadCircleManagement()}
                    style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
                  />
                  <TextInput
                    placeholder="Badge label (e.g. Circle Lead)"
                    placeholderTextColor={colors.muted}
                    value={circleAdminBadgeLabel}
                    onChangeText={setCircleAdminBadgeLabel}
                    style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]}
                  />
                </View>

                <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 4, marginBottom: 8 }]}>Bound Admins</Text>
                {!circleBoundAdmins.length ? <EmptyStateCard title="No circle admins yet" subtitle="Bind admins from the users table below." colors={colors} /> : null}
                {circleBoundAdmins.map((admin) => (
                  <View key={`${admin.circle_id}:${admin.user_id}`} style={styles.tableBodyRow}>
                    <View style={[styles.inlineRow, { flex: 2.4 }]}>
                      <Image
                        source={{ uri: admin.avatar_url || 'https://ui-avatars.com/api/?name=User&background=E2E8F0&color=0F172A' }}
                        style={styles.avatarSm as ImageStyle}
                      />
                      <View>
                        <Text style={[styles.small, { color: colors.text, fontWeight: '700' }]}>{admin.display_name}</Text>
                        <Text style={[styles.small, { color: colors.muted }]}>{admin.email || admin.user_id}</Text>
                      </View>
                    </View>
                    <Text style={[styles.small, { color: colors.text, flex: 1.1 }]}>{admin.badge_label}</Text>
                    <Text style={[styles.small, { color: colors.muted, flex: 1 }]}>{admin.account_status}</Text>
                    <View style={[styles.actionsWrap, { flex: 1.2, marginTop: 0 }]}>
                      {sessionUserId ? (
                        <Pressable
                          style={[styles.smallAction, { backgroundColor: colors.danger }]}
                          onPress={() => void withRefresh(async () => { await unbindCircleAdmin(sessionUserId, selectedCircle.id, admin.user_id); })}
                        >
                          <Text style={styles.actionText}>Remove</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                ))}

                <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 10, marginBottom: 8 }]}>Select from Normal Users</Text>
                {!circleAdminCandidates.length ? <EmptyStateCard title="No users found" subtitle="Try a different search term." colors={colors} /> : null}
                {circleAdminCandidates.map((candidate) => (
                  <View key={candidate.user_id} style={styles.tableBodyRow}>
                    <View style={[styles.inlineRow, { flex: 2.5 }]}>
                      <Image
                        source={{ uri: candidate.avatar_url || 'https://ui-avatars.com/api/?name=User&background=E2E8F0&color=0F172A' }}
                        style={styles.avatarSm as ImageStyle}
                      />
                      <View>
                        <Text style={[styles.small, { color: colors.text, fontWeight: '700' }]}>{candidate.display_name}</Text>
                        <Text style={[styles.small, { color: colors.muted }]}>{candidate.email || candidate.user_id}</Text>
                      </View>
                    </View>
                    <Text style={[styles.small, { color: colors.muted, flex: 1 }]}>{candidate.account_status}</Text>
                    <Text style={[styles.small, { color: colors.muted, flex: 1 }]}>{candidate.circle_id || '-'}</Text>
                    <View style={[styles.actionsWrap, { flex: 1.4, marginTop: 0 }]}>
                      {sessionUserId ? (
                        candidate.is_bound_admin ? (
                          <View style={[styles.statusPill, { borderColor: colors.border, backgroundColor: '#dcfce7' }]}>
                            <Text style={[styles.statusPillText, { color: colors.ok }]}>Special Badge Active</Text>
                          </View>
                        ) : (
                          <Pressable
                            style={[styles.smallAction, { backgroundColor: colors.infoBtn }]}
                            onPress={() =>
                              void withRefresh(async () => {
                                await bindCircleAdmin(
                                  sessionUserId,
                                  selectedCircle.id,
                                  candidate.user_id,
                                  circleAdminBadgeLabel || 'Circle Admin'
                                );
                              })
                            }
                          >
                            <Text style={styles.actionText}>Bind as Admin</Text>
                          </Pressable>
                        )
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        )}

        {tab === 'web' && (
          <View style={styles.stack}>
            {routeWebSection === 'hub' ? (
              <AdminWebHubScreen
                colors={colors}
                webBlogPosts={webBlogPosts}
                onOpenPosts={() => handleTabChange('web', null, 'dashboard', null, 'posts', null)}
                onOpenNewPost={() => handleTabChange('web', null, 'dashboard', null, 'postNew', null)}
                onOpenSection={(section) => handleTabChange('web', null, 'dashboard', null, section, null)}
              />
            ) : null}
            {ADMIN_WEB_DOWNLOAD_ROUTE_IDS.has(String(routeWebSection || '').toLowerCase()) ? (
              <AdminWebReleaseScreen
                colors={colors}
                sessionUserId={sessionUserId}
                downloadRouteSlug={String(routeWebSection || 'release').toLowerCase()}
                webDownloadLinks={webDownloadLinks}
                setWebDownloadLinks={setWebDownloadLinks}
                webLinksDirty={webLinksDirty}
                setWebLinksDirty={setWebLinksDirty}
                patchWebLink={patchWebLink}
                patchWebAction={patchWebAction}
                withRefresh={withRefresh}
                onAppendDefaultPlatform={appendWebDownloadDefaultForId}
              />
            ) : null}
            {routeWebSection === 'posts' ? (
              <AdminWebPostsListScreen
                colors={colors}
                webBlogPosts={webBlogPosts}
                webBlogSearch={webBlogSearch}
                setWebBlogSearch={setWebBlogSearch}
                statusFilter={webBlogStatusFilter}
                setStatusFilter={setWebBlogStatusFilter}
                onOpenNewPost={() => handleTabChange('web', null, 'dashboard', null, 'postNew', null)}
                onOpenPost={(slug) => handleTabChange('web', null, 'dashboard', null, 'postEdit', slug)}
                onSearchSubmit={() => void refresh()}
              />
            ) : null}
            {(routeWebSection === 'postNew' || routeWebSection === 'postEdit') ? (
              <AdminWebPostEditorScreen
                colors={colors}
                mode={routeWebSection === 'postNew' ? 'new' : 'edit'}
                editSlug={routeWebPostSlug}
                webBlogPosts={webBlogPosts}
                sessionUserId={sessionUserId}
                webNewBlogSlug={webNewBlogSlug}
                setWebNewBlogSlug={setWebNewBlogSlug}
                webNewBlogTitle={webNewBlogTitle}
                setWebNewBlogTitle={setWebNewBlogTitle}
                webNewBlogCategory={webNewBlogCategory}
                setWebNewBlogCategory={setWebNewBlogCategory}
                webNewBlogDek={webNewBlogDek}
                setWebNewBlogDek={setWebNewBlogDek}
                webNewBlogExcerpt={webNewBlogExcerpt}
                setWebNewBlogExcerpt={setWebNewBlogExcerpt}
                webNewBlogCoverImageUrl={webNewBlogCoverImageUrl}
                setWebNewBlogCoverImageUrl={setWebNewBlogCoverImageUrl}
                webNewBlogHtml={webNewBlogHtml}
                setWebNewBlogHtml={setWebNewBlogHtml}
                webNewBlogFeatured={webNewBlogFeatured}
                setWebNewBlogFeatured={setWebNewBlogFeatured}
                webNewBlogAppWhatsNew={webNewBlogAppWhatsNew}
                setWebNewBlogAppWhatsNew={setWebNewBlogAppWhatsNew}
                webCoverUploadBusy={webCoverUploadBusy}
                patchWebBlogPost={patchWebBlogPost}
                handleWebBlogCoverUpload={handleWebBlogCoverUpload}
                withRefresh={withRefresh}
                onBackToList={() => handleTabChange('web', null, 'dashboard', null, 'posts', null)}
              />
            ) : null}
            {routeWebSection === 'pricing' ? (
              <AdminWebPricingScreen
                colors={colors}
                sessionUserId={sessionUserId}
                webPricingPlans={webPricingPlans}
                setWebPricingPlans={setWebPricingPlans}
                webPricingDirty={webPricingDirty}
                setWebPricingDirty={setWebPricingDirty}
                patchWebPricingPlan={patchWebPricingPlan}
                appendWebPricingPlan={appendWebPricingPlan}
                withRefresh={withRefresh}
              />
            ) : null}
            {routeWebSection === 'faq' ? (
              <AdminWebFaqScreen colors={colors} sessionUserId={sessionUserId} refreshTick={lastRefreshAt} withRefresh={withRefresh} />
            ) : null}
            {routeWebSection === 'team' ? (
              <AdminWebTeamScreen colors={colors} sessionUserId={sessionUserId} refreshTick={lastRefreshAt} withRefresh={withRefresh} />
            ) : null}
            {routeWebSection === 'agents' ? (
              <AdminWebAgentsScreen colors={colors} sessionUserId={sessionUserId} refreshTick={lastRefreshAt} withRefresh={withRefresh} />
            ) : null}
          </View>
        )}

        {tab === 'mart' && sessionUserId ? (
          <View style={{ gap: 12 }}>
            <View style={[styles.stack, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12 }]}>
              <AdminCircleCatalogPanel sessionUserId={sessionUserId} />
            </View>
            <View style={[styles.stack, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12 }]}>
              <AdminMartPanel sessionUserId={sessionUserId} />
            </View>
          </View>
        ) : null}

        {tab === 'operations' && sessionUserId ? (
          <AdminOperationsPanel
            sessionUserId={sessionUserId}
            isSuperAdmin={Boolean(adminMe?.isSuperAdmin || adminMe?.devMode)}
            colors={colors}
            systemHealth={systemHealth}
            maintenance={maintenanceConfig}
            featureFlagsJson={featureFlagsJson}
            dropsLimitsJson={dropsLimitsJson}
            onMaintenanceChange={setMaintenanceConfig}
            onFeatureFlagsJsonChange={setFeatureFlagsJson}
            onDropsLimitsJsonChange={setDropsLimitsJson}
            onReload={loadOperations}
          />
        ) : null}

        {tab === 'workstation' && nativeBridgeReady ? (
          <AdminWorkstationPanel colors={colors} />
        ) : null}

        {tab === 'audit' && (
          <View style={styles.stack}>
            <View style={[styles.quickActionBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.searchRow}>
                <Search size={14} color={colors.muted} />
                <TextInput placeholder="Search action, actor, target..." placeholderTextColor={colors.muted} value={auditSearch} onChangeText={setAuditSearch} style={[styles.input, styles.searchInput, { color: colors.text, backgroundColor: colors.card, borderColor: colors.border }]} />
              </View>
            </View>
            {busy && !visibleAuditLogs.length ? <LoadingStateCard label="Loading audit logs..." colors={colors} /> : null}
            {!busy && !visibleAuditLogs.length ? <EmptyStateCard title="No audit entries found" subtitle="No records match your search." colors={colors} /> : null}
            {visibleAuditLogs.map((l) => (
              <View key={l.id} style={[styles.card, styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.listRowTop}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>{l.action}</Text>
                  <Text style={[styles.small, { color: colors.muted }]}>{fmt(l.created_at)}</Text>
                </View>
                <Text style={[styles.small, styles.listMeta, { color: colors.muted }]}>actor={l.actor_user_id || '-'} | target={l.target_type}:{l.target_id || '-'}</Text>
              </View>
            ))}
          </View>
        )}
        </ScrollView>

        {!showPersistentSidebar ? (
        <View
          style={[
            styles.bottomChrome,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 8),
            },
          ]}
        >
          <View
            style={styles.mainTabBarHost}
            onLayout={({ nativeEvent }) => setMainTabBarWidth(nativeEvent.layout.width)}
          >
            {(() => {
              const mainTabItems = MOBILE_BOTTOM_NAV.map((slot) => {
                const SlotIcon = slot.Icon;
                const active = slot.sections.includes(activeSection);
                return (
                  <Pressable
                    key={`nav-slot-${slot.slot}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      if (slot.slot === 'more') setSideDrawerOpen(true);
                      else pickSectionFromSideNav(slot.sections[0]);
                    }}
                    style={[
                      styles.mainTabItem,
                      styles.mainTabItemMobile,
                      useEqualMainTabs ? styles.mainTabItemEqual : null,
                      active ? { backgroundColor: 'rgba(37, 99, 235, 0.1)' } : null,
                    ]}
                  >
                    <SlotIcon size={22} color={active ? colors.accentStrong : colors.muted} />
                    <Text
                      style={[styles.mainTabItemLabelMobile, { color: active ? colors.accentStrong : colors.muted }]}
                      numberOfLines={1}
                    >
                      {slot.label}
                    </Text>
                  </Pressable>
                );
              });
              return <View style={styles.mainTabRowEqual}>{mainTabItems}</View>;
            })()}
          </View>
        </View>
        ) : null}
          </View>
        </View>
      </View>

      {!showPersistentSidebar && sideDrawerOpen ? (
        <View style={styles.sideDrawerLayer} pointerEvents="box-none">
          <Pressable style={styles.sideDrawerBackdrop} onPress={() => setSideDrawerOpen(false)} />
          <View style={[styles.sideDrawerPanel, { backgroundColor: colors.card, borderRightColor: colors.border }]}>
            <View style={styles.sideDrawerPanelInner}>
            <AdminSidebarNav
              colors={colors}
              tab={tab}
              onPickTab={pickTabFromSideNav}
              usersSection={usersSection}
              onPickUsersSection={pickUsersSectionFromSideNav}
              webSection={routeWebSection || 'hub'}
              webPostSlug={routeWebPostSlug ?? null}
              onPickWebSection={pickWebSectionFromSideNav}
              onExitApp={() => {
                setSideDrawerOpen(false);
                onExit();
              }}
              variant="drawer"
              onDrawerClose={() => setSideDrawerOpen(false)}
              topInset={insets.top}
              bottomInset={insets.bottom}
              includeWorkstation={nativeBridgeReady}
            />
            </View>
          </View>
        </View>
      ) : null}

      {activeEmail ? (
        <View style={styles.popupLayer}>
          <Pressable style={styles.popupBackdrop} onPress={() => setActiveEmail(null)} />
          <View style={[styles.emailPopupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>User Email</Text>
            <Text style={[styles.small, { color: colors.text, marginTop: 8 }]}>{activeEmail.email}</Text>
            <View style={[styles.actionsWrap, { marginTop: 12 }]}>
              <Pressable
                style={[styles.smallAction, { backgroundColor: colors.accent }]}
                onPress={() => void handleCopyEmail(activeEmail.email)}
              >
                <Text style={styles.actionText}>Copy</Text>
              </Pressable>
              <Pressable
                style={[styles.smallAction, { backgroundColor: colors.neutralBtn }]}
                onPress={() => setActiveEmail(null)}
              >
                <Text style={styles.actionText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  workspace: { flex: 1, flexDirection: 'row', minHeight: 0, minWidth: 0 },
  mainColumn: { flex: 1, minWidth: 0, minHeight: 0 },
  sideRail: {
    width: 220,
    alignSelf: 'stretch',
    minHeight: 0,
    flexDirection: 'column',
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  sideDrawerLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 36,
  },
  sideDrawerBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.34)',
  },
  sideDrawerPanel: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 288,
    flexDirection: 'column',
    borderRightWidth: StyleSheet.hairlineWidth,
    shadowColor: '#0f172a',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 4, height: 0 },
    elevation: 12,
  },
  sideDrawerPanelInner: { flex: 1, minHeight: 0, width: '100%' },
  sideNavOuter: { flex: 1, minHeight: 0, width: '100%', flexDirection: 'column' },
  sideNavFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    paddingHorizontal: 12,
  },
  sideNavScrollFlex: { flex: 1 },
  sideNavScrollContent: { paddingHorizontal: 10, gap: 6 },
  sideNavDrawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sideNavDrawerTitle: { fontSize: 18, fontWeight: '800', letterSpacing: 0.2 },
  sideNavCloseBtn: {
    borderWidth: 1,
    borderRadius: 999,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideNavGroupLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.1,
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 2,
  },
  sideNavGroupDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
    marginBottom: 2,
    marginHorizontal: 4,
  },
  sideNavTreeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 36,
    paddingRight: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  sideNavTreeLabel: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  sideNavUsersBlock: { marginTop: 2, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  sideNavUsersBlockRailTop: { marginTop: 0, paddingTop: 4, borderTopWidth: 0 },
  sideNavSubheading: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.08,
    textTransform: 'uppercase',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  sideNavMenuList: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sideNavMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingRight: 12,
    paddingVertical: 2,
    gap: 10,
  },
  supportCarouselShell: {
    width: '100%',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
  supportCarouselTrack: {
    paddingTop: 12,
    paddingBottom: 4,
    paddingRight: 4,
    gap: 12,
  },
  supportCarouselCard: {
    width: 280,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    marginRight: 12,
  },
  supportCarouselCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  supportCarouselName: { fontSize: 16, fontWeight: '800', flex: 1 },
  supportCarouselBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  supportCarouselBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  supportCarouselMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  supportCarouselFlag: { width: 22, height: 16, borderRadius: 3 },
  supportCarouselFlagFallback: {
    width: 22,
    height: 16,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportCarouselIssueLabel: {
    marginTop: 10,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.06,
    textTransform: 'uppercase',
  },
  sideNavMenuAccent: {
    alignSelf: 'stretch',
    width: 3,
    marginRight: 10,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  sideNavMenuLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  sideNavExitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  sideNavExitLabel: { fontSize: 14, fontWeight: '600' },
  bodyShell: { flex: 1, minHeight: 0, minWidth: 0 },
  bodyScroll: { flex: 1 },
  bottomChrome: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  mainTabBarHost: { width: '100%' },
  mainTabRowScroll: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 6,
    paddingTop: 2,
    gap: 4,
  },
  mainTabRowEqual: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
    paddingHorizontal: 6,
    paddingTop: 2,
    gap: 4,
  },
  mainTabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 10,
    borderWidth: 1,
    gap: 3,
  },
  mainTabItemScroll: { minWidth: 56 },
  mainTabItemEqual: { flex: 1, minWidth: 0 },
  mainTabItemMobile: {
    borderWidth: 0,
    paddingVertical: 8,
    gap: 4,
  },
  mainTabItemLabel: { fontSize: 9, fontWeight: '800' },
  mainTabItemLabelMobile: { fontSize: 11, fontWeight: '700' },
  sectionQuickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sectionQuickCard: {
    flexGrow: 1,
    flexBasis: 140,
    minWidth: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  sectionQuickLabel: { fontSize: 13, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  deniedScreen: {
    position: 'relative',
    overflow: 'hidden',
    paddingHorizontal: 24,
  },
  deniedPanel: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 560,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.45)',
    borderRadius: 20,
    backgroundColor: 'rgba(18,2,2,0.92)',
    paddingHorizontal: 26,
    paddingVertical: 30,
    shadowColor: '#ef4444',
    shadowOpacity: 0.4,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
  },
  deniedIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    backgroundColor: 'rgba(185,28,28,0.36)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.88)',
  },
  deniedTitle: {
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  deniedSubtitle: {
    marginTop: 12,
    textAlign: 'center',
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600',
    maxWidth: 520,
  },
  floatingGhost: {
    position: 'absolute',
    opacity: 0.75,
  },
  header: {
    flexDirection: 'column',
    alignItems: 'stretch',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#ffffff',
    gap: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  breadcrumbBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  breadcrumbText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.02,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
    flex: 1,
  },
  headerActions: { flexDirection: 'row', gap: 10 },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: 0.2 },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  bodyText: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  tabRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexWrap: 'wrap',
    backgroundColor: '#ffffff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(15,23,42,0.08)',
  },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  tabText: { fontWeight: '700', fontSize: 13.5 },
  body: { padding: 14, paddingBottom: 24, gap: 12 },
  statusStrip: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  stateCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  menuLayer: {
    position: 'absolute',
    top: 60,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
  },
  menuBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.2)',
  },
  menuPanel: {
    position: 'absolute',
    top: 8,
    right: 14,
    width: 240,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    gap: 8,
    shadowColor: '#0f172a',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  iconBtn: {
    borderWidth: 1,
    borderRadius: 999,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userActionMenuWrap: {
    position: 'relative',
    alignItems: 'flex-start',
  },
  userActionDropdown: {
    position: 'relative',
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 10,
    minWidth: 148,
    zIndex: 30,
    shadowColor: '#0f172a',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  userActionDropdownItem: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(15,23,42,0.08)',
  },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  quickActionBar: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 10 },
  quickActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%' },
  searchInput: { flex: 1, marginBottom: 0 },
  controlChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  controlChipText: { fontSize: 12, fontWeight: '700', textTransform: 'capitalize' },
  tableHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(15,23,42,0.1)',
    marginBottom: 4,
    gap: 10,
  },
  tableHeadCell: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  tableBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(15,23,42,0.06)',
  },
  tableRowAlt: {
    backgroundColor: 'rgba(15,23,42,0.02)',
  },
  userColName: { flex: 1.8 },
  userColEmail: { flex: 1.8 },
  userColStatus: { flex: 0.9 },
  userColRoles: { flex: 1.4 },
  userColCreated: { flex: 1.1 },
  userColActions: { flex: 1.3 },
  emailCellWrap: {
    position: 'relative',
  },
  popupLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
  popupBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.3)',
  },
  emailPopupCard: {
    position: 'absolute',
    top: '34%',
    left: '50%',
    transform: [{ translateX: -170 }],
    width: 340,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    shadowColor: '#0f172a',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  avatarSm: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#e2e8f0' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    minWidth: 220,
    flexGrow: 1,
    shadowColor: '#0f172a',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  fullPageTableCard: {
    minHeight: '82vh' as unknown as DimensionValue,
  },
  directoryHeaderSearch: {
    flex: 1,
    maxWidth: 420,
    marginHorizontal: 10,
  },
  directoryHeaderSearchInput: {
    marginBottom: 0,
  },
  wideCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    width: '100%',
    shadowColor: '#0f172a',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', letterSpacing: 0.1 },
  metric: { fontSize: 28, fontWeight: '800', marginTop: 4 },
  stack: { gap: 12 },
  panelLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  metricCard: { minHeight: 108 },
  metricHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metricIconWrap: {
    borderWidth: 1,
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCard: { paddingBottom: 12 },
  listRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  listMeta: { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: 'rgba(15,23,42,0.08)' },
  statusPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  inputHalf: { flex: 1, marginBottom: 8 },
  linkCellText: { textDecorationLine: 'underline' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 8,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  actionBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  smallAction: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10 },
  actionText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  exitBtn: {
    marginTop: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  deniedExitBtn: {
    marginTop: 24,
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.62)',
    backgroundColor: 'rgba(69,10,10,0.9)',
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
  },
  deniedExitText: {
    color: '#fee2e2',
    fontSize: 16,
  },
  smallBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  buttonText: { fontSize: 13, fontWeight: '700' },
});
