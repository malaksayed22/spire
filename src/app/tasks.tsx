import { TasksPage } from '@/features/pages/TasksPage';
import { RouteGate } from '@/features/shell/RouteGate';

const TasksPageRoute = () => (
  <RouteGate route="/tasks">
    <TasksPage />
  </RouteGate>
);

export default TasksPageRoute;
