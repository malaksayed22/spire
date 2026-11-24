import { Redirect } from 'expo-router';

/** There is no History destination: Session Memory in the left pane replaces it. Old links land on the Playground. */
const HistoryRoute = () => <Redirect href="/" />;

export default HistoryRoute;
