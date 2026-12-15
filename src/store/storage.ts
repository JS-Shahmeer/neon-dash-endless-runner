import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

/** All persisted stores go through AsyncStorage. No backend, ever. */
export const deviceStorage = createJSONStorage(() => AsyncStorage);
