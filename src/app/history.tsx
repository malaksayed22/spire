import { HistoryPage } from '@/features/pages/HistoryPage';
import { RouteGate } from '@/features/shell/RouteGate';

const HistoryPageRoute = () => (
  <RouteGate route="/history">
    <HistoryPage />
  </RouteGate>
);

export default HistoryPageRoute;
