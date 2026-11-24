import { WorkspacesPage } from '@/features/pages/WorkspacesPage';
import { RouteGate } from '@/features/shell/RouteGate';

const WorkspacesPageRoute = () => (
  <RouteGate route="/workspaces">
    <WorkspacesPage />
  </RouteGate>
);

export default WorkspacesPageRoute;
