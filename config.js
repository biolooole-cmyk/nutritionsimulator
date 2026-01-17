/* ============================
   CONFIGURATION
   Централізований флаг DEV_MODE для керування логуванням
   ============================ */

/**
 * Режим розробки
 * true - режим розробки (всі логи активні)
 * false - продакшн режим (тільки критичні помилки)
 */
const DEV_MODE = true; // ЗМІНІТЬ НА false ДЛЯ PRODUCTION

/**
 * Безпечне логування для DEV режиму
 * Використовуйте замість console.log для діагностичних повідомлень
 */
function devLog(...args) {
  if (DEV_MODE && typeof console !== 'undefined' && console.log) {
    console.log(...args);
  }
}

/**
 * Безпечне попередження (тільки в DEV_MODE)
 */
function devWarn(...args) {
  if (DEV_MODE && typeof console !== 'undefined' && console.warn) {
    console.warn(...args);
  }
}

/**
 * Простий helper для логування (тільки в DEV_MODE)
 * Аналог console.log, але залежить від DEV_MODE
 */
function log(...args) {
  if (DEV_MODE && typeof console !== 'undefined' && console.log) {
    console.log(...args);
  }
}

/**
 * Простий helper для попереджень (тільки в DEV_MODE)
 * Аналог console.warn, але залежить від DEV_MODE
 */
function warn(...args) {
  if (DEV_MODE && typeof console !== 'undefined' && console.warn) {
    console.warn(...args);
  }
}

/**
 * Безпечна інформація (тільки в DEV)
 */
function devInfo(...args) {
  if (DEV_MODE && typeof console !== 'undefined' && console.info) {
    console.info(...args);
  }
}

/**
 * Безпечна помилка (завжди показується)
 */
function devError(...args) {
  if (typeof console !== 'undefined' && console.error) {
    console.error(...args);
  }
}

/**
 * Безпечна діагностика (тільки в DEV)
 */
function devDebug(...args) {
  if (DEV_MODE && typeof console !== 'undefined' && console.log) {
    console.log('[DEBUG]', ...args);
  }
}

// Експортуємо для використання в інших файлах
// Для глобального доступу (window для браузера, self для service worker)
if (typeof window !== 'undefined') {
  window.DEV_MODE = DEV_MODE;
  window.devLog = devLog;
  window.devWarn = devWarn;
  window.devInfo = devInfo;
  window.devError = devError;
  window.devDebug = devDebug;
  // Прості helper функції
  window.log = log;
  window.warn = warn;
}

if (typeof self !== 'undefined' && typeof window === 'undefined') {
  // Service Worker контекст
  self.DEV_MODE = DEV_MODE;
  self.devLog = devLog;
  self.devWarn = devWarn;
  self.devInfo = devInfo;
  self.devError = devError;
  self.devDebug = devDebug;
  // Прості helper функції
  self.log = log;
  self.warn = warn;
}

