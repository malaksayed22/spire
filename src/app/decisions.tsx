import { DecisionsPage } from '@/features/pages/DecisionsPage';
import { RouteGate } from '@/features/shell/RouteGate';

const DecisionsPageRoute = () => (
  <RouteGate route="/decisions">
    <DecisionsPage />
  </RouteGate>
);

export default DecisionsPageRoute;
