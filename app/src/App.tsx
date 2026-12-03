import type { ReactElement } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { getRouteByPageId, iaRoutes } from './specs';
import { DemoHarnessBar } from './components/shell/DemoHarnessBar';
import { SliceDeferredPage } from './components/SliceDeferredPage';
import { HomePage } from './mobile/HomePage';
import { ActivityDetailPage } from './mobile/ActivityDetailPage';
import { LoginPage } from './mobile/LoginPage';
import { AuthVerifyPage } from './mobile/AuthVerifyPage';
import { InterestsPage } from './mobile/InterestsPage';
import { CheckoutPage } from './mobile/CheckoutPage';
import { TicketsPage } from './mobile/TicketsPage';
import { TicketDetailPage } from './mobile/TicketDetailPage';
import { OrgDashboardPage } from './mobile/OrgDashboardPage';
import { OrgPublishPage } from './mobile/OrgPublishPage';
import { OrgCheckinPage } from './mobile/OrgCheckinPage';
import { YouthPointsPage } from './mobile/YouthPointsPage';
import { ProfilePage } from './mobile/ProfilePage';
import { SearchPage } from './mobile/SearchPage';
import { MessagesPage } from './mobile/MessagesPage';
import { ChatPage } from './mobile/ChatPage';
import { ReviewPage } from './mobile/ReviewPage';
import { AdminActivitiesPage } from './admin/AdminActivitiesPage';
import { AdminUsersPage } from './admin/AdminUsersPage';
import { AdminOrdersPage } from './admin/AdminOrdersPage';
import { AdminPointsPage } from './admin/AdminPointsPage';
import { AdminDashboardPage } from './admin/AdminDashboardPage';
import { AdminAnnouncementsPage } from './admin/AdminAnnouncementsPage';
import { DesignTokensPage } from './spec-views/DesignTokensPage';
import { GlobalInteractionsPage } from './spec-views/GlobalInteractionsPage';

const IMPLEMENTED_PAGES: Record<string, () => ReactElement> = {
  // S0
  'm-home': () => <HomePage />,
  'm-activity-detail': () => <ActivityDetailPage />,
  'admin-activities': () => <AdminActivitiesPage />,
  'spec-design-tokens': () => <DesignTokensPage />,
  // S1
  'm-login': () => <LoginPage />,
  'm-auth-verify': () => <AuthVerifyPage />,
  'm-interests': () => <InterestsPage />,
  'm-checkout': () => <CheckoutPage />,
  'm-tickets': () => <TicketsPage />,
  'm-ticket-detail': () => <TicketDetailPage />,
  'm-org-dashboard': () => <OrgDashboardPage />,
  'm-org-publish': () => <OrgPublishPage />,
  'm-org-checkin': () => <OrgCheckinPage />,
  'admin-users': () => <AdminUsersPage />,
  // S2
  'm-youth-points': () => <YouthPointsPage />,
  'm-profile': () => <ProfilePage />,
  'admin-orders': () => <AdminOrdersPage />,
  'admin-points': () => <AdminPointsPage />,
  // S3
  'm-search': () => <SearchPage />,
  'm-messages': () => <MessagesPage />,
  'm-chat': () => <ChatPage />,
  'm-review': () => <ReviewPage />,
  'admin-dashboard': () => <AdminDashboardPage />,
  'admin-announcements': () => <AdminAnnouncementsPage />,
  // S4
  'spec-global-interactions': () => <GlobalInteractionsPage />,
};

export function App() {
  const defaultHomeRoute = getRouteByPageId('m-home');

  return (
    <BrowserRouter>
      <div className="xj-app-frame">
        <DemoHarnessBar />
        <Routes>
          <Route path="/" element={<Navigate to={defaultHomeRoute} replace />} />
          {iaRoutes.pages.map((page) => {
            const renderPage = IMPLEMENTED_PAGES[page.page_id];
            return (
              <Route
                key={page.page_id}
                path={page.route}
                element={renderPage ? renderPage() : <SliceDeferredPage pageId={page.page_id} />}
              />
            );
          })}
          <Route path="*" element={<Navigate to={defaultHomeRoute} replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
