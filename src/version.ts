// Версия игры и номер сборки (этап 9.1, по образцу Glowtrail): подставляет Vite (vite.config.ts → define).

import { t } from './i18n';

declare const __APP_VERSION__: string;
declare const __APP_BUILD__: number;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const APP_BUILD: number = typeof __APP_BUILD__ === 'number' ? __APP_BUILD__ : 0;

/** «1.0.0 (сборка 26)» */
export const versionLabel = () => t('version_label', { v: APP_VERSION, build: APP_BUILD });
