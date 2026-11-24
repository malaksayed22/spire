import { CapexPage } from '@/features/pages/CapexPage';
import { RouteGate } from '@/features/shell/RouteGate';

const CapexPageRoute = () => (
  <RouteGate route="/capex">
    <CapexPage />
  </RouteGate>
);

export default CapexPageRoute;
