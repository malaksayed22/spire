import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { useAuthStatus } from '@/state/hooks';

const SettingsRoute = () => {
  // Signed-out visitors are sent to /login by the route guard; render nothing while it redirects.
  if (useAuthStatus() !== 'authenticated') return null;
  return <SettingsScreen />;
};

export default SettingsRoute;
