import { FleetPage } from '@/features/pages/FleetPage';
import { RouteGate } from '@/features/shell/RouteGate';

const FleetPageRoute = () => (
  <RouteGate route="/fleet">
    <FleetPage />
  </RouteGate>
);

export default FleetPageRoute;
