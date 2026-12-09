import { createContext } from 'react';
import type { DateDisplayFormat } from '../types/api';

export const DateDisplayContext = createContext<DateDisplayFormat>('numeric');
