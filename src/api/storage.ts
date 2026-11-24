import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'spire.token';
const PREFS_KEY = 'spire.prefs';

const useSecureStore = Platform.OS !== 'web';

/**
 * The only module that touches device storage. Every call is guarded: when storage is blocked
 * (private window, disabled cookies, keychain failure) reads return null and writes are dropped,
 * so the app keeps working for the current session.
 */
export const readToken = async (): Promise<string | null> => {
  try {
    return useSecureStore ? await SecureStore.getItemAsync(TOKEN_KEY) : await AsyncStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const writeToken = async (token: string): Promise<void> => {
  try {
    if (useSecureStore) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Storage is unavailable: the user stays signed in until the app closes.
  }
};

export const clearToken = async (): Promise<void> => {
  try {
    if (useSecureStore) await SecureStore.deleteItemAsync(TOKEN_KEY);
    else await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
};

export const readPrefsJson = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem(PREFS_KEY);
  } catch {
    return null;
  }
};

export const writePrefsJson = async (json: string): Promise<void> => {
  try {
    await AsyncStorage.setItem(PREFS_KEY, json);
  } catch {
    // Preferences are a convenience; losing them is acceptable.
  }
};

export const clearPrefs = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(PREFS_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
};
