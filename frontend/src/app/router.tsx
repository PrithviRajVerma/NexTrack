import { createBrowserRouter, Navigate } from 'react-router-dom';
import { MainLayout } from './layouts/MainLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { KanbanBoard } from '@/features/board';
import { LoginForm, OAuthCallback, AcceptInvitePage } from '@/features/auth';
import { ProjectDevelopmentView } from '@/features/development';
import { BacklogPlanningView } from '@/features/backlog';
import { ProjectSettingsView, GitHubIntegrationView } from '@/features/settings';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    children: [
      {
        index: true,
        element: <KanbanBoard />,
      },
      {
        path: 'board',
        element: <KanbanBoard />,
      },
      {
        path: 'backlog',
        element: <BacklogPlanningView />,
      },
      {
        path: 'development',
        element: <ProjectDevelopmentView />,
      },
      {
        path: 'dashboard',
        element: <Navigate to="/" replace />,
      },
      {
        path: 'settings',
        element: <Navigate to="/settings/members" replace />,
      },
      {
        path: 'settings/members',
        element: <ProjectSettingsView />,
      },
      {
        path: 'settings/integrations',
        element: <GitHubIntegrationView />,
      },
      {
        path: '*',
        element: <Navigate to="/" replace />,
      },
    ],
  },
  {
    path: '/auth',
    element: <AuthLayout />,
    children: [
      {
        index: true,
        element: <Navigate to="/auth/login" replace />,
      },
      {
        path: 'login',
        element: <LoginForm />,
      },
      {
        path: 'callback',
        element: <OAuthCallback />,
      },
      {
        path: 'accept-invite',
        element: <AcceptInvitePage />,
      },
    ],
  },
]);
