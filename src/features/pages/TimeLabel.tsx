import { AppText } from '@/ui/AppText';
import { formatLocalTime } from './formatTime';
import { TitledView } from './TitledView';

type TimeLabelProps = { iso: string; prefix?: string };

/** Local time with its zone abbreviation; the exact ISO instant is in the tooltip. */
export const TimeLabel = ({ iso, prefix }: TimeLabelProps) => (
  <TitledView title={iso}>
    <AppText variant="caption" tone="muted">
      {prefix ? `${prefix} ` : ''}
      {formatLocalTime(iso)}
    </AppText>
  </TitledView>
);
