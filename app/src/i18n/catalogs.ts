import { englishCatalog as englishBase } from './locales/en';
import { portugueseBrazilCatalog as portugueseBase } from './locales/pt-BR';
import { collectionsEnglish, collectionsPortuguese } from './locales/collections';
import { errorsEnglish, errorsPortuguese } from './locales/errors';
import { detailsEnglish, detailsPortuguese } from './locales/details';
import { naturalInputEnglish, naturalInputPortuguese } from './locales/naturalInput';
import { adminSettingsPortuguese } from './locales/adminSettings';
import { customFieldsEnglish, customFieldsPortuguese } from './locales/customFields';
import { viewEnglish, viewPortuguese } from './locales/view';
import { taskEditEnglish, taskEditPortuguese } from './locales/taskEdit';
import type { TranslationCatalog } from '../types/i18n';

export const englishCatalog = { ...englishBase, ...collectionsEnglish, ...errorsEnglish, ...detailsEnglish, ...customFieldsEnglish, ...viewEnglish, ...naturalInputEnglish, ...taskEditEnglish };
export const portugueseBrazilCatalog = { ...portugueseBase, ...adminSettingsPortuguese, ...collectionsPortuguese, ...errorsPortuguese, ...detailsPortuguese, ...customFieldsPortuguese, ...viewPortuguese, ...naturalInputPortuguese, ...taskEditPortuguese } satisfies TranslationCatalog;


