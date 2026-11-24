import { AgentStudioPage } from '@/features/pages/AgentStudioPage';
import { RouteGate } from '@/features/shell/RouteGate';

const AgentStudioPageRoute = () => (
  <RouteGate route="/agent-studio">
    <AgentStudioPage />
  </RouteGate>
);

export default AgentStudioPageRoute;
