import { ConversationScreen } from '@/features/conversation/ConversationScreen';
import { useAuthStatus } from '@/state/hooks';

const NewConversationRoute = () => {
  // Signed-out visitors are sent to /login by the route guard; render nothing while it redirects.
  if (useAuthStatus() !== 'authenticated') return null;
  return <ConversationScreen sessionId={null} />;
};

export default NewConversationRoute;
