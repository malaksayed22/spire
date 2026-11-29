import { NewsPage } from '@/features/pages/NewsPage';
import { RouteGate } from '@/features/shell/RouteGate';

const NewsPageRoute = () => (
  <RouteGate route="/news">
    <NewsPage />
  </RouteGate>
);

export default NewsPageRoute;
