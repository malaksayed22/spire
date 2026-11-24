import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';

import { fonts } from './tokens';

/** Resolves once Inter and JetBrains Mono are ready. A load error still resolves so the app never hangs on the splash. */
export const useAppFonts = (): boolean => {
  const [loaded, error] = useFonts({
    [fonts.sans]: Inter_400Regular,
    [fonts.sansMedium]: Inter_500Medium,
    [fonts.sansSemibold]: Inter_600SemiBold,
    [fonts.display]: InstrumentSerif_400Regular,
    [fonts.mono]: JetBrainsMono_400Regular,
  });
  return loaded || error !== null;
};
