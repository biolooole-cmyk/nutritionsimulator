/* ============================================================================
   📋 ОГЛАВЛЕННЯ / TABLE OF CONTENTS
   ============================================================================

   STATE               - Глобальний стан додатку (state, змінні сесії)
   ERROR HANDLING      - Централізована обробка помилок
   LOCALIZATION        - Мови та переклади
   FOODS DATABASE      - База продуктів
   DIGESTION           - Логіка симуляції травлення
   DOM CACHE           - Кеш DOM елементів
   INIT                - Ініціалізація (навігація, DOM, кнопки)
   UI UPDATE           - Оновлення інтерфейсу (charts, статуси, прогрес)
   BUSINESS LOGIC      - Основна бізнес-логіка (раціони, плани, рекомендації)
   STORAGE             - Робота з localStorage та синхронізація
   AUTH                - Автентифікація користувачів
   THEME               - Темна/світла тема
   ONBOARDING          - Онбординг для нових користувачів
   DOMContentLoaded    - Головна точка входу (ініціалізація додатку)

   ============================================================================ */

/* ============================================================================
   📊 STATE - Глобальний стан додатку
   ============================================================================ */

let state = {
  energy: 100,
  glucose: 90,
  water: 0,
  enzymes: 80, // Активність ферментів (0-100)
  goal: 'maintain', // maintain, lose, gain, recover

  plate: {
    protein: 0,
    fat: 0,
    carbs: 0,
    calories: 0,
    fiber: 0 // Для відстеження клітковини
  },

  dailyNorm: {
    calories: 2000,
    protein: 90,
    fat: 70,
    carbs: 250,
    water: 2000
  }
};

let editingFoodIndex = null;
let undoBuffer = null; // Буфер для UNDO функції
let undoTimer = null; // Таймер для автоматичного прибирання повідомлення
let currentUserId = null; // ID поточного користувача
let currentLanguage = 'ua'; // Поточна мова (ua за замовчуванням)

// Флаг готовності додатку (становиться true тільки після повної ініціалізації)
let appReady = false;

/* ============================================================================
   📊 ANALYTICS - Локальна аналітика використання
   ============================================================================ */

const ANALYTICS_KEY = 'nutrisim_analytics';
const MAX_EVENTS = 1000; // Максимальна кількість подій для зберігання

/**
 * Структура даних аналітики:
 * {
 *   events: [
 *     { type: 'app_start', timestamp: '2024-01-15T10:00:00Z' },
 *     { type: 'add_meal', timestamp: '2024-01-15T10:05:00Z', data: { mealType: 'lunch' } },
 *     { type: 'view_tab', timestamp: '2024-01-15T10:06:00Z', data: { tab: 'food' } },
 *     { type: 'finish_day', timestamp: '2024-01-15T20:00:00Z', data: { calories: 1850 } }
 *   ],
 *   stats: {
 *     totalStarts: 5,
 *     totalMeals: 12,
 *     totalTabViews: 20,
 *     totalFinishedDays: 3,
 *     lastUpdated: '2024-01-15T10:00:00Z'
 *   }
 * }
 */

/**
 * Завантажує дані аналітики з localStorage
 * @returns {Object} Дані аналітики
 */
function loadAnalytics() {
  try {
    const stored = localStorage.getItem(ANALYTICS_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    handleUIError('loadAnalytics', e);
  }
  
  // Повертаємо структуру за замовчуванням
  return {
    events: [],
    stats: {
      totalStarts: 0,
      totalMeals: 0,
      totalTabViews: 0,
      totalFinishedDays: 0,
      lastUpdated: null
    }
  };
}

/**
 * Зберігає дані аналітики в localStorage
 * @param {Object} analyticsData - Дані аналітики
 */
function saveAnalytics(analyticsData) {
  try {
    // Обмежуємо кількість подій
    if (analyticsData.events && analyticsData.events.length > MAX_EVENTS) {
      // Залишаємо останні MAX_EVENTS подій
      analyticsData.events = analyticsData.events.slice(-MAX_EVENTS);
    }
    
    localStorage.setItem(ANALYTICS_KEY, JSON.stringify(analyticsData));
  } catch (e) {
    handleUIError('saveAnalytics', e);
  }
}

/**
 * Логує подію аналітики
 * @param {string} eventType - Тип події (app_start, add_meal, view_tab, finish_day)
 * @param {Object} eventData - Додаткові дані події (опціонально)
 */
function logAnalyticsEvent(eventType, eventData = null) {
  if (!appReady) {
    return; // Не логуємо до готовності додатку
  }

  try {
    const analytics = loadAnalytics();
    
    // Додаємо подію
    const event = {
      type: eventType,
      timestamp: new Date().toISOString()
    };
    
    if (eventData) {
      event.data = eventData;
    }
    
    analytics.events.push(event);
    
    // Оновлюємо статистику
    if (!analytics.stats) {
      analytics.stats = {
        totalStarts: 0,
        totalMeals: 0,
        totalTabViews: 0,
        totalFinishedDays: 0,
        lastUpdated: null
      };
    }
    
    switch (eventType) {
      case 'app_start':
        analytics.stats.totalStarts = (analytics.stats.totalStarts || 0) + 1;
        break;
      case 'add_meal':
        analytics.stats.totalMeals = (analytics.stats.totalMeals || 0) + 1;
        break;
      case 'view_tab':
        analytics.stats.totalTabViews = (analytics.stats.totalTabViews || 0) + 1;
        break;
      case 'finish_day':
        analytics.stats.totalFinishedDays = (analytics.stats.totalFinishedDays || 0) + 1;
        break;
    }
    
    analytics.stats.lastUpdated = new Date().toISOString();
    
    // Зберігаємо
    saveAnalytics(analytics);
    
  } catch (e) {
    handleUIError('logAnalyticsEvent', e);
  }
}

/**
 * Отримує статистику аналітики
 * @returns {Object} Статистика використання
 */
function getAnalyticsStats() {
  try {
    const analytics = loadAnalytics();
    
    // Агрегація по типах подій
    const eventsByType = {};
    analytics.events.forEach(event => {
      if (!eventsByType[event.type]) {
        eventsByType[event.type] = 0;
      }
      eventsByType[event.type]++;
    });
    
    // Агрегація по днях
    const eventsByDay = {};
    analytics.events.forEach(event => {
      const date = event.timestamp.split('T')[0]; // YYYY-MM-DD
      if (!eventsByDay[date]) {
        eventsByDay[date] = {};
      }
      if (!eventsByDay[date][event.type]) {
        eventsByDay[date][event.type] = 0;
      }
      eventsByDay[date][event.type]++;
    });
    
    // Статистика по вкладках (якщо є дані)
    const tabViews = {};
    analytics.events
      .filter(e => e.type === 'view_tab' && e.data && e.data.tab)
      .forEach(event => {
        const tab = event.data.tab;
        if (!tabViews[tab]) {
          tabViews[tab] = 0;
        }
        tabViews[tab]++;
      });
    
    // Статистика по типах прийомів (якщо є дані)
    const mealTypes = {};
    analytics.events
      .filter(e => e.type === 'add_meal' && e.data && e.data.mealType)
      .forEach(event => {
        const mealType = event.data.mealType;
        if (!mealTypes[mealType]) {
          mealTypes[mealType] = 0;
        }
        mealTypes[mealType]++;
      });
    
    return {
      summary: analytics.stats || {},
      eventsByType,
      eventsByDay,
      tabViews,
      mealTypes,
      totalEvents: analytics.events.length,
      firstEvent: analytics.events.length > 0 ? analytics.events[0].timestamp : null,
      lastEvent: analytics.events.length > 0 ? analytics.events[analytics.events.length - 1].timestamp : null
    };
  } catch (e) {
    handleUIError('getAnalyticsStats', e);
    return null;
  }
}

/**
 * Виводить звіт аналітики (тільки в DEV_MODE)
 */
function showAnalyticsReport() {
  const isDevMode = (typeof window !== 'undefined' && window.DEV_MODE) || 
                    (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                    false;

  if (!isDevMode || typeof console === 'undefined' || !console.table) {
    return;
  }

  try {
    const stats = getAnalyticsStats();
    if (!stats) {
      return;
    }

    console.log('========================================');
    console.log('📊 АНАЛІТИКА ВИКОРИСТАННЯ ДОДАТКУ');
    console.log('========================================');
    
    // Загальна статистика
    console.log('\n📈 Загальна статистика:');
    const summaryTable = {
      'Показник': [],
      'Значення': []
    };
    
    summaryTable['Показник'].push('Запусків додатку');
    summaryTable['Значення'].push(stats.summary.totalStarts || 0);
    
    summaryTable['Показник'].push('Додано прийомів їжі');
    summaryTable['Значення'].push(stats.summary.totalMeals || 0);
    
    summaryTable['Показник'].push('Переглядів вкладок');
    summaryTable['Значення'].push(stats.summary.totalTabViews || 0);
    
    summaryTable['Показник'].push('Завершено днів');
    summaryTable['Значення'].push(stats.summary.totalFinishedDays || 0);
    
    summaryTable['Показник'].push('Всього подій');
    summaryTable['Значення'].push(stats.totalEvents || 0);
    
    if (stats.firstEvent) {
      summaryTable['Показник'].push('Перша подія');
      summaryTable['Значення'].push(new Date(stats.firstEvent).toLocaleString('uk-UA'));
    }
    
    if (stats.lastEvent) {
      summaryTable['Показник'].push('Остання подія');
      summaryTable['Значення'].push(new Date(stats.lastEvent).toLocaleString('uk-UA'));
    }
    
    console.table(summaryTable);
    
    // Події по типах
    if (Object.keys(stats.eventsByType).length > 0) {
      console.log('\n📋 Події по типах:');
      const eventsTable = {
        'Тип події': [],
        'Кількість': []
      };
      
      Object.entries(stats.eventsByType).forEach(([type, count]) => {
        eventsTable['Тип події'].push(type);
        eventsTable['Кількість'].push(count);
      });
      
      console.table(eventsTable);
    }
    
    // Статистика по вкладках
    if (Object.keys(stats.tabViews).length > 0) {
      console.log('\n🔖 Перегляди вкладок:');
      const tabsTable = {
        'Вкладка': [],
        'Переглядів': []
      };
      
      Object.entries(stats.tabViews).forEach(([tab, count]) => {
        tabsTable['Вкладка'].push(tab);
        tabsTable['Переглядів'].push(count);
      });
      
      console.table(tabsTable);
    }
    
    // Статистика по типах прийомів
    if (Object.keys(stats.mealTypes).length > 0) {
      console.log('\n🍽️ Типи прийомів їжі:');
      const mealsTable = {
        'Тип прийому': [],
        'Кількість': []
      };
      
      Object.entries(stats.mealTypes).forEach(([mealType, count]) => {
        mealsTable['Тип прийому'].push(mealType);
        mealsTable['Кількість'].push(count);
      });
      
      console.table(mealsTable);
    }
    
    // Події по днях (останні 7 днів)
    if (Object.keys(stats.eventsByDay).length > 0) {
      console.log('\n📅 Активність по днях (останні 7 днів):');
      const daysTable = {
        'Дата': [],
        'Подій': [],
        'app_start': [],
        'add_meal': [],
        'view_tab': []
      };
      
      const sortedDays = Object.keys(stats.eventsByDay)
        .sort()
        .slice(-7); // Останні 7 днів
      
      sortedDays.forEach(date => {
        const dayEvents = stats.eventsByDay[date];
        daysTable['Дата'].push(date);
        daysTable['Подій'].push(Object.values(dayEvents).reduce((sum, count) => sum + count, 0));
        daysTable['app_start'].push(dayEvents.app_start || 0);
        daysTable['add_meal'].push(dayEvents.add_meal || 0);
        daysTable['view_tab'].push(dayEvents.view_tab || 0);
      });
      
      console.table(daysTable);
    }
    
    console.log('========================================');
    
  } catch (e) {
    handleUIError('showAnalyticsReport', e);
  }
}

// Експортуємо функції для доступу з консолі
if (typeof window !== 'undefined') {
  window.logAnalyticsEvent = logAnalyticsEvent;
  window.getAnalyticsStats = getAnalyticsStats;
  window.showAnalyticsReport = showAnalyticsReport;
}

/* ============================================================================
   👤 USER SCENARIOS - Користувацькі сценарії
   ============================================================================
   
   Підтримка різних рівнів відображення інформації:
   - beginner: мінімум інформації для новачків
   - normal: стандартна кількість інформації
   - advanced: максимум деталей для просунутих користувачів
   
   Впливає ТІЛЬКИ на видимість елементів, НЕ змінює бізнес-логіку.
   ============================================================================ */

const USER_SCENARIO_KEY = 'nutrisim_user_scenario';
const SCENARIOS = {
  BEGINNER: 'beginner',
  NORMAL: 'normal',
  ADVANCED: 'advanced'
};

/**
 * Автоматично визначає сценарій на основі статистики використання
 * @returns {string} Назва сценарію
 */
function autoDetectScenario() {
  try {
    // Перевіряємо аналітику використання
    if (typeof getAnalyticsStats === 'function') {
      const stats = getAnalyticsStats();
      
      if (!stats || !stats.eventsByDay) {
        return SCENARIOS.BEGINNER; // Якщо немає даних - новичок
      }
      
      const daysUsed = Object.keys(stats.eventsByDay).length;
      
      if (daysUsed < 7) {
        return SCENARIOS.BEGINNER;
      } else if (daysUsed < 30) {
        return SCENARIOS.NORMAL;
      } else {
        // Після 30 днів можна залишити normal або запропонувати advanced
        return SCENARIOS.NORMAL;
      }
    }
    
    return SCENARIOS.BEGINNER; // За замовчуванням
  } catch (e) {
    handleUIError('autoDetectScenario', e);
    return SCENARIOS.BEGINNER;
  }
}

/**
 * Ініціалізує користувацький сценарій
 */
function initUserScenario() {
  try {
    // Перевіряємо, чи є збережений сценарій
    let scenario = null;
    try {
      scenario = localStorage.getItem(USER_SCENARIO_KEY);
    } catch (e) {
      handleUIError('initUserScenario localStorage', e);
    }
    
    // Якщо немає - визначаємо автоматично
    if (!scenario || !Object.values(SCENARIOS).includes(scenario)) {
      scenario = autoDetectScenario();
      
      // Зберігаємо визначений сценарій
      try {
        localStorage.setItem(USER_SCENARIO_KEY, scenario);
      } catch (e) {
        handleUIError('initUserScenario save', e);
      }
    }
    
    // Застосовуємо сценарій
    applyUserScenario(scenario);
    
    // Додаємо клас до body для CSS-стилізації
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('scenario-beginner', 'scenario-normal', 'scenario-advanced');
      document.body.classList.add(`scenario-${scenario}`);
    }
    
  } catch (e) {
    handleUIError('initUserScenario', e);
  }
}

/**
 * Застосовує користувацький сценарій до UI
 * @param {string} scenario - Назва сценарію (beginner, normal, advanced)
 */
function applyUserScenario(scenario) {
  if (!appReady) {
    return; // Не застосовуємо до готовності додатку
  }

  try {
    if (!scenario || !Object.values(SCENARIOS).includes(scenario)) {
      scenario = SCENARIOS.BEGINNER; // За замовчуванням
    }
    
    // Елементи для управління видимістю
    const elements = {
      // Статус дня
      dayStatus: safeGet('dayStatus'),
      dayComparison: safeGet('dayComparison'),
      
      // Додаткові індикатори
      giLoadDescription: safeGet('giLoadDescription'),
      bodySignal: safeGet('bodySignal'),
      enzymes: safeGet('enzymes'),
      
      // Деталі тарілки
      plateBalanceIndicator: document.querySelector('.plate-balance-indicator'),
      plateDayStory: document.querySelector('.plate-day-story'),
      
      // Додаткові описи (якщо є)
      balanceFeedback: safeGet('balanceFeedback'),
    };
    
    // Застосовуємо правила для кожного сценарію
    switch (scenario) {
      case SCENARIOS.BEGINNER:
        // Новичок: мінімум інформації
        if (elements.dayStatus) elements.dayStatus.classList.add('hidden');
        if (elements.dayComparison) elements.dayComparison.classList.add('hidden');
        if (elements.giLoadDescription) elements.giLoadDescription.classList.add('hidden');
        if (elements.bodySignal) elements.bodySignal.classList.add('hidden');
        if (elements.plateBalanceIndicator) elements.plateBalanceIndicator.classList.add('hidden');
        if (elements.plateDayStory) elements.plateDayStory.classList.add('hidden');
        // Ферменти показуємо, але без детального опису
        if (elements.enzymes) {
          // Можна додати клас для стилізації, якщо потрібно
        }
        break;
        
      case SCENARIOS.NORMAL:
        // Звичайний: стандартна інформація
        if (elements.dayStatus) elements.dayStatus.classList.remove('hidden');
        if (elements.dayComparison) elements.dayComparison.classList.add('hidden');
        if (elements.giLoadDescription) elements.giLoadDescription.classList.remove('hidden');
        if (elements.bodySignal) elements.bodySignal.classList.remove('hidden');
        if (elements.plateBalanceIndicator) elements.plateBalanceIndicator.classList.remove('hidden');
        if (elements.plateDayStory) elements.plateDayStory.classList.add('hidden');
        break;
        
      case SCENARIOS.ADVANCED:
        // Просунутий: максимум інформації
        if (elements.dayStatus) elements.dayStatus.classList.remove('hidden');
        if (elements.dayComparison) elements.dayComparison.classList.remove('hidden');
        if (elements.giLoadDescription) elements.giLoadDescription.classList.remove('hidden');
        if (elements.bodySignal) elements.bodySignal.classList.remove('hidden');
        if (elements.plateBalanceIndicator) elements.plateBalanceIndicator.classList.remove('hidden');
        if (elements.plateDayStory) elements.plateDayStory.classList.remove('hidden');
        break;
    }
    
  } catch (e) {
    handleUIError('applyUserScenario', e);
  }
}

/**
 * Змінює користувацький сценарій
 * @param {string} scenario - Новий сценарій (beginner, normal, advanced)
 */
function changeUserScenario(scenario) {
  try {
    if (!scenario || !Object.values(SCENARIOS).includes(scenario)) {
      if (typeof warn === 'function') {
        warn('[changeUserScenario] Невірний сценарій:', scenario);
      }
      return false;
    }
    
    // Зберігаємо новий сценарій
    try {
      localStorage.setItem(USER_SCENARIO_KEY, scenario);
    } catch (e) {
      handleUIError('changeUserScenario save', e);
      return false;
    }
    
    // Застосовуємо сценарій
    applyUserScenario(scenario);
    
    // Оновлюємо клас body
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('scenario-beginner', 'scenario-normal', 'scenario-advanced');
      document.body.classList.add(`scenario-${scenario}`);
    }
    
    // Оновлюємо UI для відображення змін
    if (typeof updateUI === 'function') {
      setTimeout(() => {
        updateUI();
      }, 100);
    }
    
    return true;
  } catch (e) {
    handleUIError('changeUserScenario', e);
    return false;
  }
}

/**
 * Перевіряє та автоматично оновлює сценарій на основі використання
 */
function checkAndUpdateScenario() {
  try {
    // Перевіряємо поточний сценарій
    let currentScenario = null;
    try {
      currentScenario = localStorage.getItem(USER_SCENARIO_KEY);
    } catch (e) {
      return; // Не можемо перевірити - виходимо
    }
    
    // Якщо сценарій не встановлено або це новичок
    if (!currentScenario || currentScenario === SCENARIOS.BEGINNER) {
      // Автоматично визначаємо новий сценарій
      const detectedScenario = autoDetectScenario();
      
      // Якщо визначений сценарій відрізняється - оновлюємо
      if (detectedScenario !== currentScenario) {
        changeUserScenario(detectedScenario);
        
        // Логуємо зміну сценарію
        if (typeof logAnalyticsEvent === 'function') {
          logAnalyticsEvent('scenario_changed', { 
            from: currentScenario || 'none',
            to: detectedScenario 
          });
        }
      }
    }
    
  } catch (e) {
    handleUIError('checkAndUpdateScenario', e);
  }
}

// Експорт для використання в браузері
if (typeof window !== 'undefined') {
  window.changeUserScenario = changeUserScenario;
  window.getCurrentScenario = function() {
    try {
      return localStorage.getItem(USER_SCENARIO_KEY) || SCENARIOS.BEGINNER;
    } catch (e) {
      return SCENARIOS.BEGINNER;
    }
  };
}

/* ============================================================================
   🛡️ ERROR HANDLING - Централізований обробник помилок
   ============================================================================ */

// Масив для зберігання помилок у пам'яті (для PROD_MODE)
const errorBuffer = [];
const MAX_ERRORS_IN_BUFFER = 50; // Максимальна кількість збережених помилок

/**
 * Зберігає помилку в буфер пам'яті (для PROD_MODE)
 * @param {Object} errorInfo - Інформація про помилку
 */
function saveErrorToBuffer(errorInfo) {
  errorBuffer.push({
    ...errorInfo,
    timestamp: new Date().toISOString()
  });
  
  // Обмежуємо розмір буфера
  if (errorBuffer.length > MAX_ERRORS_IN_BUFFER) {
    errorBuffer.shift(); // Видаляємо найстарішу помилку
  }
}

/**
 * Обробник синхронних помилок (window.onerror)
 * @param {string} message - Повідомлення про помилку
 * @param {string} source - URL файлу, де сталася помилка
 * @param {number} lineno - Номер рядка
 * @param {number} colno - Номер колонки
 * @param {Error} error - Об'єкт помилки (може бути null)
 * @returns {boolean} - true якщо помилку оброблено, false якщо передати далі
 */
function handleGlobalError(message, source, lineno, colno, error) {
  const errorInfo = {
    type: 'SYNC_ERROR',
    message: message || 'Unknown error',
    source: source || 'unknown',
    line: lineno || 0,
    column: colno || 0,
    stack: error && error.stack ? error.stack : null,
    errorName: error && error.name ? error.name : 'Error'
  };

  // Перевіряємо доступність DEV_MODE
  const isDevMode = (typeof window !== 'undefined' && window.DEV_MODE) || 
                    (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                    false;

  if (isDevMode) {
    // DEV_MODE: детальне логування
    if (typeof console !== 'undefined' && console.error) {
      console.error('========================================');
      console.error('[ERROR HANDLER] Синхронна помилка');
      console.error('Тип:', errorInfo.errorName);
      console.error('Повідомлення:', errorInfo.message);
      console.error('Файл:', errorInfo.source);
      console.error('Рядок:', errorInfo.line, 'Колонка:', errorInfo.column);
      if (errorInfo.stack) {
        console.error('Stack trace:');
        console.error(errorInfo.stack);
      }
      console.error('========================================');
    }
  } else {
    // PROD_MODE: зберігаємо коротку інформацію в пам'яті (без stack trace)
    const prodErrorInfo = {
      type: errorInfo.type,
      message: errorInfo.message,
      source: errorInfo.source,
      line: errorInfo.line,
      column: errorInfo.column,
      errorName: errorInfo.errorName
      // НЕ зберігаємо stack в PROD_MODE
    };
    saveErrorToBuffer(prodErrorInfo);
  }

  // Повертаємо false, щоб дозволити браузеру обробити помилку стандартним чином
  return false;
}

/**
 * Обробник необроблених відхилень промісів (window.onunhandledrejection)
 * @param {PromiseRejectionEvent} event - Подія відхилення промісу
 */
function handleUnhandledRejection(event) {
  const error = event.reason;
  
  let errorInfo = {
    type: 'PROMISE_REJECTION',
    message: 'Unhandled Promise Rejection',
    errorName: 'PromiseRejection',
    stack: null
  };

  // Витягуємо інформацію з помилки
  if (error instanceof Error) {
    errorInfo.message = error.message || errorInfo.message;
    errorInfo.errorName = error.name || errorInfo.errorName;
    errorInfo.stack = error.stack || null;
  } else if (typeof error === 'string') {
    errorInfo.message = error;
  } else if (error && typeof error === 'object') {
    errorInfo.message = String(error);
    if (error.message) errorInfo.message = String(error.message);
    if (error.name) errorInfo.errorName = String(error.name);
    if (error.stack) errorInfo.stack = String(error.stack);
  }

  // Перевіряємо доступність DEV_MODE
  const isDevMode = (typeof window !== 'undefined' && window.DEV_MODE) || 
                    (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                    false;

  if (isDevMode) {
    // DEV_MODE: детальне логування
    if (typeof console !== 'undefined' && console.error) {
      console.error('========================================');
      console.error('[ERROR HANDLER] Необроблене відхилення промісу');
      console.error('Тип:', errorInfo.errorName);
      console.error('Повідомлення:', errorInfo.message);
      if (errorInfo.stack) {
        console.error('Stack trace:');
        console.error(errorInfo.stack);
      }
      if (error && typeof error === 'object') {
        console.error('Об\'єкт помилки:', error);
      }
      console.error('========================================');
    }
  } else {
    // PROD_MODE: зберігаємо коротку інформацію в пам'яті (без stack trace)
    const prodErrorInfo = {
      type: errorInfo.type,
      message: errorInfo.message,
      errorName: errorInfo.errorName
      // НЕ зберігаємо stack в PROD_MODE
    };
    saveErrorToBuffer(prodErrorInfo);
  }

  // Запобігаємо показу помилки в консолі браузера (опціонально)
  // event.preventDefault(); // Розкоментуйте, якщо хочете повністю приховати помилку
}

/**
 * Ініціалізація глобальних обробників помилок
 */
function initErrorHandlers() {
  if (typeof window === 'undefined') {
    return; // Не браузерне середовище
  }

  try {
    // Обробник синхронних помилок
    window.onerror = handleGlobalError;
    
    // Обробник необроблених відхилень промісів
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    
    // Логуємо тільки в DEV_MODE
    const isDevMode = (window.DEV_MODE) || 
                      (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                      false;
    
    if (isDevMode && typeof console !== 'undefined' && console.log) {
      console.log('[ERROR HANDLER] Глобальні обробники помилок ініціалізовано');
    }
  } catch (e) {
    // Якщо щось пішло не так під час ініціалізації - логуємо, але не падаємо
    if (typeof console !== 'undefined' && console.error) {
      console.error('[ERROR HANDLER] Помилка ініціалізації обробників:', e);
    }
  }
}

/**
 * Отримати буфер помилок (для зовнішнього використання, наприклад для відправки на сервер)
 * @returns {Array} Копія буфера помилок
 */
function getErrorBuffer() {
  return JSON.parse(JSON.stringify(errorBuffer)); // Повертаємо копію
}

/**
 * Очистити буфер помилок
 */
function clearErrorBuffer() {
  errorBuffer.length = 0;
}

/**
 * Обробник помилок UI (не критичні помилки інтерфейсу)
 * @param {string} context - Контекст, де сталася помилка (назва функції або компонента)
 * @param {Error|any} error - Помилка або об'єкт з інформацією про помилку
 */
function handleUIError(context, error) {
  try {
    // Перевіряємо доступність DEV_MODE
    const isDevMode = (typeof window !== 'undefined' && window.DEV_MODE) || 
                      (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                      false;

    if (isDevMode) {
      // DEV_MODE: виводимо попередження з контекстом
      if (typeof console !== 'undefined' && console.warn) {
        const contextStr = context || 'Unknown context';
        if (error instanceof Error) {
          console.warn(`[UI Error] ${contextStr}:`, error.message, error);
        } else if (typeof error === 'string') {
          console.warn(`[UI Error] ${contextStr}:`, error);
        } else {
          console.warn(`[UI Error] ${contextStr}:`, error);
        }
      }
    }
    // PROD_MODE: мовчазно ігноруємо
  } catch (e) {
    // Якщо сама handleUIError падає - ігноруємо, щоб не ламати додаток
  }
}

/**
 * Перевірка здоров'я додатку (health check)
 * Перевіряє критичні компоненти та повертає статус
 * @returns {Object} Об'єкт зі статусом компонентів
 */
function checkAppHealth() {
  const health = {
    overall: 'unknown',
    state: {
      exists: false,
      valid: false,
      hasPlate: false,
      hasDailyNorm: false,
      details: {}
    },
    dom: {
      initialized: false,
      keyElements: 0,
      totalElements: 0,
      details: {}
    },
    storage: {
      available: false,
      writable: false,
      details: {}
    },
    charts: {
      initialized: false,
      updateFunction: false,
      details: {}
    },
    timestamp: new Date().toISOString()
  };

  try {
    // ========== ПЕРЕВІРКА STATE ==========
    if (typeof state !== 'undefined' && state !== null) {
      health.state.exists = true;
      
      // Перевірка основної структури
      health.state.hasPlate = typeof state.plate === 'object' && state.plate !== null;
      health.state.hasDailyNorm = typeof state.dailyNorm === 'object' && state.dailyNorm !== null;
      
      // Детальна перевірка
      health.state.details = {
        energy: typeof state.energy === 'number',
        glucose: typeof state.glucose === 'number',
        water: typeof state.water === 'number',
        enzymes: typeof state.enzymes === 'number',
        goal: typeof state.goal === 'string' && state.goal.length > 0,
        plate: health.state.hasPlate ? {
          protein: typeof state.plate.protein === 'number',
          fat: typeof state.plate.fat === 'number',
          carbs: typeof state.plate.carbs === 'number',
          calories: typeof state.plate.calories === 'number'
        } : null,
        dailyNorm: health.state.hasDailyNorm ? {
          calories: typeof state.dailyNorm.calories === 'number',
          protein: typeof state.dailyNorm.protein === 'number',
          fat: typeof state.dailyNorm.fat === 'number',
          carbs: typeof state.dailyNorm.carbs === 'number'
        } : null
      };

      // Валідація: всі ключові поля присутні та валідні
      const allDetailsValid = Object.values(health.state.details).every(val => {
        if (typeof val === 'object' && val !== null) {
          return Object.values(val).every(v => v === true);
        }
        return val === true;
      });

      health.state.valid = allDetailsValid;
    }

    // ========== ПЕРЕВІРКА DOM ==========
    if (typeof DOM !== 'undefined' && typeof DOM === 'object') {
      const keyElements = [
        'foodSelect',
        'energyEl',
        'glucoseEl',
        'plateInfo',
        'dayStatusEl'
      ];

      health.dom.details = {};
      
      keyElements.forEach(key => {
        const element = DOM[key];
        health.dom.details[key] = element !== null && element !== undefined;
        if (health.dom.details[key]) {
          health.dom.keyElements++;
        }
      });

      // Перевірка всіх елементів в DOM
      const allDomKeys = Object.keys(DOM);
      health.dom.totalElements = allDomKeys.length;
      
      // DOM вважається ініціалізованим, якщо є хоча б ключові елементи
      health.dom.initialized = health.dom.keyElements >= 3;
    }

    // ========== ПЕРЕВІРКА LOCALSTORAGE ==========
    if (typeof window !== 'undefined' && typeof Storage !== 'undefined') {
      try {
        // Перевірка доступності
        health.storage.available = 'localStorage' in window;
        
        if (health.storage.available) {
          try {
            // Тест запису/читання
            const testKey = '__health_check__';
            const testValue = Date.now().toString();
            localStorage.setItem(testKey, testValue);
            const readValue = localStorage.getItem(testKey);
            localStorage.removeItem(testKey);
            
            health.storage.writable = readValue === testValue;
            health.storage.details = {
              available: true,
              writable: health.storage.writable,
              quota: 'unknown' // Квота не доступна без спеціальних API
            };
          } catch (e) {
            health.storage.writable = false;
            health.storage.details = {
              available: true,
              writable: false,
              error: e.message || 'Write test failed'
            };
          }
        }
      } catch (e) {
        health.storage.details = {
          available: false,
          error: e.message || 'Storage check failed'
        };
      }
    }

    // ========== ПЕРЕВІРКА CHARTS ==========
    if (typeof window !== 'undefined') {
      health.charts.updateFunction = typeof window.updateCharts === 'function';
      health.charts.chartJsLoaded = typeof window.Chart !== 'undefined';
      
      health.charts.details = {
        updateFunction: health.charts.updateFunction,
        chartJsLoaded: health.charts.chartJsLoaded,
        canvasGlucose: false,
        canvasEnergy: false
      };

      // Перевірка canvas елементів
      if (typeof document !== 'undefined') {
        try {
          const glucoseCanvas = document.getElementById('glucoseChart');
          const energyCanvas = document.getElementById('energyChart');
          health.charts.details.canvasGlucose = glucoseCanvas !== null;
          health.charts.details.canvasEnergy = energyCanvas !== null;
        } catch (e) {
          health.charts.details.canvasError = e.message;
        }
      }

      health.charts.initialized = health.charts.updateFunction && 
                                   health.charts.chartJsLoaded &&
                                   (health.charts.details.canvasGlucose || health.charts.details.canvasEnergy);
    }

    // ========== ВИЗНАЧЕННЯ ЗАГАЛЬНОГО СТАТУСУ ==========
    const criticalChecks = [
      health.state.exists && health.state.valid,
      health.dom.initialized,
      health.storage.available
    ];

    const allCritical = criticalChecks.every(check => check === true);
    const someCritical = criticalChecks.some(check => check === true);

    if (allCritical) {
      health.overall = 'healthy';
    } else if (someCritical) {
      health.overall = 'degraded';
    } else {
      health.overall = 'unhealthy';
    }

  } catch (error) {
    health.overall = 'error';
    health.error = {
      message: error.message || 'Unknown error',
      stack: error.stack
    };
  }

  // ========== ЛОГУВАННЯ (тільки в DEV_MODE) ==========
  const isDevMode = (typeof window !== 'undefined' && window.DEV_MODE) || 
                    (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                    false;

  if (isDevMode && typeof console !== 'undefined' && console.table) {
    console.log('========================================');
    console.log('[HEALTH CHECK] Статус додатку');
    console.log('========================================');
    
    // Загальний статус
    const statusEmoji = {
      'healthy': '✅',
      'degraded': '⚠️',
      'unhealthy': '❌',
      'error': '💥',
      'unknown': '❓'
    };
    
    console.log(`${statusEmoji[health.overall] || '❓'} Загальний статус: ${health.overall.toUpperCase()}`);
    console.log('');
    
    // Детальна таблиця
    const healthTable = {
      'Компонент': [],
      'Статус': [],
      'Деталі': []
    };

    // State
    healthTable['Компонент'].push('State');
    healthTable['Статус'].push(health.state.valid ? '✅ OK' : '❌ Error');
    healthTable['Деталі'].push(
      health.state.exists 
        ? `plate: ${health.state.hasPlate ? '✓' : '✗'}, dailyNorm: ${health.state.hasDailyNorm ? '✓' : '✗'}`
        : 'Не ініціалізовано'
    );

    // DOM
    healthTable['Компонент'].push('DOM');
    healthTable['Статус'].push(health.dom.initialized ? '✅ OK' : '⚠️ Частково');
    healthTable['Деталі'].push(
      `Ключові: ${health.dom.keyElements}/5, Всього: ${health.dom.totalElements}`
    );

    // Storage
    healthTable['Компонент'].push('localStorage');
    healthTable['Статус'].push(
      health.storage.writable ? '✅ OK' : 
      health.storage.available ? '⚠️ Read-only' : 
      '❌ Недоступний'
    );
    healthTable['Деталі'].push(
      health.storage.writable 
        ? 'Доступний для запису' 
        : health.storage.details.error || 'Недоступний'
    );

    // Charts
    healthTable['Компонент'].push('Charts');
    healthTable['Статус'].push(health.charts.initialized ? '✅ OK' : '⚠️ Частково');
    healthTable['Деталі'].push(
      `updateCharts: ${health.charts.updateFunction ? '✓' : '✗'}, Chart.js: ${health.charts.chartJsLoaded ? '✓' : '✗'}`
    );

    console.table(healthTable);
    console.log('========================================');
  }

  return health;
}

// Експортуємо функції для доступу з консолі (опціонально)
if (typeof window !== 'undefined') {
  window.getErrorBuffer = getErrorBuffer;
  window.clearErrorBuffer = clearErrorBuffer;
  window.checkAppHealth = checkAppHealth; // Експортуємо для ручної перевірки
}

// Ініціалізуємо обробники помилок одразу після завантаження
// Використовуємо безпечну перевірку window
if (typeof window !== 'undefined') {
  // Якщо DOM ще не готовий - ініціалізуємо одразу
  if (document.readyState === 'loading') {
    // DOM ще завантажується - ініціалізуємо після завантаження
    if (document.addEventListener) {
      document.addEventListener('DOMContentLoaded', initErrorHandlers);
    } else {
      // Fallback для старих браузерів
      window.addEventListener('load', initErrorHandlers);
    }
  } else {
    // DOM вже готовий - ініціалізуємо одразу
    initErrorHandlers();
  }
}

/* ============================================================================
   🌐 LOCALIZATION - Мови та переклади
   ============================================================================ */

// Словник перекладів
const translations = {
  ua: {
    // Загальні
    appTitle: 'NutriSim',
    appSubtitle: 'Конструктор раціону та симуляція ШКТ',
    loading: 'Завантаження...',
    
    // Навігація
    navHome: 'Головна',
    navFood: 'Їжа',
    navAnalysis: 'Аналіз',
    navRation: 'Раціон',
    navSettings: 'Налаштування',
    navAccount: 'Акаунт',
    
    // Стан організму
    organismState: 'Стан організму',
    energy: 'Енергія',
    glucose: 'Глюкоза',
    enzymeActivity: 'Активність ферментів',
    water: 'Вода',
    drinkWater: 'Випити воду (+250 мл)',
    giLoad: 'Навантаження на ШКТ',
    bodySignal: 'Сигнал організму',
    
    // Статус дня
    dayStatus: 'Статус дня',
    analyzing: 'Аналізую ваш раціон...',
    
    // Тарілка
    plateComposition: 'Склад тарілки',
    empty: 'Додай продукти, щоб побачити склад тарілки 🍽️',
    protein: 'Білки',
    fat: 'Жири',
    carbs: 'Вуглеводи',
    calories: 'Калорії',
    
    // Зʼїдено сьогодні
    eatenToday: 'З\'їдено сьогодні',
    nothingEaten: 'Почнемо з першого прийому їжі 🍽️',
    delete: 'Прибрати',
    undo: 'Повернути',
    deletedUndo: 'Продукт прибрано. Повернути?',
    
    // Їжа
    selectFood: 'Що ти сьогодні з\'їла?',
    portion: 'Скільки грамів?',
    mealType: 'Коли це було?',
    breakfast: 'Сніданок',
    lunch: 'Обід',
    dinner: 'Вечеря',
    snack: 'Перекус',
    eveningSnack: 'Передвечерок',
    eat: 'З\'їсти',
    
    // Аналіз
    analysis: 'Аналіз раціону',
    recommendations: 'Рекомендації',
    
    // Раціон
    ration: 'Раціон',
    viewMode: 'Перегляд',
    planMode: 'Планування',
    selectDate: 'Вибрати дату:',
    dayState: 'Стан дня',
    planVsFact: 'План vs Факт',
    usePlan: 'Використати план дня',
    planned: 'Заплановано',
    eaten: 'З\'їдено',
    nothingAdded: 'Ще нічого не додано',
    
    // Автентифікація
    auth: 'Вхід / Реєстрація',
    registration: 'Реєстрація',
    login: 'Вхід',
    email: 'Електронна пошта',
    password: 'Пароль',
    register: 'Зареєструватись',
    loginAction: 'Увійти',
    or: 'Або',
    haveAccount: 'Вже маєте акаунт? Увійти',
    noAccount: 'Немає акаунта? Зареєструватись',
    loggedInAs: 'Ви увійшли як:',
    logout: 'Вийти',
    notLoggedIn: 'Вхід не виконано',
    loggedIn: 'Вхід виконано',
    dataSynced: 'Дані синхронізовано',
    
    // Налаштування
    personalization: 'Персоналізація',
    age: 'Вік',
    gender: 'Стать',
    female: 'Жінка',
    male: 'Чоловік',
    activity: 'Активність',
    lowActivity: 'Низька активність',
    moderateActivity: 'Помірна активність',
    highActivity: 'Висока активність',
    goal: 'Мета користувача',
    goalMaintain: 'Підтримка ваги',
    goalLose: 'Зниження ваги',
    goalGain: 'Набір маси',
    goalRecover: 'Відновлення після хвороби',
    calculateNorms: 'Розрахувати норми',
    normsApplied: 'Персональні норми застосовано',
    language: 'Мова',
    languageUa: 'Українська',
    languageEn: 'English',
    
    // Продукти
    myProducts: 'Мої продукти',
    addProduct: 'Створити свій продукт',
    productName: 'Назва продукту',
    category: 'Категорія',
    add: 'Зберегти',
    edit: 'Змінити',
    cancel: 'Скасувати',
    cancelEdit: 'Скасувати',
    myProductsList: 'Твої продукти',
    noProducts: 'Поки що немає твоїх продуктів. Створи перший! 🍎',
    
    // GI Load
    giLoadLow: 'Низьке',
    giLoadMedium: 'Середнє',
    giLoadHigh: 'Високе',
    giLoadNormal: 'ШКТ працює в нормальному режимі',
    
    // Body Signals
    lightness: 'Легкість',
    heaviness: 'Важкість',
    drowsiness: 'Сонливість',
    energySurge: 'Сплеск енергії'
  },
  en: {
    // General
    appTitle: 'NutriSim',
    appSubtitle: 'Diet planner and GI tract simulator',
    loading: 'Loading...',
    
    // Navigation
    navHome: 'Home',
    navFood: 'Food',
    navAnalysis: 'Analysis',
    navRation: 'Ration',
    navSettings: 'Settings',
    navAccount: 'Account',
    
    // Organism state
    organismState: 'Organism State',
    energy: 'Energy',
    glucose: 'Glucose',
    enzymeActivity: 'Enzyme Activity',
    water: 'Water',
    drinkWater: 'Drink water (+250 ml)',
    giLoad: 'GI Tract Load',
    bodySignal: 'Body Signal',
    
    // Day status
    dayStatus: 'Day Status',
    analyzing: 'Analyzing your diet...',
    
    // Plate
    plateComposition: 'Plate Composition',
    empty: 'Empty so far',
    protein: 'Protein',
    fat: 'Fat',
    carbs: 'Carbs',
    calories: 'Calories',
    
    // Eaten today
    eatenToday: 'Eaten Today',
    nothingEaten: 'Nothing eaten today yet',
    delete: 'Delete',
    undo: 'Undo',
    deletedUndo: 'Product deleted. Undo?',
    
    // Food
    selectFood: 'Select Food',
    portion: 'Portion (g)',
    mealType: 'Meal Type',
    breakfast: 'Breakfast',
    lunch: 'Lunch',
    dinner: 'Dinner',
    snack: 'Snack',
    eveningSnack: 'Evening Snack',
    eat: 'Eat',
    
    // Analysis
    analysis: 'Diet Analysis',
    recommendations: 'Recommendations',
    
    // Ration
    ration: 'Ration',
    viewMode: 'View',
    planMode: 'Planning',
    selectDate: 'Select Date:',
    dayState: 'Day State',
    planVsFact: 'Plan vs Fact',
    usePlan: 'Use Day Plan',
    planned: 'Planned',
    eaten: 'Eaten',
    nothingAdded: 'Nothing added yet',
    
    // Authentication
    auth: 'Login / Registration',
    registration: 'Registration',
    login: 'Login',
    email: 'Email',
    password: 'Password',
    register: 'Register',
    loginAction: 'Login',
    or: 'Or',
    haveAccount: 'Already have an account? Login',
    noAccount: 'No account? Register',
    loggedInAs: 'You are logged in as:',
    logout: 'Logout',
    notLoggedIn: 'Not logged in',
    loggedIn: 'Logged in',
    dataSynced: 'Data synchronized',
    
    // Settings
    personalization: 'Personalization',
    age: 'Age',
    gender: 'Gender',
    female: 'Female',
    male: 'Male',
    activity: 'Activity',
    lowActivity: 'Low activity',
    moderateActivity: 'Moderate activity',
    highActivity: 'High activity',
    goal: 'User Goal',
    goalMaintain: 'Maintain weight',
    goalLose: 'Lose weight',
    goalGain: 'Gain weight',
    goalRecover: 'Recovery after illness',
    calculateNorms: 'Calculate Norms',
    normsApplied: 'Personal norms applied',
    language: 'Language',
    languageUa: 'Українська',
    languageEn: 'English',
    
    // Products
    myProducts: 'My Products',
    addProduct: 'Add Product',
    productName: 'Product Name',
    category: 'Category',
    add: 'Add',
    edit: 'Edit',
    cancel: 'Cancel',
    cancelEdit: 'Cancel Editing',
    myProductsList: 'My Products List',
    noProducts: 'No products added',
    
    // GI Load
    giLoadLow: 'Low',
    giLoadMedium: 'Medium',
    giLoadHigh: 'High',
    giLoadNormal: 'GI tract works in normal mode',
    
    // Body Signals
    lightness: 'Lightness',
    heaviness: 'Heaviness',
    drowsiness: 'Drowsiness',
    energySurge: 'Energy Surge'
  }
};

// Отримує переклад за ключем
function getText(key, fallback = '') {
  const lang = currentLanguage || 'ua';
  return translations[lang]?.[key] || translations.ua[key] || fallback || key;
}

// Встановлює мову
function setLanguage(lang) {
  // БЕЗПЕЧНА ПЕРЕВІРКА: функція може бути викликана до DOM готового
  if (typeof document === 'undefined' || !document.documentElement) {
    if (typeof warn === 'function') warn('[DEBUG] setLanguage: document is not ready yet');
    return;
  }
  
  if (!translations[lang]) {
    console.error('Invalid language:', lang);
    return;
  }
  
  try {
    currentLanguage = lang;
    
    // Зберігаємо в settings користувача
    const user = getCurrentUser();
    if (user) {
      user.settings = user.settings || {};
      user.settings.language = lang;
      
      // БЕЗПЕЧНА ПЕРЕВІРКА: localStorage може бути недоступний
      try {
        // Оновлюємо користувача в localStorage (без повторної синхронізації)
        localStorage.setItem('currentUser', JSON.stringify(user));
        
        // Оновлюємо також в users
        const usersStr = localStorage.getItem('users');
        if (usersStr) {
          try {
            const users = JSON.parse(usersStr);
            if (users[user.email]) {
              users[user.email].settings = user.settings;
              localStorage.setItem('users', JSON.stringify(users));
            }
          } catch (e) {
            console.error('[DEBUG] setLanguage: Failed to parse users:', e);
          }
        }
      } catch (e) {
        if (typeof warn === 'function') warn('[DEBUG] setLanguage: localStorage error (private mode?):', e);
      }
    } else {
      // Якщо не авторизований, зберігаємо в localStorage
      try {
        localStorage.setItem('language', lang);
      } catch (e) {
        if (typeof warn === 'function') warn('[DEBUG] setLanguage: localStorage error (private mode?):', e);
      }
    }
    
    // Оновлюємо UI
    applyTranslations();
    
    // Оновлюємо атрибут lang HTML (перевірка вже виконана на початку функції)
    document.documentElement.lang = lang === 'ua' ? 'uk' : 'en';
  } catch (error) {
    console.error('[DEBUG] ERROR in setLanguage:', error);
  }
}

// Завантажує мову з settings
function loadLanguage() {
  // БЕЗПЕЧНА ПЕРЕВІРКА: функція може бути викликана до DOM готового
  if (typeof document === 'undefined' || !document.documentElement) {
    if (typeof warn === 'function') warn('[DEBUG] loadLanguage: document is not ready yet');
    return;
  }
  
  try {
    const user = getCurrentUser();
    if (user && user.settings && user.settings.language) {
      currentLanguage = user.settings.language;
    } else {
      // БЕЗПЕЧНА ПЕРЕВІРКА: localStorage може бути недоступний
      try {
        const savedLang = localStorage.getItem('language');
        currentLanguage = savedLang || 'ua';
      } catch (e) {
        if (typeof warn === 'function') warn('[DEBUG] loadLanguage: localStorage error (private mode?):', e);
        currentLanguage = 'ua'; // Значення за замовчуванням
      }
    }
    
    // БЕЗПЕЧНА ПЕРЕВІРКА: document.documentElement може бути не готовий
    if (document && document.documentElement) {
      document.documentElement.lang = currentLanguage === 'ua' ? 'uk' : 'en';
    }
    
    applyTranslations();
  } catch (error) {
    console.error('[DEBUG] ERROR in loadLanguage:', error);
  }
}

// Застосовує переклади до UI
function applyTranslations() {
  // БЕЗПЕЧНА ПЕРЕВІРКА: функція може бути викликана до DOM готового
  if (typeof document === 'undefined' || !document.querySelectorAll) {
    if (typeof warn === 'function') warn('[DEBUG] applyTranslations: document is not ready yet');
    return;
  }
  
  try {
    // Оновлюємо елементи з data-i18n атрибутом
    const elements = document.querySelectorAll('[data-i18n]');
    if (elements && elements.forEach) {
      elements.forEach(el => {
        try {
          const key = el.getAttribute('data-i18n');
          const text = getText(key);
          if (text) {
            if (el.tagName === 'INPUT' && el.type !== 'submit' && el.type !== 'button') {
              el.placeholder = text;
            } else if (el.tagName === 'OPTION') {
              el.textContent = text;
            } else {
              el.textContent = text;
            }
          }
        } catch (e) {
          if (typeof warn === 'function') warn('[DEBUG] applyTranslations: error updating element:', e);
        }
      });
    }
    
    // Оновлюємо title
    const titleEl = document.querySelector('title');
    if (titleEl) {
      titleEl.textContent = `${getText('appTitle')} — ${getText('appSubtitle')}`;
    }
  } catch (error) {
    console.error('[DEBUG] ERROR in applyTranslations:', error);
  }
}

/* ============================================================================
   🍎 FOODS DATABASE - База продуктів
   ============================================================================ */

let foods = [
  // М'ясо та птиця
  { name: "Куряче філе", category: "М'ясо", protein: 23, fat: 1.2, carbs: 0, gi: 0 },
  { name: "Яловичина", category: "М'ясо", protein: 26, fat: 19, carbs: 0, gi: 0 },
  { name: "Свинина", category: "М'ясо", protein: 16, fat: 21, carbs: 0, gi: 0 },
  { name: "Індичка", category: "М'ясо", protein: 25, fat: 2, carbs: 0, gi: 0 },

  // Риба
  { name: "Лосось", category: "Риба", protein: 20, fat: 13, carbs: 0, gi: 0 },
  { name: "Тунець", category: "Риба", protein: 23, fat: 1, carbs: 0, gi: 0 },
  { name: "Форель", category: "Риба", protein: 20, fat: 5, carbs: 0, gi: 0 },

  // Молочні продукти
  { name: "Молоко 2.5%", category: "Молочні", protein: 2.8, fat: 2.5, carbs: 4.7, gi: 30, lactose: true },
  { name: "Сир твердий", category: "Молочні", protein: 25, fat: 30, carbs: 2, gi: 0, lactose: true },
  { name: "Йогурт 3.2%", category: "Молочні", protein: 5, fat: 3.2, carbs: 4, gi: 35, lactose: true },
  { name: "Творог", category: "Молочні", protein: 18, fat: 9, carbs: 3, gi: 30, lactose: true },

  // Яйця
  { name: "Яйце куряче", category: "Яйця", protein: 13, fat: 11, carbs: 0.7, gi: 0 },

  // Крупи
  { name: "Рис білий", category: "Крупи", protein: 7, fat: 0.7, carbs: 77, gi: 70 },
  { name: "Гречка", category: "Крупи", protein: 12, fat: 3, carbs: 62, gi: 50 },
  { name: "Вівсянка", category: "Крупи", protein: 12, fat: 6, carbs: 60, gi: 40 },

  // Овочі
  { name: "Броколі", category: "Овочі", protein: 3, fat: 0.4, carbs: 7, gi: 15 },
  { name: "Помідор", category: "Овочі", protein: 0.9, fat: 0.2, carbs: 3.9, gi: 15 },
  { name: "Огірок", category: "Овочі", protein: 0.8, fat: 0.1, carbs: 2.8, gi: 15 },
  { name: "Морква", category: "Овочі", protein: 1.3, fat: 0.1, carbs: 7, gi: 35 },

  // Фрукти
  { name: "Яблуко", category: "Фрукти", protein: 0.4, fat: 0.4, carbs: 14, gi: 35 },
  { name: "Банан", category: "Фрукти", protein: 1.5, fat: 0.2, carbs: 21, gi: 60 },
  { name: "Апельсин", category: "Фрукти", protein: 0.9, fat: 0.2, carbs: 12, gi: 40 },

  // Горіхи
  { name: "Мигдаль", category: "Горіхи", protein: 21, fat: 49, carbs: 22, gi: 15 },
  { name: "Грецький горіх", category: "Горіхи", protein: 15, fat: 65, carbs: 14, gi: 15 },

  // Бобові
  { name: "Квасоля", category: "Бобові", protein: 21, fat: 2, carbs: 47, gi: 35 },
  { name: "Нут", category: "Бобові", protein: 19, fat: 6, carbs: 61, gi: 30 },

  // Хліб
  { name: "Хліб білий", category: "Хліб", protein: 8, fat: 1, carbs: 49, gi: 70 },
  { name: "Хліб чорний", category: "Хліб", protein: 6, fat: 1, carbs: 40, gi: 50 }
];

/* ============================================================================
   🧬 DIGESTION - Симуляція травлення та метаболізму
   ============================================================================ */

function estimateFiberByCategory(food) {
  // Приблизна оцінка клітковини на основі категорії (г на 100г продукту)
  const fiberByCategory = {
    'Овочі': 2.5,
    'Фрукти': 2.5,
    'Бобові': 7,
    'Крупи': 2,
    'Хліб': 3,
    'Горіхи': 10
  };
  return fiberByCategory[food.category] || 0;
}

function updateEnzymes(mealFiber = 0) {
  // Базове значення ферментів
  let baseEnzymes = 75;

  // Підвищення при регулярному харчуванні (якщо є калорії)
  if (state.plate.calories > 0) {
    baseEnzymes += 5; // Бонус за харчування
  }

  // Підвищення при наявності клітковини (накопичується)
  if (state.plate.fiber > 0) {
    baseEnzymes += Math.min(state.plate.fiber * 0.8, 15); // До +15% за клітковину
  }

  // Додатковий бонус за новий прийом їжі з клітковиною
  if (mealFiber > 0) {
    baseEnzymes += Math.min(mealFiber * 1.5, 5); // До +5% за нову клітковину
  }

  // Зниження при надлишку жирів
  if (state.plate.fat > state.dailyNorm.fat * 1.2) {
    const excessFatPercent = ((state.plate.fat - state.dailyNorm.fat * 1.2) / state.dailyNorm.fat) * 100;
    baseEnzymes -= Math.min(excessFatPercent * 0.4, 20); // До -20% за надлишок жирів
  }

  // Зниження при антибіотиках
  const antibioticToggle = safeGet("antibioticToggle");
  if (antibioticToggle?.checked) {
    baseEnzymes -= 20; // Значне зниження при антибіотиках
  }

  // Застосовуємо значення з обмеженням 0-100
  state.enzymes = Math.max(0, Math.min(100, baseEnzymes));
}

function digestMeal(meal, mealType = 'lunch') {
  // Симуляція травлення
  let energyGain = meal.calories * 0.05;
  
  // Вплив активності ферментів на травлення
  const enzymeMultiplier = state.enzymes / 100; // 0.0 - 1.0
  energyGain *= enzymeMultiplier;
  
  // Вплив гідратації на відновлення енергії
  if (state.water < state.dailyNorm.water * 0.5) {
    energyGain *= 0.7; // Повільніше відновлення при недостатній гідратації
  } else if (state.water >= state.dailyNorm.water) {
    energyGain *= 1.1; // Бонус до енергії при достатній гідратації
  }
  
  state.energy = Math.min(100, state.energy + energyGain);

  // Глюкоза залежить від ГІ та типу прийому їжі
  if (meal.gi > 0) {
    let glucoseImpact = (meal.carbs * meal.gi) / 100;
    
    // Вплив типу прийому їжі на стрибок глюкози
    const impactMultipliers = {
      'breakfast': 0.7,  // Сніданок: менший стрибок глюкози
      'lunch': 1.0,      // Обід: стандартний вплив
      'dinner': 1.0,     // Вечеря: стандартний стрибок
      'snack': 0.5       // Перекус: мінімальний вплив
    };
    
    glucoseImpact *= impactMultipliers[mealType] || 1.0;
    state.glucose = Math.min(140, state.glucose + glucoseImpact);
  }

  // Поступове зниження глюкози (залежить від типу прийому їжі)
  const glucoseReduction = {
    'breakfast': 10,     // Сніданок: стандартне зниження
    'lunch': 10,         // Обід: стандартне зниження
    'dinner': 5,         // Вечеря: повільніше зниження глюкози
    'snack': 8           // Перекус: помірне зниження
  };
  
  const reduction = glucoseReduction[mealType] || 10;
  const timeout = mealType === 'dinner' ? 8000 : 5000; // Вечеря: довший час до зниження
  
  setTimeout(() => {
    state.glucose = Math.max(70, state.glucose - reduction);
    updateUI();
  }, timeout);
}

/* ============================================================================
   🔧 DOM HELPERS - Допоміжні функції для роботи з DOM
   ============================================================================ */

/**
 * Безпечно отримує DOM елемент за ID
 * Повертає елемент або null якщо елемент не знайдено
 * 
 * @param {string} id - ID елемента
 * @returns {HTMLElement|null} - Знайдений елемент або null
 */
function safeGet(id) {
  // Перевірка: чи document доступний
  if (typeof document === 'undefined' || !document) {
    return null;
  }
  
  // Перевірка: чи ID передано
  if (!id || typeof id !== 'string') {
    return null;
  }
  
  try {
    const element = document.getElementById(id);
    return element; // Може бути null якщо елемент не знайдено
  } catch (e) {
    // Якщо помилка (наприклад, невалідний ID) - повертаємо null
    if (typeof warn === 'function') warn('[safeGet] Помилка отримання елемента:', id, e);
    return null;
  }
}

/* ============================================================================
   🧭 NAVIGATION - Навігація між секціями
   ============================================================================ */

let showSection = null; // Глобальна змінна для доступу з онбордингу

function initNavigation() {
  console.log("[DEBUG] initNavigation CALLED");
  
  // ВИПРАВЛЕННЯ: showSection завжди визначається, навіть якщо елементів немає
  showSection = function(name) {
    console.log("[DEBUG] showSection CALLED with name:", name);
    
    if (!name) {
      console.error("[DEBUG] showSection called without name");
      return;
    }

    try {
      // ВИПРАВЛЕННЯ: отримуємо елементи щоразу, щоб не залежати від замикання
  const navButtons = document.querySelectorAll(".bottom-nav button");
  const sections = document.querySelectorAll("section[data-section]");

      console.log("[DEBUG] showSection: navButtons found:", navButtons.length);
      console.log("[DEBUG] showSection: sections found:", sections.length);
      
      // ВИПРАВЛЕННЯ: не робимо return, просто не змінюємо DOM якщо елементів немає
      if (sections.length > 0) {
        console.log("[DEBUG] showSection: toggling sections");
    sections.forEach(sec => {
          if (sec && sec.dataset) {
      sec.classList.toggle("active", sec.dataset.section === name);
          }
    });
      }

      if (navButtons.length > 0) {
        console.log("[DEBUG] showSection: toggling buttons");
    navButtons.forEach(btn => {
          if (btn && btn.dataset) {
      btn.classList.toggle("active", btn.dataset.nav === name);
          }
        });
      }
      
      // Зберігаємо активну вкладку в localStorage
      try {
        localStorage.setItem('activeTab', name);
      } catch (e) {
        console.error("[DEBUG] Failed to save activeTab to localStorage:", e);
      }
      
      // Логуємо подію перегляду вкладки
      if (typeof logAnalyticsEvent === 'function') {
        logAnalyticsEvent('view_tab', { tab: name });
      }
      
      // Оновлюємо раціон при відкритті вкладки
      if (name === "ration" && typeof renderRation === 'function') {
        console.log("[DEBUG] showSection: calling renderRation");
        renderRation();
      }
      
      console.log("[DEBUG] showSection COMPLETED for:", name);
    } catch (error) {
      console.error("[DEBUG] ERROR in showSection:", error);
      console.error("[DEBUG] showSection error stack:", error.stack);
      // Не кидаємо помилку далі, щоб не блокувати застосунок
    }
  };
  
  try {
    const navButtons = document.querySelectorAll(".bottom-nav button");
    const sections = document.querySelectorAll("section[data-section]");
    
    console.log("[DEBUG] initNavigation: navButtons found:", navButtons.length);
    console.log("[DEBUG] initNavigation: sections found:", sections.length);

    // ВИПРАВЛЕННЯ: не робимо return, навіть якщо елементів немає
    if (!navButtons.length || !sections.length) {
      if (typeof warn === 'function') warn("[DEBUG] Navigation elements not found - navButtons:", navButtons.length, "sections:", sections.length);
      // showSection вже визначена вище, продовжуємо
    }

    // Завантажуємо збережену вкладку або використовуємо "home" за замовчуванням
    let savedTab = null;
    try {
      savedTab = localStorage.getItem('activeTab');
    } catch (e) {
      console.error("Failed to read activeTab from localStorage:", e);
    }
    
    // Валідація збереженої вкладки
    const validTabs = ['home', 'food', 'analysis', 'ration', 'settings'];
    const initialTab = (savedTab && validTabs.includes(savedTab)) ? savedTab : "home";
    
    showSection(initialTab);

    // ВИПРАВЛЕННЯ: додаємо слухачі тільки якщо кнопки знайдені
    if (navButtons.length > 0) {
      console.log("[DEBUG] initNavigation: attaching click listeners");
      navButtons.forEach((btn, index) => {
        if (btn && btn.dataset && btn.dataset.nav) {
          console.log("[DEBUG] initNavigation: attaching listener to button", index, "with nav:", btn.dataset.nav);
    btn.addEventListener("click", () => {
            console.log("[DEBUG] initNavigation: button clicked, nav:", btn.dataset.nav);
            if (btn.dataset.nav) {
      showSection(btn.dataset.nav);
            }
          });
        } else {
          if (typeof warn === 'function') warn("[DEBUG] initNavigation: button", index, "missing dataset or nav attribute");
        }
      });
    }
    
    console.log("[DEBUG] initNavigation COMPLETED");
  } catch (error) {
    console.error("[DEBUG] ERROR in initNavigation:", error);
    console.error("[DEBUG] initNavigation error stack:", error.stack);
    // Не кидаємо помилку далі, щоб не блокувати застосунок
  }
}

/* ============================================================================
   💾 DOM CACHE - Кеш DOM елементів та їх ініціалізація
   ============================================================================ */

let foodSelect, portionInput, plateInfo, energyEl, glucoseEl;
let caloriesText, proteinText, fatText, carbsText;
let caloriesBar, proteinBar, fatBar, carbsBar;
let analysisList, adviceList;
let plateChart;
let mealTypeSelect;
let waterEl, drinkWaterBtn;
let dailyNormsContainer;
let dayStatusEl;
let dayTypeEl;
let dayComparisonEl;
let enzymesEl;
let giLoadLevelEl, giLoadDescriptionEl;
let bodySignalEl;
let predictionPreviewEl, predictedEnergyEl, predictedGlucoseEl;
let personalizationFeedbackEl, personalizationNormsEl;

// Централізований об'єкт DOM (нова структура для майбутнього рефакторингу)
// Заповнюється в initDOMElements() через safeGet
const DOM = {};

function initDOMElements() {
  // РАННЯ ПЕРЕВІРКА: чи DOM доступний
  if (typeof document === 'undefined' || !document) {
    if (typeof warn === 'function') warn('[initDOMElements] DOM недоступний. Ініціалізацію пропущено.');
    return;
  }

  // Об'єкт для звіту про ініціалізацію
  const initReport = {};

  try {
    // БЕЗПЕЧНА ініціалізація з перевіркою кожного елемента
    foodSelect = safeGet("foodSelect");
    DOM.foodSelect = foodSelect; // Нова структура DOM
    initReport["foodSelect"] = !!foodSelect;

    portionInput = safeGet("portion");
    DOM.portionInput = portionInput;
    initReport["portionInput"] = !!portionInput;

    mealTypeSelect = safeGet("mealTypeSelect");
    DOM.mealTypeSelect = mealTypeSelect;
    initReport["mealTypeSelect"] = !!mealTypeSelect;
    
    // Ініціалізація швидких кнопок для типу прийому (не критично якщо не вдалося)
    try {
      initMealTypeButtons();
    } catch (e) {
      if (typeof warn === 'function') warn('[initDOMElements] Помилка ініціалізації mealTypeButtons:', e);
    }
    
    // Ініціалізація швидких кнопок для порції (не критично якщо не вдалося)
    try {
      initPortionButtons();
    } catch (e) {
      if (typeof warn === 'function') warn('[initDOMElements] Помилка ініціалізації portionButtons:', e);
    }
    
    // Ініціалізація вибору продукту з preview (не критично якщо не вдалося)
    try {
      initFoodSelectPreview();
    } catch (e) {
      if (typeof warn === 'function') warn('[initDOMElements] Помилка ініціалізації foodSelectPreview:', e);
    }

    plateInfo = safeGet("plateInfo");
    DOM.plateInfo = plateInfo;
    initReport["plateInfo"] = !!plateInfo;

    energyEl = safeGet("energy");
    DOM.energyEl = energyEl;
    initReport["energy"] = !!energyEl;

    glucoseEl = safeGet("glucose");
    DOM.glucoseEl = glucoseEl;
    initReport["glucose"] = !!glucoseEl;

    waterEl = safeGet("water");
    DOM.waterEl = waterEl;
    initReport["water"] = !!waterEl;

    drinkWaterBtn = safeGet("drinkWaterBtn");
    DOM.drinkWaterBtn = drinkWaterBtn;
    initReport["drinkWaterBtn"] = !!drinkWaterBtn;

    caloriesText = safeGet("caloriesText");
    initReport["caloriesText"] = !!caloriesText;

    proteinText = safeGet("proteinText");
    initReport["proteinText"] = !!proteinText;

    fatText = safeGet("fatText");
    initReport["fatText"] = !!fatText;

    carbsText = safeGet("carbsText");
    initReport["carbsText"] = !!carbsText;

    caloriesBar = safeGet("caloriesBar");
    initReport["caloriesBar"] = !!caloriesBar;

    proteinBar = safeGet("proteinBar");
    initReport["proteinBar"] = !!proteinBar;

    fatBar = safeGet("fatBar");
    initReport["fatBar"] = !!fatBar;

    carbsBar = safeGet("carbsBar");
    initReport["carbsBar"] = !!carbsBar;

    analysisList = safeGet("analysisList");
    initReport["analysisList"] = !!analysisList;

    adviceList = safeGet("adviceList");
    initReport["adviceList"] = !!adviceList;

    plateChart = safeGet("plateChart");
    initReport["plateChart"] = !!plateChart;

    dailyNormsContainer = safeGet("dailyNormsContainer");
    initReport["dailyNormsContainer"] = !!dailyNormsContainer;

    dayStatusEl = safeGet("dayStatus");
    initReport["dayStatus"] = !!dayStatusEl;

    dayTypeEl = safeGet("dayType");
    initReport["dayType"] = !!dayTypeEl;

    dayComparisonEl = safeGet("dayComparison");
    initReport["dayComparison"] = !!dayComparisonEl;

    enzymesEl = safeGet("enzymes");
    DOM.enzymesEl = enzymesEl;
    initReport["enzymes"] = !!enzymesEl;

    giLoadLevelEl = safeGet("giLoadLevel");
    initReport["giLoadLevel"] = !!giLoadLevelEl;

    giLoadDescriptionEl = safeGet("giLoadDescription");
    initReport["giLoadDescription"] = !!giLoadDescriptionEl;

    bodySignalEl = safeGet("bodySignal");
    initReport["bodySignal"] = !!bodySignalEl;

    predictionPreviewEl = safeGet("predictionPreview");
    initReport["predictionPreview"] = !!predictionPreviewEl;

    predictedEnergyEl = safeGet("predictedEnergy");
    initReport["predictedEnergy"] = !!predictedEnergyEl;

    predictedGlucoseEl = safeGet("predictedGlucose");
    initReport["predictedGlucose"] = !!predictedGlucoseEl;

    personalizationFeedbackEl = safeGet("personalizationFeedback");
    initReport["personalizationFeedback"] = !!personalizationFeedbackEl;

    personalizationNormsEl = safeGet("personalizationNorms");
    DOM.personalizationNormsEl = personalizationNormsEl;
    initReport["personalizationNorms"] = !!personalizationNormsEl;

    // Додаткові елементи для прикладу використання DOM.*
    DOM.stomach = safeGet("stomach");
    DOM.intestine = safeGet("intestine");
    DOM.gutStatusText = safeGet("gutStatusText");
    DOM.gutStressText = safeGet("gutStressText");

    // Виводимо звіт про ініціалізацію
    console.log('[initDOMElements] Ініціалізація завершена. Звіт:');
    console.table(initReport);

    // Підрахунок статистики
    const total = Object.keys(initReport).length;
    const found = Object.values(initReport).filter(Boolean).length;
    const missing = total - found;

    console.log(`[initDOMElements] Статистика: знайдено ${found}/${total}, відсутні ${missing}`);

    if (missing > 0) {
      const missingIds = Object.entries(initReport)
        .filter(([_, found]) => !found)
        .map(([id, _]) => id);
      if (typeof warn === 'function') warn(`[initDOMElements] Відсутні елементи:`, missingIds);
    }

  } catch (error) {
    console.error('[initDOMElements] КРИТИЧНА ПОМИЛКА під час ініціалізації:', error);
    console.error('[initDOMElements] Stack trace:', error.stack);
    // Виводимо частковий звіт навіть при помилці
    if (Object.keys(initReport).length > 0) {
      console.log('[initDOMElements] Частковий звіт до помилки:');
      console.table(initReport);
    }
  }
}

// Ініціалізація швидких кнопок для типу прийому їжі
function initMealTypeButtons() {
  try {
    const mealTypeButtons = document.querySelectorAll('.meal-type-btn');
    if (!mealTypeButtons || mealTypeButtons.length === 0) return;
    
    mealTypeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        // Видаляємо active з усіх кнопок
        mealTypeButtons.forEach(b => b.classList.remove('active'));
        // Додаємо active до натиснутої кнопки
        btn.classList.add('active');
        
        // Оновлюємо hidden input
        const mealType = btn.getAttribute('data-type');
        if (mealTypeSelect && mealType) {
          mealTypeSelect.value = mealType;
        }
        
        // Оновлюємо прогноз
        if (typeof updatePrediction === 'function') {
          updatePrediction();
        }
      });
    });
  } catch (error) {
    console.error("[DEBUG] ERROR in initMealTypeButtons:", error);
  }
}

// Ініціалізація швидких кнопок для порції
function initPortionButtons() {
  try {
    const portionButtons = document.querySelectorAll('.portion-btn');
    if (!portionButtons || portionButtons.length === 0) return;
    
    portionButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        // Видаляємо active з усіх кнопок
        portionButtons.forEach(b => b.classList.remove('active'));
        // Додаємо active до натиснутої кнопки
        btn.classList.add('active');
        
        // Оновлюємо input порції
        const portion = btn.getAttribute('data-portion');
        if (portionInput && portion) {
          portionInput.value = portion;
        }
        
        // Оновлюємо прогноз
        if (typeof updatePrediction === 'function') {
          updatePrediction();
        }
      });
    });
    
    // Обробник для кастомного input порції
    if (portionInput) {
      portionInput.addEventListener('input', () => {
        // Видаляємо active з усіх кнопок при ручному введенні
        portionButtons.forEach(b => b.classList.remove('active'));
        
        // Оновлюємо прогноз
        if (typeof updatePrediction === 'function') {
          updatePrediction();
        }
      });
    }
  } catch (error) {
    console.error("[DEBUG] ERROR in initPortionButtons:", error);
  }
}

// Ініціалізація preview вибраного продукту
function initFoodSelectPreview() {
  try {
    if (!foodSelect) return;

    const selectedFoodPreview = safeGet('selectedFoodPreview');
    const selectedFoodName = safeGet('selectedFoodName');
    const eatBtn = safeGet('eatBtn');
    
    foodSelect.addEventListener('change', () => {
      const selectedIndex = foodSelect.value;
      
      if (selectedIndex && foods[selectedIndex]) {
        const food = foods[selectedIndex];
        
        // Показуємо preview
        if (selectedFoodPreview) {
          selectedFoodPreview.classList.remove('hidden');
        }
        if (selectedFoodName) {
          selectedFoodName.textContent = food.name;
        }
        
        // Активуємо кнопку "Додати"
        if (eatBtn) {
          eatBtn.disabled = false;
        }
      } else {
        // Ховаємо preview
        if (selectedFoodPreview) {
          selectedFoodPreview.classList.add('hidden');
        }
        
        // Деактивуємо кнопку "Додати"
        if (eatBtn) {
          eatBtn.disabled = true;
        }
      }
    });
  } catch (error) {
    console.error("[DEBUG] ERROR in initFoodSelectPreview:", error);
  }
}

// Отримує текст для порожнього прийому їжі
function getMealEmptyText(mealTypeName) {
  const emptyTexts = {
    'Сніданок': 'Поки що немає продуктів на сніданок',
    'Обід': 'Поки що немає продуктів на обід',
    'Вечеря': 'Поки що немає продуктів на вечерю',
    'Перекус': 'Поки що немає продуктів на перекус'
  };
  
  return emptyTexts[mealTypeName] || 'Поки що немає продуктів';
}

/* ============================================================================
   📅 INIT DAY - Перевірка нового дня
   ============================================================================ */

function checkNewDay() {
  const today = new Date().toDateString();
  const savedDay = localStorage.getItem("currentDay");

  // ВАЖЛИВО: Не використовуємо mealHistory - застаріла структура
  // Дані попереднього дня вже збережені в day_YYYY-MM-DD через addMealItem()

  if (savedDay !== today) {
    // При новому дні скидаємо state.plate
    // Після цього в DOMContentLoaded буде синхронізація з даними дня
    state.plate = { protein: 0, fat: 0, carbs: 0, calories: 0, fiber: 0 };
    state.water = 0;
    // ВАЖЛИВО: Не використовуємо mealHistory - застаріла структура
    localStorage.setItem("currentDay", today);
    
    // Перевіряємо та оновлюємо користувацький сценарій при новому дні
    if (typeof checkAndUpdateScenario === 'function') {
      try {
        checkAndUpdateScenario();
      } catch (e) {
        handleUIError('checkNewDay checkAndUpdateScenario', e);
      }
    }
  }
}

/* ============================================================================
   🍎 INIT FOODS - Ініціалізація продуктів
   ============================================================================ */

function initFoods() {
  let customFoods = [];
  try {
    const stored = localStorage.getItem("customFoods");
    if (stored) {
      customFoods = JSON.parse(stored) || [];
    }
  } catch (e) {
    console.error("Failed to parse customFoods from localStorage:", e);
    customFoods = [];
  }

  customFoods.forEach(cf => {
    if (!foods.find(f => f.name === cf.name)) {
      foods.push(cf);
    }
  });

  updateFoodSelect();
}

function updateFoodSelect() {
  if (!foodSelect) return;
  
  foodSelect.innerHTML = "";

  let customFoods = [];
  try {
    const stored = localStorage.getItem("customFoods");
    if (stored) {
      customFoods = JSON.parse(stored) || [];
    }
  } catch (e) {
    console.error("Failed to parse customFoods from localStorage:", e);
    customFoods = [];
  }
  const customFoodNames = new Set(customFoods.map(f => f.name));

  foods.forEach((food, index) => {
    const option = document.createElement("option");
    option.value = index;
    
    // Позначаємо користувацькі продукти
    const isCustom = customFoodNames.has(food.name);
    option.textContent = isCustom 
      ? `${food.name} (${food.category}) ⭐`
      : `${food.name} (${food.category})`;
    
    foodSelect.appendChild(option);
  });
  
  // Оновлюємо прогноз після оновлення списку продуктів
  updatePrediction();
}

/* ============================================================================
   💧 DRINK WATER - Обробка води
   ============================================================================ */

function initDrinkWaterButton() {
  if (!drinkWaterBtn) return;

  drinkWaterBtn.addEventListener("click", () => {
    state.water = Math.min(state.water + 250, state.dailyNorm.water * 2); // Максимум 2x норми
    updateUI();
  });
}

/* ============================================================================
   🍽️ EAT LOGIC - Логіка додавання прийомів їжі
   ============================================================================ */

function initPredictionMode() {
  if (!foodSelect || !portionInput || !mealTypeSelect) return;
  
  // Оновлюємо прогноз при зміні продукту, порції або типу прийому їжі
  foodSelect.addEventListener("change", updatePrediction);
  portionInput.addEventListener("input", updatePrediction);
  mealTypeSelect.addEventListener("change", updatePrediction);
  
  // Початкове оновлення
  updatePrediction();
}

function initEatButton() {
  const eatBtn = safeGet("eatBtn");
  if (!eatBtn) return;

  eatBtn.addEventListener("click", () => {
    const food = foods[foodSelect.value];
    const portion = Number(portionInput.value) || 100;
    // Отримуємо тип прийому з hidden input або кнопок
    const mealType = mealTypeSelect ? mealTypeSelect.value : 
                     (document.querySelector('.meal-type-btn.active')?.getAttribute('data-type') || 'lunch');
    const factor = portion / 100;

    const meal = {
      protein: food.protein * factor,
      fat: food.fat * factor,
      carbs: food.carbs * factor,
      gi: food.gi || 0,
      lactose: food.lactose || false
    };

    meal.calories =
      meal.protein * 4 +
      meal.carbs * 4 +
      meal.fat * 9;

    // Оцінка клітковини
    const mealFiber = estimateFiberByCategory(food) * factor;
    meal.fiber = mealFiber;

    // ВАЖЛИВО: Використовуємо ЄДИНУ функцію addMealItem() для додавання продукту
    // Вона автоматично: зберігає в day_YYYY-MM-DD, перераховує totals, 
    // синхронізує state.plate, оновлює UI та список "З'їдено сьогодні"
    const added = addMealItem(food, portion, mealType);
    
    if (!added) {
      // Помилка додавання продукту (логовано в addMealItem)
      return; // Якщо не вдалося додати, не продовжуємо
    }
    
    // Показуємо нагороду за додавання продукту
    showRewardAddProduct(food.name);
    
    // Перевіряємо, чи завершено прийом їжі
    checkMealCompletion(mealType);
    
    // Перевіряємо покращення балансу (викликається в checkBalanceImprovement)
    setTimeout(() => {
      checkBalanceImprovement();
    }, 500);

    // Оновлення активності ферментів (на основі нового стану)
    updateEnzymes(mealFiber);

    digestMeal(meal, mealType);
    
    // WOW-анімація тарілки при додаванні їжі
    if (plateChart) {
      plateChart.classList.remove('animate-eat');
      // Тригеримо повторну анімацію через requestAnimationFrame
      requestAnimationFrame(() => {
        plateChart.classList.add('animate-eat');
        setTimeout(() => {
          plateChart.classList.remove('animate-eat');
        }, 800);
      });
    }
    
    // Очищаємо форму та деактивуємо кнопку
    if (foodSelect) foodSelect.value = "";
    if (portionInput) portionInput.value = "100";
    // Скидаємо активну кнопку порції
    document.querySelectorAll('.portion-btn').forEach(btn => {
      if (btn.getAttribute('data-portion') === '100') {
        document.querySelectorAll('.portion-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      }
    });
    // Скидаємо preview продукту
    const selectedFoodPreview = document.getElementById('selectedFoodPreview');
    if (selectedFoodPreview) selectedFoodPreview.classList.add('hidden');
    if (eatBtn) eatBtn.disabled = true;
    
    // Підсвічуємо форму успіхом
    const formCard = document.querySelector('.add-food-form-card');
    if (formCard) {
      formCard.style.animation = 'none';
      requestAnimationFrame(() => {
        formCard.style.animation = 'formSuccess 0.5s ease';
      });
    }
    
    // Оновлюємо UX для першого дня (показуємо наступний крок)
    setTimeout(() => {
      updateFirstDayUX();
    }, 500);
  });
}

/* ============================================================================
   🎨 UI UPDATE - Оновлення інтерфейсу (charts, статуси, прогрес)
   ============================================================================ */

// Зберігаємо попередній стан для анімації
let previousPlateState = { protein: 0, fat: 0, carbs: 0 };

/**
 * Перевіряє, чи це перший день (немає прийомів їжі за сьогодні)
 * @returns {boolean} true якщо немає прийомів їжі
 */
function isFirstDay() {
  try {
    const today = formatDateToYYYYMMDD(new Date());
    const dayData = loadDayData(today);
    
    // Перевіряємо всі типи прийомів
    const allMeals = [
      ...(dayData.breakfast || []),
      ...(dayData.lunch || []),
      ...(dayData.dinner || []),
      ...(dayData.afternoon_snack || []),
      ...(dayData.evening_snack || [])
    ];
    
    return allMeals.length === 0;
  } catch (e) {
    handleUIError('isFirstDay', e);
    return false; // При помилці вважаємо, що не перший день
  }
}

/**
 * Оновлює CTA для першого дня та наступного кроку
 */
function updateFirstDayUX() {
  if (!appReady) {
    return;
  }

  try {
    const firstDayCTA = safeGet('firstDayCTA');
    const nextStepCTA = safeGet('nextStepCTA');
    const firstDayActionBtn = safeGet('firstDayActionBtn');
    const nextStepAddMoreBtn = safeGet('nextStepAddMoreBtn');
    const nextStepAnalyzeBtn = safeGet('nextStepAnalyzeBtn');
    
    if (!firstDayCTA || !nextStepCTA) {
      return;
    }
    
    const firstDay = isFirstDay();
    
    if (firstDay) {
      // Перший день - показуємо CTA для додавання першого продукту
      firstDayCTA.classList.remove('hidden');
      nextStepCTA.classList.add('hidden');
      
      // Обробник кнопки "Додати перший продукт"
      if (firstDayActionBtn) {
        // Видаляємо старі обробники (якщо є)
        const newBtn = firstDayActionBtn.cloneNode(true);
        firstDayActionBtn.parentNode.replaceChild(newBtn, firstDayActionBtn);
        
        newBtn.addEventListener('click', () => {
          // Переходимо на вкладку "Їжа"
          if (typeof showSection === 'function') {
            showSection('food');
          }
        });
      }
    } else {
      // Не перший день - перевіряємо, чи потрібно показати "наступний крок"
      const today = formatDateToYYYYMMDD(new Date());
      const dayData = loadDayData(today);
      const allMeals = [
        ...(dayData.breakfast || []),
        ...(dayData.lunch || []),
        ...(dayData.dinner || []),
        ...(dayData.afternoon_snack || []),
        ...(dayData.evening_snack || [])
      ];
      
      // Показуємо "наступний крок" якщо є 1-3 продукти (після першого додавання)
      if (allMeals.length >= 1 && allMeals.length <= 3) {
        firstDayCTA.classList.add('hidden');
        nextStepCTA.classList.remove('hidden');
        
        // Оновлюємо текст залежно від кількості продуктів
        const nextStepTitle = safeGet('nextStepTitle');
        const nextStepText = safeGet('nextStepText');
        
        if (nextStepTitle && nextStepText) {
          if (allMeals.length === 1) {
            nextStepTitle.textContent = 'Відмінно! Перший продукт додано ✨';
            nextStepText.textContent = 'Продовжуй додавати продукти або подивися аналіз свого раціону.';
          } else {
            nextStepTitle.textContent = `Супер! Вже ${allMeals.length} продуктів 🎉`;
            nextStepText.textContent = 'Додай ще продукти або перевір, як це впливає на твій організм.';
          }
        }
        
        // Обробники кнопок "наступного кроку"
        if (nextStepAddMoreBtn) {
          const newAddMoreBtn = nextStepAddMoreBtn.cloneNode(true);
          nextStepAddMoreBtn.parentNode.replaceChild(newAddMoreBtn, nextStepAddMoreBtn);
          newAddMoreBtn.addEventListener('click', () => {
            if (typeof showSection === 'function') {
              showSection('food');
            }
          });
        }
        
        if (nextStepAnalyzeBtn) {
          const newAnalyzeBtn = nextStepAnalyzeBtn.cloneNode(true);
          nextStepAnalyzeBtn.parentNode.replaceChild(newAnalyzeBtn, nextStepAnalyzeBtn);
          newAnalyzeBtn.addEventListener('click', () => {
            if (typeof showSection === 'function') {
              showSection('analysis');
            }
          });
        }
      } else {
        // Багато продуктів - ховаємо обидва CTA
        firstDayCTA.classList.add('hidden');
        nextStepCTA.classList.add('hidden');
      }
    }
  } catch (e) {
    handleUIError('updateFirstDayUX', e);
  }
}

// Визначає час дня (ранок/день/вечір)
function getTimeOfDay() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

// Отримує емоційне повідомлення про стан дня
function getDayStoryMessage(total, caloriesPercent, timeOfDay, isBalanced) {
  const messages = {
    morning: {
      empty: '🌅 Свіжий початок дня! Додай перший продукт',
      starting: '✨ День починається! Продовжуй наповнювати тарілку',
      growing: '💪 Раціон росте! Ти на правильному шляху',
      good: '🎯 Чудово! Раціон стає збалансованим',
      balanced: '🌟 Ідеальний баланс! Ти молодець!'
    },
    afternoon: {
      empty: '☀️ День в розпалі! Почни додавати продукти',
      starting: '📈 Прогрес є! Продовжуй наповнювати тарілку',
      growing: '🔥 Раціон набирає обертів! Так тримати!',
      good: '⚖️ Баланс покращується! Майже ідеально',
      balanced: '✨ Гармонія досягнута! Чудовий день!'
    },
    evening: {
      empty: '🌙 Вечір настав, а тарілка порожня. Почни зараз!',
      starting: '🌆 Вечір, а ти тільки почав. Ще є час!',
      growing: '🌃 Раціон формується! Доведи до гарного стану',
      good: '⭐ Майже ідеально! Останні штрихи',
      balanced: '🎉 День завершено ідеально! Ти молодець!'
    }
  };

  const timeMessages = messages[timeOfDay];
  
  if (total === 0) return timeMessages.empty;
  if (caloriesPercent < 30) return timeMessages.starting;
  if (caloriesPercent < 70) return timeMessages.growing;
  if (isBalanced) return timeMessages.balanced;
  return timeMessages.good;
}

// Отримує іконку та текст для стану дня
function getDayStoryIndicator(timeOfDay, caloriesPercent, isBalanced) {
  const indicators = {
    morning: {
      icon: '🌅',
      text: 'Ранок'
    },
    afternoon: {
      icon: '☀️',
      text: 'День'
    },
    evening: {
      icon: '🌙',
      text: 'Вечір'
    }
  };

  const base = indicators[timeOfDay];
  
  // Якщо день завершено ідеально
  if (caloriesPercent >= 90 && isBalanced) {
    return {
      icon: '⭐',
      text: 'Завершено'
    };
  }
  
  return base;
}

function updatePlateChart() {
  if (!plateChart) return;

  const total = state.plate.protein + state.plate.fat + state.plate.carbs;
  const balanceIndicator = safeGet('plateBalanceIndicator');
  const plateInfo = safeGet('plateInfo');
  const plateDayStory = safeGet('plateDayStory');
  const plateStoryMessage = safeGet('plateStoryMessage');
  
  // Визначаємо час дня та прогрес
  const timeOfDay = getTimeOfDay();
  const caloriesPercent = state.dailyNorm.calories > 0 
    ? Math.min((state.plate.calories / state.dailyNorm.calories) * 100, 100)
    : 0;

  // Перевіряємо, чи були зміни
  const hasChanges = 
    previousPlateState.protein !== state.plate.protein ||
    previousPlateState.fat !== state.plate.fat ||
    previousPlateState.carbs !== state.plate.carbs;

  if (total === 0) {
    plateChart.style.background = 'conic-gradient(#e5e7eb 0deg 360deg)';
    plateChart.classList.remove('plate-balanced', 'plate-pulse', 'plate-filling', 'plate-complete');
    if (balanceIndicator) balanceIndicator.classList.remove('visible', 'balanced');
    
    // Показуємо історію дня (ранок/день/вечір)
    if (plateDayStory) {
      const indicator = getDayStoryIndicator(timeOfDay, 0, false);
      const iconEl = plateDayStory.querySelector('.day-story-icon');
      const textEl = plateDayStory.querySelector('.day-story-text');
      if (iconEl) iconEl.textContent = indicator.icon;
      if (textEl) textEl.textContent = indicator.text;
      plateDayStory.classList.add('visible');
    }
    
    // Показуємо емоційне повідомлення
    if (plateStoryMessage) {
      const messageEl = plateStoryMessage.querySelector('.story-message-content');
      if (messageEl) {
        messageEl.textContent = getDayStoryMessage(0, 0, timeOfDay, false);
      }
      plateStoryMessage.classList.add('visible');
    }
    
    if (plateInfo) {
      plateInfo.classList.add('hidden');
    }
    previousPlateState = { protein: 0, fat: 0, carbs: 0 };
    return;
  }

  const proteinDeg = (state.plate.protein / total) * 360;
  const fatDeg = (state.plate.fat / total) * 360;
  const carbsDeg = (state.plate.carbs / total) * 360;

  const segments = [];
  let currentAngle = 0;

  // Білки - свіжий бірюзовий з градієнтом (як риба, яйця)
  if (state.plate.protein > 0) {
    segments.push(`#3AB5AE ${currentAngle}deg ${currentAngle + proteinDeg * 0.5}deg`);
    segments.push(`#4ECDC4 ${currentAngle + proteinDeg * 0.5}deg ${currentAngle + proteinDeg}deg`);
    currentAngle += proteinDeg;
  }

  // Жири - золотий з градієнтом (як авокадо, оливкова олія)
  if (state.plate.fat > 0) {
    segments.push(`#E59A2B ${currentAngle}deg ${currentAngle + fatDeg * 0.5}deg`);
    segments.push(`#FFB347 ${currentAngle + fatDeg * 0.5}deg ${currentAngle + fatDeg}deg`);
    currentAngle += fatDeg;
  }

  // Вуглеводи - кораловий з градієнтом (як апельсини, помідори)
  if (state.plate.carbs > 0) {
    segments.push(`#E55A2B ${currentAngle}deg ${currentAngle + carbsDeg * 0.5}deg`);
    segments.push(`#FF7F50 ${currentAngle + carbsDeg * 0.5}deg ${currentAngle + carbsDeg}deg`);
  }

  // Плавний перехід кольорів
  plateChart.style.background = `conic-gradient(${segments.join(', ')})`;

  // Анімація при змінах
  if (hasChanges) {
    // Якщо це перше наповнення
    if (previousPlateState.protein === 0 && previousPlateState.fat === 0 && previousPlateState.carbs === 0) {
      plateChart.classList.add('plate-filling');
      setTimeout(() => {
        plateChart.classList.remove('plate-filling');
      }, 1500);
    } else {
      // Анімація оновлення
      plateChart.classList.add('plate-updating');
      setTimeout(() => {
        plateChart.classList.remove('plate-updating');
      }, 600);
    }
  }

  // Перевірка балансу (ідеальне співвідношення: 30% білки, 30% жири, 40% вуглеводи)
  const idealRatio = { protein: 0.3, fat: 0.3, carbs: 0.4 };
  const currentRatio = {
    protein: state.plate.protein / total,
    fat: state.plate.fat / total,
    carbs: state.plate.carbs / total
  };

  const deviation = Math.abs(currentRatio.protein - idealRatio.protein) +
                    Math.abs(currentRatio.fat - idealRatio.fat) +
                    Math.abs(currentRatio.carbs - idealRatio.carbs);

  // Якщо баланс хороший (відхилення < 0.15)
  const balanceStatusText = balanceIndicator ? balanceIndicator.querySelector('.balance-status-text') : null;
  const isBalanced = deviation < 0.15 && total > 50;
  const isComplete = caloriesPercent >= 90 && isBalanced;
  
  if (isBalanced) {
    plateChart.classList.add('plate-balanced', 'plate-pulse');
    plateChart.classList.remove('plate-unbalanced');
    if (isComplete) {
      plateChart.classList.add('plate-complete');
    }
    if (balanceIndicator) {
      balanceIndicator.classList.add('visible', 'balanced');
      balanceIndicator.classList.remove('unbalanced');
      if (balanceStatusText) {
        balanceStatusText.textContent = 'Гармонія';
      }
    }
  } else if (total > 50) {
    plateChart.classList.remove('plate-balanced', 'plate-pulse', 'plate-complete');
    plateChart.classList.add('plate-unbalanced');
    if (balanceIndicator) {
      balanceIndicator.classList.remove('balanced');
      balanceIndicator.classList.add('visible', 'unbalanced');
      if (balanceStatusText) {
        balanceStatusText.textContent = 'Дисбаланс';
      }
    }
  } else {
    plateChart.classList.remove('plate-balanced', 'plate-pulse', 'plate-unbalanced', 'plate-complete');
    if (balanceIndicator) {
      balanceIndicator.classList.remove('balanced', 'unbalanced');
      if (total < 10) {
        balanceIndicator.classList.remove('visible');
      } else {
        balanceIndicator.classList.add('visible');
        if (balanceStatusText) {
          balanceStatusText.textContent = '';
        }
      }
    }
  }

  // Оновлюємо історію дня
  if (plateDayStory) {
    const indicator = getDayStoryIndicator(timeOfDay, caloriesPercent, isBalanced);
    const iconEl = plateDayStory.querySelector('.day-story-icon');
    const textEl = plateDayStory.querySelector('.day-story-text');
    if (iconEl) iconEl.textContent = indicator.icon;
    if (textEl) textEl.textContent = indicator.text;
    plateDayStory.classList.add('visible');
  }

  // Оновлюємо емоційне повідомлення
  if (plateStoryMessage) {
    const messageEl = plateStoryMessage.querySelector('.story-message-content');
    if (messageEl) {
      messageEl.textContent = getDayStoryMessage(total, caloriesPercent, timeOfDay, isBalanced);
    }
    plateStoryMessage.classList.add('visible');
  }

  // Оновлюємо інформацію (мінімально)
  if (plateInfo && total > 0) {
    plateInfo.classList.add('hidden');
  }

  // Зберігаємо поточний стан
  previousPlateState = {
    protein: state.plate.protein,
    fat: state.plate.fat,
    carbs: state.plate.carbs
  };
}

function generateDayStatus() {
  console.log("[DEBUG] generateDayStatus CALLED");
  
  // Оголошуємо змінні ДО try блоку
  let caloriesPercent = 0;
  let proteinPercent = 0;
  let carbsPercent = 0;
  let fatPercent = 0;
  let overallProgress = 0;
  let dayStatus = null;
  let statusText = "";
  let summaryText = "";
  
  try {
    // Перевірка наявності елементів
    const dayStatusTextEl = document.getElementById('dayStatusText');
    console.log("[DEBUG] generateDayStatus: dayStatusEl =", dayStatusEl, "dayStatusTextEl =", dayStatusTextEl);
    
    // ВИПРАВЛЕННЯ: якщо елементи не готові, встановлюємо текст "Оцінюється..." і виходимо
    if (!dayStatusEl && !dayStatusTextEl) {
      console.log("[DEBUG] generateDayStatus: elements not ready, skipping");
      return;
    }
    
    // Якщо dayStatusEl не ініціалізований, спробуємо знайти його
    let currentDayStatusEl = dayStatusEl;
    if (!currentDayStatusEl) {
      currentDayStatusEl = document.getElementById("dayStatus");
      console.log("[DEBUG] generateDayStatus: found dayStatusEl =", currentDayStatusEl);
    }

    console.log("[DEBUG] generateDayStatus: checking state");
    console.log("[DEBUG] generateDayStatus: state =", state);
    console.log("[DEBUG] generateDayStatus: state.plate =", state.plate);
    console.log("[DEBUG] generateDayStatus: state.dailyNorm =", state.dailyNorm);
    
    // ВИПРАВЛЕННЯ: якщо state не готовий, встановлюємо текст "Початок дня" і виходимо
    if (!state || !state.plate || !state.dailyNorm) {
      console.error("[DEBUG] generateDayStatus: state is not properly initialized");
      if (dayStatusTextEl) {
        dayStatusTextEl.textContent = 'Початок дня';
      }
      if (currentDayStatusEl) {
        currentDayStatusEl.innerHTML = '<strong>Початок дня</strong><br><span class="text-xs text-gray-600 mt-1 block">День щойно почався. Поки що не записано жодного прийому їжі.</span>';
      }
      return;
    }
    
    // ВИПРАВЛЕННЯ: перевірка на ділення на нуль, але не блокуємо якщо значення 0
    if (!state.dailyNorm.calories || !state.dailyNorm.protein || !state.dailyNorm.carbs || !state.dailyNorm.fat) {
      if (typeof warn === 'function') warn("[DEBUG] generateDayStatus: dailyNorm values are zero or undefined, using defaults");
      if (dayStatusTextEl) {
        dayStatusTextEl.textContent = 'Початок дня';
      }
      if (currentDayStatusEl) {
        currentDayStatusEl.innerHTML = '<strong>Початок дня</strong><br><span class="text-xs text-gray-600 mt-1 block">День щойно почався. Поки що не записано жодного прийому їжі.</span>';
      }
      return;
    }
    
    console.log("[DEBUG] generateDayStatus: calculating percentages");
    caloriesPercent = Math.min((state.plate.calories / state.dailyNorm.calories) * 100, 100);
    proteinPercent = Math.min((state.plate.protein / state.dailyNorm.protein) * 100, 100);
    carbsPercent = Math.min((state.plate.carbs / state.dailyNorm.carbs) * 100, 100);
    fatPercent = Math.min((state.plate.fat / state.dailyNorm.fat) * 100, 100);
    
    console.log("[DEBUG] generateDayStatus: percentages calculated:", { caloriesPercent, proteinPercent, carbsPercent, fatPercent });

    // Розраховуємо загальний прогрес
    console.log("[DEBUG] generateDayStatus: calculating overallProgress");
    overallProgress = (caloriesPercent + proteinPercent + carbsPercent + fatPercent) / 4;
    updateOverallProgress(overallProgress);

    // Визначаємо статус дня
    console.log("[DEBUG] generateDayStatus: determining dayStatus");
    dayStatus = determineDayStatus(caloriesPercent, proteinPercent, carbsPercent, fatPercent, overallProgress);
    console.log("[DEBUG] generateDayStatus: dayStatus =", dayStatus);
    console.log("[DEBUG] generateDayStatus: calling updateDayStatusVisual");
    updateDayStatusVisual(dayStatus);
    console.log("[DEBUG] generateDayStatus COMPLETED");
    
    // Вся логіка формування statusText та summaryText ВСЕРЕДИНІ try блоку
    // Якщо тарілка порожня
    if (state.plate.calories === 0) {
      statusText = "Початок дня";
      summaryText = "День щойно почався. Поки що не записано жодного прийому їжі. Рекомендується почати зі збалансованого сніданку для стабільного рівня енергії протягом дня.";
    }
    // 1. Дефіцит енергії: низька енергія або дефіцит калорій
    else if (state.energy < 40 || caloriesPercent < 70) {
      statusText = "Потрібно більше енергії";
      const energyDesc = state.energy < 40 ? "Енергії замало." : "";
      const caloriesDesc = caloriesPercent < 70 ? `Спожито лише ${Math.round(caloriesPercent)}% від норми.` : "";
      summaryText = `${energyDesc} ${caloriesDesc} Додай вуглеводи (гречка, овсянка) та легкі білки — це дасть енергію! 💪`;
    }
    // 2. Перевантаження: занадто багато калорій або жирів
    else if (caloriesPercent > 130 || fatPercent > 130) {
      statusText = "Трохи занадто багато";
      const caloriesDesc = caloriesPercent > 130 ? `Калорій трохи більше норми.` : "";
      const fatDesc = fatPercent > 130 ? `Жирів трохи більше норми.` : "";
      summaryText = `${caloriesDesc} ${fatDesc} Це нормально, але завтра можна зробити легше. Організм впорався! 😊`;
    }
    // 3. Збалансований: нормальні калорії та БЖВ, достатня енергія
    else {
      const isBalanced = caloriesPercent >= 80 && caloriesPercent <= 115 &&
                         proteinPercent >= 80 && carbsPercent >= 80 && fatPercent <= 120;
      
      if (isBalanced && state.energy >= 50) {
        statusText = "Все чудово!";
        summaryText = `Твій раціон збалансований! Спожито ${Math.round(caloriesPercent)}% від норми, все в балансі. Енергія ${state.energy >= 70 ? 'на висоті' : 'стабільна'} — ти робиш все правильно! ✨`;
      }
      // 4. Дефіцит енергії (якщо не підпав під перший пункт, але все ще низька енергія)
      else if (state.energy < 50) {
        statusText = "Потрібно більше енергії";
        summaryText = `Енергії ${Math.round(state.energy)}% — можна краще! Додай легкі вуглеводи (фрукти, крупи) — це підніме енергію та покращить самопочуття. 💪`;
      }
      // 5. За замовчуванням
      else {
        statusText = "Все добре!";
        summaryText = `Твій раціон на правильному шляху! Спожито ${Math.round(caloriesPercent)}% від норми. Енергія ${state.energy >= 70 ? 'добра' : 'нормальна'} — продовжуй в тому ж дусі! 👍`;
      }
    }

    // КРИТИЧНО: перевірка перед використанням dayStatusEl
    if (currentDayStatusEl) {
      currentDayStatusEl.innerHTML = `<strong>${statusText}</strong><br><span class="text-xs text-gray-600 mt-1 block">${summaryText}</span>`;
    } else {
      if (typeof warn === 'function') warn("[DEBUG] generateDayStatus: dayStatusEl is null, cannot update innerHTML");
    }
  } catch (error) {
    console.error("[DEBUG] ERROR in generateDayStatus:", error);
    console.error("[DEBUG] generateDayStatus error stack:", error.stack);
    // Не кидаємо помилку далі, щоб не блокувати застосунок
    return;
  }
}

/* ============================================================================
   📊 DAY TYPE CLASSIFICATION - Класифікація типу дня
   ============================================================================ */

function updateDayType() {
  if (!dayTypeEl) return;

  // Якщо тарілка порожня
  if (state.plate.calories === 0) {
    dayTypeEl.textContent = "—";
    dayTypeEl.className = "text-xs font-semibold px-3 py-1 rounded-full bg-gray-100 text-gray-600";
    return;
  }

  const caloriesPercent = (state.plate.calories / state.dailyNorm.calories) * 100;
  const proteinPercent = (state.plate.protein / state.dailyNorm.protein) * 100;
  const fatPercent = (state.plate.fat / state.dailyNorm.fat) * 100;
  const carbsPercent = (state.plate.carbs / state.dailyNorm.carbs) * 100;

  let dayType = "Збалансований";
  let bgColor = "bg-blue-100";
  let textColor = "text-blue-700";

  // 1. Дефіцитний: калорії < 70% норми
  if (caloriesPercent < 70) {
    dayType = "Дефіцитний";
    bgColor = "bg-orange-100";
    textColor = "text-orange-700";
  }
  // 2. Перевантажений: калорії > 130% норми
  else if (caloriesPercent > 130) {
    dayType = "Перевантажений";
    bgColor = "bg-red-100";
    textColor = "text-red-700";
  }
  // 3. Білковий: білки > 130% норми або білки значно вище за інші макронутрієнти
  else if (proteinPercent > 130 || (proteinPercent > 110 && proteinPercent > carbsPercent * 1.2 && proteinPercent > fatPercent * 1.3)) {
    dayType = "Білковий";
    bgColor = "bg-indigo-100";
    textColor = "text-indigo-700";
  }
  // 4. Вуглеводний: вуглеводи > 130% норми або вуглеводи значно вище за інші макронутрієнти
  else if (carbsPercent > 130 || (carbsPercent > 110 && carbsPercent > proteinPercent * 1.3 && carbsPercent > fatPercent * 1.5)) {
    dayType = "Вуглеводний";
    bgColor = "bg-purple-100";
    textColor = "text-purple-700";
  }
  // 5. Збалансований: все інше (нормальні калорії, збалансовані БЖВ)
  else {
    dayType = "Збалансований";
    bgColor = "bg-blue-100";
    textColor = "text-blue-700";
  }

  dayTypeEl.textContent = dayType;
  dayTypeEl.className = `text-xs font-semibold px-3 py-1 rounded-full ${bgColor} ${textColor}`;
}

function getPreviousDayData() {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const previousDayKey = getDayKey(yesterday.toDateString());
  const previousDayData = localStorage.getItem(previousDayKey);
  
  if (!previousDayData) return null;
  
  try {
    return JSON.parse(previousDayData);
  } catch (e) {
    return null;
  }
}

function compareWithPreviousDay() {
  if (!dayComparisonEl) return;
  
  const previousDayData = getPreviousDayData();
  if (!previousDayData || !previousDayData.totals) {
    dayComparisonEl.textContent = "";
    return;
  }
  
  const prev = previousDayData.totals;
  const current = state.plate;
  
  // Порівняння калорій
  const caloriesDiff = current.calories - (prev.calories || 0);
  const caloriesSign = caloriesDiff > 0 ? "+" : caloriesDiff < 0 ? "−" : "";
  const caloriesText = caloriesDiff !== 0 ? `${caloriesSign}${Math.abs(Math.round(caloriesDiff))} ккал` : "без змін";
  
  // Порівняння балансу БЖВ (сума відхилень від норми)
  const prevProteinPercent = prev.protein ? (prev.protein / state.dailyNorm.protein) * 100 : 0;
  const prevCarbsPercent = prev.carbs ? (prev.carbs / state.dailyNorm.carbs) * 100 : 0;
  const prevFatPercent = prev.fat ? (prev.fat / state.dailyNorm.fat) * 100 : 0;
  
  const currentProteinPercent = (current.protein / state.dailyNorm.protein) * 100;
  const currentCarbsPercent = (current.carbs / state.dailyNorm.carbs) * 100;
  const currentFatPercent = (current.fat / state.dailyNorm.fat) * 100;
  
  const prevBalance = Math.abs(prevProteinPercent - 100) + Math.abs(prevCarbsPercent - 100) + Math.abs(prevFatPercent - 100);
  const currentBalance = Math.abs(currentProteinPercent - 100) + Math.abs(currentCarbsPercent - 100) + Math.abs(currentFatPercent - 100);
  const balanceDiff = currentBalance - prevBalance;
  const balanceSign = balanceDiff < 0 ? "+" : balanceDiff > 0 ? "−" : "";
  const balanceText = Math.abs(balanceDiff) > 5 ? `${balanceSign}${Math.abs(Math.round(balanceDiff))}% баланс` : "баланс без змін";
  
  // Формування тексту порівняння
  const comparisonParts = [];
  if (caloriesDiff !== 0) comparisonParts.push(`Калорії: ${caloriesText}`);
  comparisonParts.push(`БЖВ: ${balanceText}`);
  
  dayComparisonEl.textContent = `Порівняно з вчора: ${comparisonParts.join(", ")}`;
}

/* ============================================================================
   🔔 BODY SIGNALS - Сигнали організму
   ============================================================================ */

function detectBodySignal() {
  if (!bodySignalEl) return;

  const glucose = state.glucose;
  const energy = state.energy;
  const fatPercent = state.plate.fat > 0 ? (state.plate.fat / state.dailyNorm.fat) * 100 : 0;

  let signal = "—";
  let bgColor = "bg-gray-100";
  let textColor = "text-gray-700";

  // Визначення сигналу на основі поточного стану
  // 1. Сплеск енергії: висока глюкоза + висока енергія
  if (glucose > 110 && energy > 75) {
    signal = "Сплеск енергії";
    bgColor = "bg-green-100";
    textColor = "text-green-700";
  }
  // 2. Сонливість: низька глюкоза + низька енергія
  else if (glucose < 80 && energy < 50) {
    signal = "Сонливість";
    bgColor = "bg-blue-100";
    textColor = "text-blue-700";
  }
  // 3. Важкість: багато жирів + висока глюкоза + низька енергія
  else if (fatPercent > 120 && glucose > 100 && energy < 60) {
    signal = "Важкість";
    bgColor = "bg-orange-100";
    textColor = "text-orange-700";
  }
  // 4. Легкість: нормальна глюкоза + нормальна енергія + небагато жирів
  else if (glucose >= 80 && glucose <= 100 && energy >= 50 && energy <= 80 && fatPercent <= 110) {
    signal = "Легкість";
    bgColor = "bg-purple-100";
    textColor = "text-purple-700";
  }
  // Якщо нічого не підходить - залишаємо "—"
  else {
    signal = "—";
    bgColor = "bg-gray-100";
    textColor = "text-gray-700";
  }

  bodySignalEl.textContent = signal;
  bodySignalEl.className = `text-xs font-semibold px-3 py-1 rounded-full ${bgColor} ${textColor}`;
}

function updateNutritionStatus() {
  if (!dailyNormsContainer) return;

  // Видаляємо всі класи стану
  dailyNormsContainer.classList.remove('nutrition-status-exceeded', 'nutrition-status-balanced');

  const caloriesPercent = (state.plate.calories / state.dailyNorm.calories) * 100;

  // Пороги перевищення залежно від мети
  const exceedThresholds = {
    'maintain': 115,    // Підтримка: стандартний поріг
    'lose': 105,        // Зниження: більш строгий поріг
    'gain': 130,        // Набір: більш м'який поріг
    'recover': 120      // Відновлення: трохи вищий поріг
  };

  const balancedMin = {
    'maintain': 80,
    'lose': 75,
    'gain': 85,
    'recover': 80
  };

  const exceedThreshold = exceedThresholds[state.goal] || 115;
  const balancedMinThreshold = balancedMin[state.goal] || 80;

  // Перевищення норми
  if (caloriesPercent > exceedThreshold) {
    dailyNormsContainer.classList.add('nutrition-status-exceeded');
  }
  // Збалансований раціон
  else if (caloriesPercent >= balancedMinThreshold && caloriesPercent <= exceedThreshold) {
    dailyNormsContainer.classList.add('nutrition-status-balanced');
  }
}

function updateUI() {
  // Перевірка готовності додатку
  if (!appReady) {
    // В DEV_MODE виводимо попередження
    const isDevMode = (typeof window !== 'undefined' && window.DEV_MODE) || 
                      (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                      false;
    if (isDevMode && typeof console !== 'undefined' && console.warn) {
      console.warn('[updateUI] Пропущено - appReady = false (додаток ще не готовий)');
    }
    return;
  }

  try {
    // ВИПРАВЛЕННЯ: перевірка state перед використанням
    if (!state) {
      console.error("[DEBUG] updateUI: state is not initialized");
      return;
    }
    
    // Зберігаємо попередні значення для анімації
    // ПРИКЛАД: використання DOM.* замість глобальних змінних
    const prevEnergy = DOM.energyEl ? parseFloat(DOM.energyEl.textContent) : null;
    const prevGlucose = DOM.glucoseEl ? parseFloat(DOM.glucoseEl.textContent) : null;
    const prevEnzymes = DOM.enzymesEl ? parseFloat(DOM.enzymesEl.textContent) : null;
    
    if (DOM.energyEl) {
      DOM.energyEl.textContent = Math.round(state.energy || 0);
      // Анімація якщо значення змінилося
      if (prevEnergy !== null && Math.abs((state.energy || 0) - prevEnergy) > 1) {
        animateIndicator('energy');
      }
    }
    if (DOM.glucoseEl) {
      DOM.glucoseEl.textContent = Math.round(state.glucose || 0);
      if (prevGlucose !== null && Math.abs((state.glucose || 0) - prevGlucose) > 1) {
      animateIndicator('glucose');
    }
  }
  if (DOM.waterEl) DOM.waterEl.textContent = Math.round(state.water);
  if (DOM.enzymesEl) {
    DOM.enzymesEl.textContent = Math.round(state.enzymes);
    if (prevEnzymes !== null && Math.abs(state.enzymes - prevEnzymes) > 1) {
      animateIndicator('enzymes');
    }
  }

  // Оновлення активності ферментів на основі поточного стану
  updateEnzymes(0);

  // ВИПРАВЛЕННЯ: безпечна перевірка state.plate перед використанням
  // ПРИКЛАД: використання DOM.* замість глобальних змінних
  // Мінімальна інформація (прибрано цифри для фокусу на візуалі)
  if (DOM.plateInfo && state.plate) {
    const total = (state.plate.protein || 0) + (state.plate.fat || 0) + (state.plate.carbs || 0);
    if (total === 0) {
      DOM.plateInfo.textContent = 'Поки що порожньо';
      DOM.plateInfo.classList.remove('hidden');
    } else {
      // Показуємо тільки якщо дуже мало (для порожнього стану)
      DOM.plateInfo.classList.add('hidden');
    }
  }

  updatePlateChart();

  // ВИПРАВЛЕННЯ: безпечний розрахунок процентів з перевіркою на ділення на нуль
  const calP = (state.dailyNorm?.calories && state.dailyNorm.calories > 0) 
    ? Math.min((state.plate.calories || 0) / state.dailyNorm.calories * 100, 100) : 0;
  const protP = (state.dailyNorm?.protein && state.dailyNorm.protein > 0) 
    ? Math.min((state.plate.protein || 0) / state.dailyNorm.protein * 100, 100) : 0;
  const fatP = (state.dailyNorm?.fat && state.dailyNorm.fat > 0) 
    ? Math.min((state.plate.fat || 0) / state.dailyNorm.fat * 100, 100) : 0;
  const carbP = (state.dailyNorm?.carbs && state.dailyNorm.carbs > 0) 
    ? Math.min((state.plate.carbs || 0) / state.dailyNorm.carbs * 100, 100) : 0;

  // ВИПРАВЛЕННЯ: безпечне оновлення тексту з перевіркою на undefined
  // Використовуємо safeGet для отримання елементів процентів та індикаторів
  const caloriesPercent = safeGet('caloriesPercent');
  const caloriesGlow = safeGet('caloriesGlow');
  const proteinPercent = safeGet('proteinPercent');
  const proteinGlow = safeGet('proteinGlow');
  const fatPercent = safeGet('fatPercent');
  const fatGlow = safeGet('fatGlow');
  const carbsPercent = safeGet('carbsPercent');
  const carbsGlow = safeGet('carbsGlow');
  
  if (caloriesText && state.dailyNorm?.calories) {
    caloriesText.textContent =
      `${Math.round(state.plate.calories || 0)} / ${state.dailyNorm.calories} ккал`;
  }
  if (proteinText && state.dailyNorm?.protein) {
    proteinText.textContent =
      `${(state.plate.protein || 0).toFixed(1)} / ${state.dailyNorm.protein} г`;
  }
  if (fatText && state.dailyNorm?.fat) {
    fatText.textContent =
      `${(state.plate.fat || 0).toFixed(1)} / ${state.dailyNorm.fat} г`;
  }
  if (carbsText && state.dailyNorm?.carbs) {
    carbsText.textContent =
      `${(state.plate.carbs || 0).toFixed(1)} / ${state.dailyNorm.carbs} г`;
  }

  // Оновлюємо прогрес-бари з плавними переходами та відсотками
  if (caloriesBar) {
    caloriesBar.style.width = `${calP}%`;
    // caloriesPercent вже отримано вище через safeGet
    if (caloriesPercent) {
      caloriesPercent.textContent = `${Math.round(calP)}%`;
    }
    // Анімація світіння
    // caloriesGlow вже отримано вище через safeGet
    if (caloriesGlow && calP > 0) {
      caloriesGlow.classList.add('active');
      setTimeout(() => caloriesGlow.classList.remove('active'), 1500);
    }
  }
  if (proteinBar) {
    proteinBar.style.width = `${protP}%`;
    // proteinPercent вже отримано вище через safeGet
    if (proteinPercent) {
      proteinPercent.textContent = `${Math.round(protP)}%`;
    }
    // proteinGlow вже отримано вище через safeGet
    if (proteinGlow && protP > 0) {
      proteinGlow.classList.add('active');
      setTimeout(() => proteinGlow.classList.remove('active'), 1500);
    }
  }
  if (fatBar) {
    fatBar.style.width = `${fatP}%`;
    // fatPercent вже отримано вище через safeGet
    if (fatPercent) {
      fatPercent.textContent = `${Math.round(fatP)}%`;
    }
    // fatGlow вже отримано вище через safeGet
    if (fatGlow && fatP > 0) {
      fatGlow.classList.add('active');
      setTimeout(() => fatGlow.classList.remove('active'), 1500);
    }
  }
  if (carbsBar) {
    carbsBar.style.width = `${carbP}%`;
    // carbsPercent вже отримано вище через safeGet
    if (carbsPercent) {
      carbsPercent.textContent = `${Math.round(carbP)}%`;
    }
    // carbsGlow вже отримано вище через safeGet
    if (carbsGlow && carbP > 0) {
      carbsGlow.classList.add('active');
      setTimeout(() => carbsGlow.classList.remove('active'), 1500);
    }
  }

  // Мікроанімації: додавання класів стану
  updateNutritionStatus();
  
  // Перевіряємо прогрес до норми
  checkProgressToNorm(calP, protP, fatP, carbP);

  // Генерація статусу дня
  console.log("[DEBUG] updateUI: calling generateDayStatus");
  try {
    generateDayStatus();
  } catch (error) {
    console.error("[DEBUG] ERROR in updateUI -> generateDayStatus:", error);
    console.error("[DEBUG] updateUI -> generateDayStatus error stack:", error.stack);
    // ВИПРАВЛЕННЯ: не кидаємо помилку далі, щоб не блокувати застосунок
  }
  console.log("[DEBUG] updateUI: generateDayStatus completed");
  updateDayType();
  compareWithPreviousDay();

  analyzeNutrition();
  updateGutStatus();
  updateGILoad();
  detectBodySignal();
  generateAdvice();
  renderTodayMeals();
  
  // Оновлюємо UX для першого дня (CTA для додавання першого продукту)
  updateFirstDayUX();
  
  // Застосовуємо користувацький сценарій до UI
  if (typeof applyUserScenario === 'function') {
    try {
      const currentScenario = localStorage.getItem(USER_SCENARIO_KEY) || SCENARIOS.BEGINNER;
      applyUserScenario(currentScenario);
    } catch (e) {
      handleUIError('updateUI applyUserScenario', e);
    }
  }
  
  // Перевіряємо досягнення норми
  checkNormAchievement();
  
  // Перевіряємо, чи день завершено (калорії > 80% від норми)
  if (state && state.plate && state.dailyNorm && state.dailyNorm.calories > 0) {
    const caloriesPercent = (state.plate.calories / state.dailyNorm.calories) * 100;
    if (caloriesPercent >= 80) {
      // Перевіряємо, чи вже логували finish_day сьогодні
      const today = formatDateToYYYYMMDD(new Date());
      const finishDayKey = `finish_day_${today}`;
      try {
        const alreadyLogged = localStorage.getItem(finishDayKey);
        
        if (!alreadyLogged && typeof logAnalyticsEvent === 'function') {
          logAnalyticsEvent('finish_day', { 
            calories: Math.round(state.plate.calories),
            caloriesPercent: Math.round(caloriesPercent)
          });
          localStorage.setItem(finishDayKey, 'true');
        }
      } catch (e) {
        handleUIError('updateUI finish_day logging', e);
      }
    }
  }
  } catch (error) {
    handleUIError('updateUI', error);
    // Не кидаємо помилку далі, щоб не блокувати застосунок
  }
}

/* ============================================================================
   🎁 REWARDS & FEEDBACK - Нагороди та зворотний зв'язок
   ============================================================================ */

// Показує нагороду за додавання продукту
function showRewardAddProduct(foodName) {
  const rewardEl = document.getElementById('rewardAddProduct');
  const rewardText = rewardEl?.querySelector('.reward-text');
  if (!rewardEl || !rewardText) return;
  
  // Генеруємо позитивне повідомлення
  const messages = [
    `Смачно! ✨`,
    `Чудово! 🎉`,
    `Відмінний вибір! 💪`,
    `Гарний вибір! 👍`
  ];
  const message = messages[Math.floor(Math.random() * messages.length)];
  
  rewardText.textContent = message;
  
  // Показуємо нагороду
  rewardEl.classList.remove('hidden', 'hide');
  rewardEl.classList.add('show');
  
  // Автоматично приховуємо через 3 секунди
  setTimeout(() => {
    rewardEl.classList.remove('show');
    rewardEl.classList.add('hide');
    setTimeout(() => {
      rewardEl.classList.add('hidden');
      rewardEl.classList.remove('hide');
    }, 300);
  }, 3000);
}

// Показує нагороду за завершення прийому їжі
function showRewardMealComplete(mealTypeName) {
  const rewardEl = document.getElementById('rewardMealComplete');
  const rewardText = rewardEl?.querySelector('.reward-text');
  if (!rewardEl || !rewardText) return;
  
  const messages = [
    `Чудовий ${mealTypeName.toLowerCase()}! 🎉`,
    `${mealTypeName} готовий! ✨`,
    `Смачний ${mealTypeName.toLowerCase()}! 💪`
  ];
  const message = messages[Math.floor(Math.random() * messages.length)];
  
  rewardText.textContent = message;
  
  // Показуємо нагороду
  rewardEl.classList.remove('hidden', 'hide');
  rewardEl.classList.add('show');
  
  // Підсвічуємо картку прийому
  const mealCard = document.querySelector(`.meal-type-card.${mealTypeName.toLowerCase()}`);
  if (mealCard) {
    mealCard.classList.add('meal-completed');
    setTimeout(() => {
      mealCard.classList.remove('meal-completed');
    }, 1200);
  }
  
  // Автоматично приховуємо через 3.5 секунди
  setTimeout(() => {
    rewardEl.classList.remove('show');
    rewardEl.classList.add('hide');
    setTimeout(() => {
      rewardEl.classList.add('hidden');
      rewardEl.classList.remove('hide');
    }, 300);
  }, 3500);
}

// Показує нагороду за покращення балансу
function showRewardBalance() {
  const rewardEl = document.getElementById('rewardBalance');
  const rewardText = rewardEl?.querySelector('.reward-text');
  if (!rewardEl || !rewardText) return;
  
  const messages = [
    `Раціон стає збалансованішим! ⚖️`,
    `Баланс покращився! ✨`,
    `Відмінний баланс! 💪`
  ];
  const message = messages[Math.floor(Math.random() * messages.length)];
  
  rewardText.textContent = message;
  
  // Показуємо нагороду
  rewardEl.classList.remove('hidden', 'hide');
  rewardEl.classList.add('show');
  
  // Підсвічуємо статус дня
  const statusCard = document.querySelector('.food-tab-status-card');
  if (statusCard) {
    statusCard.classList.add('balance-improved');
    setTimeout(() => {
      statusCard.classList.remove('balance-improved');
    }, 1000);
  }
  
  // Автоматично приховуємо через 3.5 секунди
  setTimeout(() => {
    rewardEl.classList.remove('show');
    rewardEl.classList.add('hide');
    setTimeout(() => {
      rewardEl.classList.add('hidden');
      rewardEl.classList.remove('hide');
    }, 300);
  }, 3500);
}

// Перевіряє, чи завершено прийом їжі (3+ продукти)
function checkMealCompletion(mealType) {
  const today = formatDateToYYYYMMDD(new Date());
  const dayData = loadDayData(today);
  
  let meals = [];
  const mealTypeMap = {
    'breakfast': 'breakfast',
    'lunch': 'lunch',
    'dinner': 'dinner',
    'snack': ['afternoon_snack', 'evening_snack']
  };
  
  const mappedType = mealTypeMap[mealType];
  if (Array.isArray(mappedType)) {
    meals = [...(dayData[mappedType[0]] || []), ...(dayData[mappedType[1]] || [])];
  } else if (mappedType) {
    meals = dayData[mappedType] || [];
  }
  
  // Вважаємо прийом завершеним, якщо 3+ продукти
  if (meals.length >= 3) {
    const mealTypeNames = {
      'breakfast': 'Сніданок',
      'lunch': 'Обід',
      'dinner': 'Вечеря',
      'snack': 'Перекус'
    };
    const mealTypeName = mealTypeNames[mealType] || mealType;
    
    // Перевіряємо, чи не показували вже нагороду для цього прийому сьогодні
    const storageKey = `meal_completed_${mealType}_${today}`;
    const alreadyShown = localStorage.getItem(storageKey);
    
    if (!alreadyShown) {
      showRewardMealComplete(mealTypeName);
      localStorage.setItem(storageKey, 'true');
    }
  }
}

/* ============================================================================
   🎁 REWARDS & FEEDBACK (continued) - Мотивація та позитивні повідомлення
   ============================================================================ */

// Показує позитивне повідомлення про додавання продукту (застаріле, використовується showRewardAddProduct)
function showPositiveFeedback(foodName) {
  showRewardAddProduct(foodName);
}

// Перевіряє прогрес до норми та показує мотивуюче повідомлення
function checkProgressToNorm(calP, protP, fatP, carbP) {
  const progressFeedback = document.getElementById('progressFeedback');
  const progressText = progressFeedback?.querySelector('.progress-text');
  if (!progressFeedback || !progressText) return;
  
  // Перевіряємо, чи близько до норми (80-95%)
  const avgProgress = (calP + protP + fatP + carbP) / 4;
  
  if (avgProgress >= 80 && avgProgress < 95) {
    const messages = [
      `Ще трохи — і норма виконана! 💪`,
      `Ти вже на ${Math.round(avgProgress)}%! 🎯`,
      `Майже досягнув норми! ✨`
    ];
    progressText.textContent = messages[Math.floor(Math.random() * messages.length)];
    progressFeedback.classList.remove('hidden', 'fade-out');
    
    setTimeout(() => {
      progressFeedback.classList.add('fade-out');
      setTimeout(() => {
        progressFeedback.classList.add('hidden');
      }, 300);
    }, 4000);
  } else if (avgProgress < 80) {
    progressFeedback.classList.add('hidden');
  }
}

// Перевіряє досягнення норми та показує бейдж
function checkNormAchievement() {
  const normAchievement = document.getElementById('normAchievement');
  const achievementText = normAchievement?.querySelector('.achievement-text');
  if (!normAchievement || !achievementText) return;
  
  const calP = Math.min(state.plate.calories / state.dailyNorm.calories * 100, 100);
  const protP = Math.min(state.plate.protein / state.dailyNorm.protein * 100, 100);
  const fatP = Math.min(state.plate.fat / state.dailyNorm.fat * 100, 100);
  const carbP = Math.min(state.plate.carbs / state.dailyNorm.carbs * 100, 100);
  
  // Перевіряємо, чи досягнуто норму (95-105%)
  const avgProgress = (calP + protP + fatP + carbP) / 4;
  
  if (avgProgress >= 95 && avgProgress <= 105) {
    achievementText.textContent = 'Норма!';
    normAchievement.classList.remove('hidden');
  } else if (avgProgress > 105) {
    achievementText.textContent = 'Перевиконано';
    normAchievement.classList.remove('hidden');
  } else {
    normAchievement.classList.add('hidden');
  }
}

// Перевіряє покращення балансу БЖУ
let previousBalance = null;

function checkBalanceImprovement() {
  const balanceFeedback = document.getElementById('balanceFeedback');
  const balanceText = balanceFeedback?.querySelector('.balance-text');
  if (!balanceFeedback || !balanceText) return;
  
  // Розраховуємо баланс БЖУ (відхилення від ідеального співвідношення)
  const idealRatio = { protein: 0.3, fat: 0.3, carbs: 0.4 };
  const total = state.plate.protein + state.plate.fat + state.plate.carbs;
  
  if (total === 0) {
    previousBalance = null;
    return;
  }
  
  const currentRatio = {
    protein: state.plate.protein / total,
    fat: state.plate.fat / total,
    carbs: state.plate.carbs / total
  };
  
  // Розраховуємо відхилення від ідеалу
  const deviation = Math.abs(currentRatio.protein - idealRatio.protein) +
                    Math.abs(currentRatio.fat - idealRatio.fat) +
                    Math.abs(currentRatio.carbs - idealRatio.carbs);
  
  // Якщо баланс покращився (відхилення зменшилося)
  if (previousBalance !== null && deviation < previousBalance && deviation < 0.3) {
    showRewardBalance();
  }
  
  previousBalance = deviation;
}

// Мікро-анімація для показників стану організму
function animateIndicator(indicatorId) {
  const indicator = document.getElementById(indicatorId);
  if (!indicator) return;
  
  const parent = indicator.closest('.energy-indicator, .glucose-indicator, .enzymes-indicator, .water-indicator');
  if (parent) {
    parent.classList.add('indicator-updated');
    setTimeout(() => {
      parent.classList.remove('indicator-updated');
    }, 500);
  }
}

/* ============================================================================
   📊 DAY STATUS - Статус дня та прогрес
   ============================================================================ */

// Визначає статус дня на основі прогресу
function determineDayStatus(calP, protP, fatP, carbP, overallP) {
  // Відмінно: всі показники 80-110% і загальний прогрес > 85%
  if (overallP >= 85 && calP >= 80 && calP <= 110 && 
      protP >= 80 && protP <= 110 && fatP >= 80 && fatP <= 110 && 
      carbP >= 80 && carbP <= 110) {
    return { status: 'excellent', text: 'Відмінно! ⭐', color: '#22C55E' };
  }
  
  // Добре: загальний прогрес 60-85% або більшість показників в нормі
  if (overallP >= 60 && overallP < 85) {
    return { status: 'good', text: 'Добре! 👍', color: '#FFB347' };
  }
  
  // Варто покращити: загальний прогрес < 60% або є проблеми
  if (overallP < 60) {
    return { status: 'needs-improvement', text: 'Варто покращити 💪', color: '#FF6B35' };
  }
  
  // Якщо є перевищення норми
  if (calP > 110 || protP > 110 || fatP > 110 || carbP > 110) {
    return { status: 'needs-improvement', text: 'Трохи занадто багато ⚠️', color: '#FF6B35' };
  }
  
  // За замовчуванням
  return { status: 'good', text: 'Добре! 👍', color: '#FFB347' };
}

// Оновлює візуальний індикатор статусу дня
function updateDayStatusVisual(dayStatus) {
  console.log("[DEBUG] updateDayStatusVisual CALLED with:", dayStatus);
  
  try {
    if (!dayStatus) {
      console.error("[DEBUG] updateDayStatusVisual called without dayStatus");
      return;
    }
    
    const statusText = document.getElementById('dayStatusText');
    const statusRing = document.querySelector('.status-ring');
    const statusIcon = document.querySelector('.status-icon');
    
    console.log("[DEBUG] updateDayStatusVisual: statusText =", statusText, "statusRing =", statusRing, "statusIcon =", statusIcon);
    
    if (statusText) {
      statusText.textContent = dayStatus.text || 'Оцінюється...';
      statusText.className = `text-lg font-bold day-status-text ${dayStatus.status || ''}`;
      console.log("[DEBUG] updateDayStatusVisual: updated statusText to", statusText.textContent);
    }
    
    if (statusRing) {
      statusRing.style.borderTopColor = dayStatus.color || '#FFB347';
      if (dayStatus.status === 'excellent') {
        statusRing.classList.add('complete');
      } else {
        statusRing.classList.remove('complete');
      }
      console.log("[DEBUG] updateDayStatusVisual: updated statusRing");
    }
    
    // Оновлюємо іконку в залежності від статусу
    if (statusIcon) {
      if (dayStatus.status === 'excellent') {
        statusIcon.textContent = '⭐';
      } else if (dayStatus.status === 'good') {
        statusIcon.textContent = '👍';
      } else {
        statusIcon.textContent = '💪';
      }
      console.log("[DEBUG] updateDayStatusVisual: updated statusIcon to", statusIcon.textContent);
    }
    
    console.log("[DEBUG] updateDayStatusVisual COMPLETED");
  } catch (error) {
    console.error("[DEBUG] ERROR in updateDayStatusVisual:", error);
    console.error("[DEBUG] updateDayStatusVisual error stack:", error.stack);
    // ВИПРАВЛЕННЯ: не кидаємо помилку далі, щоб не блокувати застосунок
    return;
  }
}

// Оновлює загальний прогрес
function updateOverallProgress(percent) {
  const overallBar = safeGet('overallProgressBar');
  const overallPercent = safeGet('overallProgressPercent');
  const milestones = document.querySelectorAll('.milestone');
  const plateProgressBar = safeGet('plateProgressBar');
  
  if (overallBar) {
    overallBar.style.width = `${percent}%`;
  }
  
  if (overallPercent) {
    overallPercent.textContent = `${Math.round(percent)}%`;
  }
  
  // Оновлюємо кільце прогресу на тарілці
  if (plateProgressBar) {
    const circumference = 2 * Math.PI * 45; // r = 45
    const offset = circumference - (percent / 100) * circumference;
    plateProgressBar.style.strokeDashoffset = offset;
  }
  
  // Активуємо мілені
  milestones.forEach((milestone, index) => {
    const threshold = (index + 1) * 25;
    if (percent >= threshold) {
      milestone.classList.add('active');
    } else {
      milestone.classList.remove('active');
    }
  });
}

// Оновлює візуальні індикатори для кожного нутрієнту
function updateProgressVisuals(calP, protP, fatP, carbP) {
  // Визначаємо статус для кожного нутрієнту
  const getNutrientStatus = (percent) => {
    if (percent >= 80 && percent <= 110) return 'excellent';
    if (percent >= 60 && percent < 80) return 'good';
    return 'needs-improvement';
  };
  
  // Оновлюємо індикатори
  const caloriesStatus = safeGet('caloriesStatus');
  const proteinStatus = safeGet('proteinStatus');
  const fatStatus = safeGet('fatStatus');
  const carbsStatus = safeGet('carbsStatus');
  
  if (caloriesStatus) {
    caloriesStatus.className = `nutrient-status-dot ${getNutrientStatus(calP)}`;
  }
  if (proteinStatus) {
    proteinStatus.className = `nutrient-status-dot ${getNutrientStatus(protP)}`;
  }
  if (fatStatus) {
    fatStatus.className = `nutrient-status-dot ${getNutrientStatus(fatP)}`;
  }
  if (carbsStatus) {
    carbsStatus.className = `nutrient-status-dot ${getNutrientStatus(carbP)}`;
  }
}

function updateGutStatus() {
  try {
    // ПРИКЛАД: використання DOM.* замість safeGet в тілі функції
    // Можна також зберігати в DOM під час ініціалізації
    const stomach = DOM.stomach || safeGet("stomach");
    const intestine = DOM.intestine || safeGet("intestine");
    const gutStatusText = DOM.gutStatusText || safeGet("gutStatusText");
    const gutStressText = DOM.gutStressText || safeGet("gutStressText");

    if (!stomach || !intestine) return;

    let stress = 0;

    // перевищення калорій (залежно від мети)
    const stressThresholds = {
      'maintain': 1.1,
      'lose': 1.05,
      'gain': 1.25,
      'recover': 1.15
    };
    const stressThreshold = stressThresholds[state.goal] || 1.1;
    if (state.plate.calories > state.dailyNorm.calories * stressThreshold) stress += 2;

    // фізіологічні стани
    const lactaseToggle = safeGet("lactaseToggle");
    const antibioticToggle = safeGet("antibioticToggle");
    const poisonToggle = safeGet("poisonToggle");
    if (lactaseToggle?.checked) stress += 1;
    if (antibioticToggle?.checked) stress += 2;
    if (poisonToggle?.checked) stress += 3;

    let color = "bg-green-400";
    let status = "Стан стабільний";
    let load = "Навантаження: низьке";

    if (stress >= 2 && stress < 4) {
      color = "bg-yellow-400";
      status = "Подразнення ШКТ";
      load = "Навантаження: середнє";
    }

    if (stress >= 4) {
      color = "bg-red-500";
      status = "Сильний стрес ШКТ";
      load = "Навантаження: високе";
    }

    stomach.className = stomach.className.replace(/bg-\w+-\d+/g, "") + " " + color;
    intestine.className = intestine.className.replace(/bg-\w+-\d+/g, "") + " " + color;

    if (gutStatusText) gutStatusText.textContent = status;
    if (gutStressText) gutStressText.textContent = load;
  } catch (error) {
    handleUIError('updateGutStatus', error);
  }
}

/* ============================================================================
   🫀 GI LOAD - Навантаження на шлунково-кишковий тракт
   ============================================================================ */

function updateGILoad() {
  if (!giLoadLevelEl || !giLoadDescriptionEl) return;

  let loadScore = 0;
  let level = "low"; // low, medium, high
  let levelText = "Низьке";
  let description = "ШКТ працює в нормальному режимі";
  let bgColor = "bg-green-100";
  let textColor = "text-green-700";

  // Навантаження від калорій (надлишок)
  const stressThresholds = {
    'maintain': 1.15,
    'lose': 1.05,
    'gain': 1.30,
    'recover': 1.20
  };
  const stressThreshold = stressThresholds[state.goal] || 1.15;
  const caloriesPercent = (state.plate.calories / state.dailyNorm.calories) * 100;
  
  if (caloriesPercent > stressThreshold * 100) {
    const excessPercent = caloriesPercent - (stressThreshold * 100);
    loadScore += Math.min(excessPercent / 10, 2); // До +2 балів
  }

  // Навантаження від жирів (надлишок)
  const fatPercent = (state.plate.fat / state.dailyNorm.fat) * 100;
  if (fatPercent > 120) {
    const excessFatPercent = fatPercent - 120;
    loadScore += Math.min(excessFatPercent / 20, 2); // До +2 балів
  }

  // Навантаження від токсинів (отруєння)
  if (document.getElementById("poisonToggle")?.checked) {
    loadScore += 3; // Критичне навантаження
  }

  // Навантаження від антибіотиків
  if (document.getElementById("antibioticToggle")?.checked) {
    loadScore += 2; // Значне навантаження
  }

  // Визначення рівня навантаження
  if (loadScore >= 4) {
    level = "high";
    levelText = "Високе";
    description = "Підвищене навантаження на шлунково-кишковий тракт. Рекомендується зменшити обсяги їжі та важкість страв.";
    bgColor = "bg-red-100";
    textColor = "text-red-700";
  } else if (loadScore >= 2) {
    level = "medium";
    levelText = "Середнє";
    description = "Помірне навантаження на ШКТ. Варто контролювати кількість та склад їжі.";
    bgColor = "bg-yellow-100";
    textColor = "text-yellow-700";
  } else {
    level = "low";
    levelText = "Низьке";
    description = "ШКТ працює в нормальному режимі. Навантаження відповідає фізіологічним нормам.";
    bgColor = "bg-green-100";
    textColor = "text-green-700";
  }

  // Оновлення UI
  giLoadLevelEl.textContent = levelText;
  giLoadLevelEl.className = `text-xs font-semibold px-2 py-1 rounded ${bgColor} ${textColor}`;
  giLoadDescriptionEl.textContent = description;
  giLoadDescriptionEl.className = `text-xs ${textColor}`;
}

function getSuggestedFoods(criteria) {
  // Критерії: { highProtein, highCarbs, lowFat, lowGI, excludeLactose }
  let filtered = foods.filter(food => {
    if (criteria.excludeLactose && food.lactose) return false;
    return true;
  });

  if (criteria.highProtein) {
    filtered = filtered.filter(f => f.protein > 10);
    filtered.sort((a, b) => b.protein - a.protein);
  }

  if (criteria.highCarbs) {
    filtered = filtered.filter(f => f.carbs > 10);
    filtered.sort((a, b) => b.carbs - a.carbs);
  }

  if (criteria.lowFat) {
    filtered = filtered.filter(f => f.fat < 5);
  }

  if (criteria.lowGI) {
    filtered = filtered.filter(f => f.gi > 0 && f.gi < 50);
    filtered.sort((a, b) => (a.gi || 0) - (b.gi || 0));
  }

  return filtered.slice(0, 3).map(f => f.name);
}

/* ============================================================================
   🔮 PREDICTION MODE - Режим передбачення
   ============================================================================ */

function simulatePrediction(food, portion, mealType = 'lunch') {
  // Створюємо глибоку копію state для симуляції
  let simulatedState;
  try {
    const stateStr = JSON.stringify(state);
    simulatedState = JSON.parse(stateStr);
  } catch (e) {
    if (typeof warn === 'function') warn('[simulatePrediction] Помилка копіювання state:', e);
    // Повертаємо пустий стан якщо не вдалося скопіювати
    simulatedState = {
      energy: 100,
      glucose: 90,
      water: 0,
      enzymes: 80,
      plate: { protein: 0, fat: 0, carbs: 0, calories: 0, fiber: 0 },
      dailyNorm: state.dailyNorm || { calories: 2000, protein: 90, fat: 70, carbs: 250, water: 2000 }
    };
  }
  
  const factor = portion / 100;
  const meal = {
    protein: food.protein * factor,
    fat: food.fat * factor,
    carbs: food.carbs * factor,
    gi: food.gi || 0,
    lactose: food.lactose || false
  };
  meal.calories = meal.protein * 4 + meal.carbs * 4 + meal.fat * 9;

  // Симуляція травлення (копія логіки з digestMeal)
  let energyGain = meal.calories * 0.05;
  
  // Вплив активності ферментів
  const enzymeMultiplier = simulatedState.enzymes / 100;
  energyGain *= enzymeMultiplier;
  
  // Вплив гідратації
  if (simulatedState.water < simulatedState.dailyNorm.water * 0.5) {
    energyGain *= 0.7;
  } else if (simulatedState.water >= simulatedState.dailyNorm.water) {
    energyGain *= 1.1;
  }
  
  const predictedEnergy = Math.min(100, simulatedState.energy + energyGain);

  // Прогноз глюкози
  let predictedGlucose = simulatedState.glucose;
  if (meal.gi > 0) {
    let glucoseImpact = (meal.carbs * meal.gi) / 100;
    
    const impactMultipliers = {
      'breakfast': 0.7,
      'lunch': 1.0,
      'dinner': 1.0,
      'snack': 0.5
    };
    
    glucoseImpact *= impactMultipliers[mealType] || 1.0;
    predictedGlucose = Math.min(140, simulatedState.glucose + glucoseImpact);
  }

  return {
    energy: Math.round(predictedEnergy),
    glucose: Math.round(predictedGlucose)
  };
}

function updatePrediction() {
  if (!predictionPreviewEl || !predictedEnergyEl || !predictedGlucoseEl) return;
  if (!foodSelect || !foodSelect.value) {
    predictedEnergyEl.textContent = "—";
    predictedGlucoseEl.textContent = "—";
    return;
  }

  const food = foods[foodSelect.value];
  const portion = Number(portionInput.value) || 100;
  const mealType = mealTypeSelect ? mealTypeSelect.value : 'lunch';

  if (!food) {
    predictedEnergyEl.textContent = "—";
    predictedGlucoseEl.textContent = "—";
    return;
  }

  const prediction = simulatePrediction(food, portion, mealType);
  predictedEnergyEl.textContent = `${prediction.energy}%`;
  predictedGlucoseEl.textContent = `${prediction.glucose}`;
}

function generateAdvice() {
  if (!adviceList) return;

  adviceList.innerHTML = "";
  const advices = [];

  const poison = document.getElementById("poisonToggle")?.checked;
  const antibiotics = document.getElementById("antibioticToggle")?.checked;
  const lactase = document.getElementById("lactaseToggle")?.checked;

  /* ---- КРИТИЧНІ СТАНИ ---- */

  if (poison) {
    advices.push({
      level: "critical",
      text: "Виявлено ознаки отруєння. Рекомендується утриматись від їжі, пити воду та звернутися до лікаря. Організм спрямовує всі ресурси на виведення токсинів, тому травлення може погіршити стан. Вода допомагає прискорити детоксикацію через нирки."
    });
  }

  if (antibiotics) {
    const probioticFoods = foods.filter(f => 
      (f.category === "Молочні" && (f.name.toLowerCase().includes('йогурт') || f.name.toLowerCase().includes('творог')))
    ).map(f => f.name).slice(0, 2);
    const suggestion = probioticFoods.length > 0 ? `Додайте ${probioticFoods.join(' або ')}` : 'Додайте кисломолочні продукти';
    advices.push({
      level: "critical",
      text: `Прийом антибіотиків навантажує кишківник. ${suggestion} для відновлення мікрофлори. Антибіотики знижують кількість корисних бактерій у кишечнику, що порушує мікрофлору та може призвести до порушення травлення.`
    });
  }

  if (lactase) {
    const lactoseFreeFoods = getSuggestedFoods({ highProtein: true, excludeLactose: true });
    const suggestion = lactoseFreeFoods.length > 0 ? `Обирайте ${lactoseFreeFoods.slice(0, 2).join(' або ')}` : 'Обирайте безлактозні продукти';
    advices.push({
      level: "warning",
      text: `Лактазна недостатність. ${suggestion}. Організм не виробляє достатньо ферменту лактази для розщеплення лактози (молочного цукру), що призводить до бродіння в кишечнику та виникнення неприємних симптомів.`
    });
  }

  /* ---- БЖВ ---- */

  if (state.plate.protein < state.dailyNorm.protein * 0.9) {
    const proteinFoods = getSuggestedFoods({ highProtein: true, excludeLactose: lactase });
    const suggestion = proteinFoods.length > 0 
      ? `Додайте ${proteinFoods.slice(0, 2).join(' або ')}`
      : 'Додайте білкові продукти';
    advices.push({
      level: "warning",
      text: `Є дефіцит білка. ${suggestion}. Білки необхідні для побудови та відновлення тканин, синтезу ферментів та гормонів. Недостатність білка може призвести до втрати м'язової маси та зниження імунітету.`
    });
  }

  if (state.plate.fat > state.dailyNorm.fat * 1.2) {
    const lightFoods = getSuggestedFoods({ lowFat: true, highCarbs: false });
    const suggestion = lightFoods.length > 0 
      ? `Обирайте легкі продукти: ${lightFoods.slice(0, 2).join(' або ')}`
      : 'Обирайте легкі продукти з низьким вмістом жирів';
    advices.push({
      level: "warning",
      text: `Надлишок жирів. ${suggestion}. Надмірна кількість жирів, особливо насичених, збільшує навантаження на печінку та підшлункову залозу, сповільнює травлення та може підвищити рівень холестерину в крові.`
    });
  }

  if (state.plate.carbs < state.dailyNorm.carbs * 0.85) {
    const carbFoods = getSuggestedFoods({ highCarbs: true, lowGI: true });
    const suggestion = carbFoods.length > 0 
      ? `Додайте ${carbFoods.slice(0, 2).join(' або ')}`
      : 'Додайте крупи та овочі';
    advices.push({
      level: "info",
      text: `Низький рівень вуглеводів. ${suggestion} для стабілізації енергії. Вуглеводи є основним джерелом енергії для мозку та м'язів. При їх дефіциті організм починає використовувати білки та жири для енергії, що знижує працездатність.`
    });
  }

  // Додаткова рекомендація для стабілізації глюкози при високому рівні
  if (state.glucose > 110) {
    const lowGIFoods = getSuggestedFoods({ lowGI: true, highCarbs: false });
    const suggestion = lowGIFoods.length > 0 
      ? `Додайте ${lowGIFoods.slice(0, 2).join(' або ')}`
      : 'Додайте продукти з низьким глікемічним індексом';
    advices.push({
      level: "info",
      text: `${suggestion} для стабілізації глюкози. Продукти з низьким ГІ сповільнюють підвищення рівня цукру в крові, що сприяє більш стабільному енергетичному рівню.`
    });
  }

  /* ---- КАЛОРІЇ ---- */

  // Пороги залежно від мети
  const calorieThresholds = {
    'maintain': { min: 0.8, max: 1.15 },
    'lose': { min: 0.75, max: 1.05 },
    'gain': { min: 0.85, max: 1.30 },
    'recover': { min: 0.8, max: 1.20 }
  };

  const thresholds = calorieThresholds[state.goal] || calorieThresholds['maintain'];

  if (state.plate.calories < state.dailyNorm.calories * thresholds.min) {
    const goalMessages = {
      'maintain': "Загальна калорійність нижча за норму. Можливе зниження енергії. Організм переходить в режим енергозбереження, знижуючи метаболізм, що може призвести до втоми та слабкості.",
      'lose': "Калорійність занадто низька навіть для зниження ваги. Це може призвести до втрати м'язової маси. При критичному дефіциті калорій організм починає розщеплювати м'язову тканину для енергії, а не лише жир.",
      'gain': "Калорійність недостатня для набору маси. Додайте більше калорій. Для збільшення м'язової маси потрібен надлишок енергії, який дозволяє організму будувати нові тканини після фізичних навантажень.",
      'recover': "Недостатня калорійність для відновлення. Організму потрібно більше енергії. Після хвороби тіло потребує додаткових ресурсів для регенерації клітин, синтезу імунних білків та відновлення сил."
    };
    advices.push({
      level: "warning",
      text: goalMessages[state.goal] || goalMessages['maintain']
    });
  }

  if (state.plate.calories > state.dailyNorm.calories * thresholds.max) {
    const goalMessages = {
      'maintain': "Перевищення денної калорійності. Спробуйте збалансувати наступні прийоми їжі. Надлишкові калорії накопичуються у вигляді жирових відкладень, оскільки організм не може використати всю енергію одразу.",
      'lose': "Перевищення калорійності для зниження ваги. Це може перешкодити досягненню мети. Для зниження ваги потрібен дефіцит калорій, щоб організм використовував накопичені жирові запаси як джерело енергії.",
      'gain': "Значне перевищення калорійності. Можливо, варто розподілити їжу на більше прийомів. Надмірна кількість калорій за один прийом їжі перевантажує травну систему та може спричинити накопичення жиру замість м'язової маси.",
      'recover': "Перевищення рекомендованої калорійності для відновлення. Це може створити надмірне навантаження. Хоча під час відновлення потрібно більше енергії, надмірні калорії створюють додаткове навантаження на органи травлення, які ще не повністю одужали."
    };
    advices.push({
      level: "warning",
      text: goalMessages[state.goal] || goalMessages['maintain']
    });
  }

  /* ---- ГІДРАТАЦІЯ ---- */

  if (state.water < state.dailyNorm.water * 0.5) {
    advices.push({
      level: "warning",
      text: "Недостатня гідратація. Випийте більше води для кращого відновлення енергії. Вода необхідна для транспортування поживних речовин до клітин, видалення токсинів та регуляції температури тіла. Дегідратація знижує метаболізм та працездатність."
    });
  }

  /* ---- ВІДОБРАЖЕННЯ ---- */

  if (advices.length === 0) {
    const li = document.createElement("li");
    li.textContent = "Раціон збалансований. Поточний режим харчування підходить.";
    li.className = "text-green-600";
    adviceList.appendChild(li);
    return;
  }

  advices.forEach(a => {
    const li = document.createElement("li");

    if (a.level === "critical") li.className = "text-red-600";
    if (a.level === "warning") li.className = "text-yellow-600";
    if (a.level === "info") li.className = "text-gray-700";

    li.textContent = a.text;
    adviceList.appendChild(li);
  });
}

/* ============================================================================
   🔍 ANALYSIS - Аналіз раціону
   ============================================================================ */

function analyzeNutrition() {
  if (!analysisList) return;

  analysisList.innerHTML = "";

  const checks = [
    { label: "Калорії", value: state.plate.calories, norm: state.dailyNorm.calories, unit: "ккал" },
    { label: "Білки", value: state.plate.protein, norm: state.dailyNorm.protein, unit: "г" },
    { label: "Жири", value: state.plate.fat, norm: state.dailyNorm.fat, unit: "г" },
    { label: "Вуглеводи", value: state.plate.carbs, norm: state.dailyNorm.carbs, unit: "г" }
  ];

  checks.forEach(item => {
    const diff = item.value - item.norm;
    const li = document.createElement("li");

    if (diff < -item.norm * 0.1) {
      li.textContent = `❗ Дефіцит ${item.label}: ${Math.abs(Math.round(diff))} ${item.unit}`;
      li.className = "text-yellow-600";
    } else if (diff > item.norm * 0.1) {
      li.textContent = `⚠ Надлишок ${item.label}: ${Math.round(diff)} ${item.unit}`;
      li.className = "text-red-600";
    } else {
      li.textContent = `✅ ${item.label} у нормі`;
      li.className = "text-green-600";
    }

    analysisList.appendChild(li);
  });
}

/* ============================================================================
   🥗 CUSTOM FOOD - Користувацькі продукти
   ============================================================================ */

function resetCustomFoodForm() {
  const customName = safeGet("customName");
  const customCategory = safeGet("customCategory");
  const customProtein = safeGet("customProtein");
  const customFat = safeGet("customFat");
  const customCarbs = safeGet("customCarbs");
  const customGI = safeGet("customGI");
  
  if (customName) customName.value = "";
  if (customCategory) customCategory.value = "М'ясо";
  if (customProtein) customProtein.value = "";
  if (customFat) customFat.value = "";
  if (customCarbs) customCarbs.value = "";
  if (customGI) customGI.value = "";

  const cancelBtn = safeGet("cancelEditFood");
  const addBtn = safeGet("addCustomFood");
  if (cancelBtn) cancelBtn.classList.add("hidden");
  if (addBtn) addBtn.textContent = "Додати продукт";
}

function initCustomFood() {
  try {
    const addCustomFoodBtn = safeGet("addCustomFood");
    const cancelEditFoodBtn = safeGet("cancelEditFood");
    if (!addCustomFoodBtn) return;

    addCustomFoodBtn.addEventListener("click", () => {
    const customName = safeGet("customName");
    const customCategory = safeGet("customCategory");
    const customProtein = safeGet("customProtein");
    const customFat = safeGet("customFat");
    const customCarbs = safeGet("customCarbs");
    const customGI = safeGet("customGI");
    
    const food = {
      name: customName ? customName.value.trim() : "",
      category: customCategory ? customCategory.value : "М'ясо",
      protein: customProtein ? (+customProtein.value || 0) : 0,
      fat: customFat ? (+customFat.value || 0) : 0,
      carbs: customCarbs ? (+customCarbs.value || 0) : 0,
      gi: customGI ? (+customGI.value || 0) : 0
    };

    if (!food.name) {
      alert("Вкажи назву продукту, будь ласка 😊");
      return;
    }

    let customFoods = [];
    try {
      const stored = localStorage.getItem("customFoods");
      if (stored) {
        customFoods = JSON.parse(stored) || [];
      }
    } catch (e) {
      console.error("Failed to parse customFoods from localStorage:", e);
      customFoods = [];
    }

    // 🟡 РЕЖИМ РЕДАГУВАННЯ
    if (editingFoodIndex !== null && editingFoodIndex < foods.length) {
      const oldFood = foods[editingFoodIndex];
      const oldName = oldFood.name;

      // Перевірка, чи це користувацький продукт
      const isCustom = customFoods.find(f => f.name === oldName);
      if (!isCustom) {
        alert("Можна змінювати тільки твої продукти 😊");
        editingFoodIndex = null;
        resetCustomFoodForm();
        return;
      }

      // Оновлюємо в foods
      foods[editingFoodIndex] = food;

      // Оновлюємо в localStorage
      const i = customFoods.findIndex(f => f.name === oldName);
      if (i !== -1) {
        customFoods[i] = food;
      }

      editingFoodIndex = null;
      resetCustomFoodForm();
    }
    // 🟢 РЕЖИМ ДОДАВАННЯ
    else {
      // Перевірка на дублікат
      if (customFoods.find(f => f.name === food.name)) {
        alert("Такий продукт вже є в списку 😊");
        return;
      }

      customFoods.push(food);
      foods.push(food);
      resetCustomFoodForm();
    }

    localStorage.setItem("customFoods", JSON.stringify(customFoods));
    updateFoodSelect();
    renderCustomFoodsList();
    });
    
    // Обробник скасування редагування
    if (cancelEditFoodBtn) {
      cancelEditFoodBtn.addEventListener("click", () => {
        editingFoodIndex = null;
        resetCustomFoodForm();
      });
    }
  } catch (error) {
    handleUIError('initCustomFood', error);
  }
}

/* ============================================================================
   💾 STORAGE - Робота з localStorage та синхронізація
   ============================================================================ */

// ============================================================
// ЄДИНА ФУНКЦІЯ ДЛЯ ПЕРЕРАХУНКУ ТОТАЛС ДНЯ
// ============================================================
// Ця функція є ЄДИНИМ джерелом правди для розрахунків.
// Вона:
// 1. Проходить по ВСІХ прийомах їжі дня
// 2. Сумує калорії, білки, жири, вуглеводи, клітковину
// 3. Оновлює day.totals
// 4. Автоматично оновлює state.plate = day.totals
//
// ВИМОГИ:
// - Після будь-якої дії (додати/видалити/редагувати) ОБОВ'ЯЗКОВО викликати recalculateDayTotals()
// - Після recalculateDayTotals() ОБОВ'ЯЗКОВО викликати updateUI()
// - ЗАБОРОНЕНО рахувати тарілку з state напряму
// - ЗАБОРОНЕНО використовувати застарілі значення
// ============================================================
function recalculateDayTotals(day) {
  if (!day) {
    return; // day об'єкт не передано
  }
  
  // Ініціалізуємо totals, якщо не існує
  if (!day.totals) {
    day.totals = { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 };
  }
  
  // Скидаємо totals перед перерахунком
  day.totals.calories = 0;
  day.totals.protein = 0;
  day.totals.fat = 0;
  day.totals.carbs = 0;
  day.totals.fiber = 0;
  
  // Проходимо по ВСІХ прийомах їжі дня
  const mealTypes = ['breakfast', 'lunch', 'dinner', 'afternoon_snack', 'evening_snack'];
  
  mealTypes.forEach(mealType => {
    if (day[mealType] && Array.isArray(day[mealType])) {
      day[mealType].forEach(meal => {
        // Сумуємо калорії, білки, жири, вуглеводи
        day.totals.protein += meal.protein || 0;
        day.totals.fat += meal.fat || 0;
        day.totals.carbs += meal.carbs || 0;
        day.totals.calories += meal.calories || 0;
        
        // Клітковина перераховується з бази продуктів (якщо не збережено)
        // Використовуємо name (або food для зворотної сумісності)
        const mealName = meal.name || meal.food;
        if (meal.fiber === undefined || meal.fiber === null) {
          const food = mealName ? foods.find(f => f.name === mealName) : null;
          if (food) {
            const factor = meal.portion / 100;
            const mealFiber = (food.fiber !== undefined ? food.fiber : estimateFiberByCategory(food)) * factor;
            day.totals.fiber += mealFiber;
          }
        } else {
          day.totals.fiber += meal.fiber || 0;
        }
      });
    }
  });
  
  // Округлюємо значення для точності
  day.totals.calories = Math.round(day.totals.calories);
  day.totals.protein = Math.round(day.totals.protein * 10) / 10;
  day.totals.fat = Math.round(day.totals.fat * 10) / 10;
  day.totals.carbs = Math.round(day.totals.carbs * 10) / 10;
  day.totals.fiber = Math.round(day.totals.fiber * 10) / 10;
  
  // Автоматично оновлюємо state.plate = day.totals (ЄДИНЕ ДЖЕРЕЛО ПРАВДИ)
  state.plate.protein = day.totals.protein || 0;
  state.plate.fat = day.totals.fat || 0;
  state.plate.carbs = day.totals.carbs || 0;
  state.plate.calories = day.totals.calories || 0;
  state.plate.fiber = day.totals.fiber || 0;
  
  return day.totals;
}

// Застаріла функція - використовується тільки для сумісності
// ВАЖЛИВО: Не використовуйте syncStatePlateFromDay() напряму!
// Завжди використовуйте recalculateDayTotals(), яка автоматично оновлює state.plate
function syncStatePlateFromDay(dayData) {
  if (!dayData || !dayData.totals) return;
  // Викликаємо recalculateDayTotals для перерахунку та синхронізації
  recalculateDayTotals(dayData);
}

function renderTodayMeals() {
  // Перевірка готовності додатку
  if (!appReady) {
    // В DEV_MODE виводимо попередження
    const isDevMode = (typeof window !== 'undefined' && window.DEV_MODE) || 
                      (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                      false;
    if (isDevMode && typeof console !== 'undefined' && console.warn) {
      console.warn('[renderTodayMeals] Пропущено - appReady = false (додаток ще не готовий)');
    }
    return;
  }

  const mealsByTypeContainer = document.getElementById("mealsByTypeContainer");
  const noTodayMeals = document.getElementById("noTodayMeals");
  const foodTabStatusText = document.getElementById("foodTabStatusText");
  const foodTabCalories = document.getElementById("foodTabCalories");
  
  if (!mealsByTypeContainer || !noTodayMeals) return;

  // Завантажуємо дані поточного дня з єдиної моделі "День"
  const today = formatDateToYYYYMMDD(new Date());
  const dayData = loadDayData(today);
  
  // Збираємо продукти за прийомами
  const mealsByType = {
    breakfast: dayData.breakfast || [],
    lunch: dayData.lunch || [],
    dinner: dayData.dinner || [],
    snack: [...(dayData.afternoon_snack || []), ...(dayData.evening_snack || [])]
  };
  
  // Підраховуємо загальну кількість та калорії
  const allMeals = [
    ...mealsByType.breakfast,
    ...mealsByType.lunch,
    ...mealsByType.dinner,
    ...mealsByType.snack
  ];
  
  const totalCalories = allMeals.reduce((sum, meal) => sum + (meal.calories || 0), 0);
  const totalMeals = allMeals.length;
  
  // Оновлюємо статус
  if (foodTabStatusText) {
    if (totalMeals === 0) {
      foodTabStatusText.textContent = "Додай перший продукт";
    } else {
      const mealTypesCount = Object.values(mealsByType).filter(arr => arr.length > 0).length;
      foodTabStatusText.textContent = `${mealTypesCount} прийом${mealTypesCount === 1 ? '' : mealTypesCount < 5 ? 'и' : 'ів'}, ${totalMeals} продукт${totalMeals === 1 ? '' : totalMeals < 5 ? 'и' : 'ів'}`;
    }
  }
  
  if (foodTabCalories) {
    foodTabCalories.textContent = totalCalories;
  }
  
  mealsByTypeContainer.innerHTML = "";

  if (allMeals.length === 0) {
    noTodayMeals.classList.remove("hidden");
    mealsByTypeContainer.classList.add("hidden");
    return;
  }

  noTodayMeals.classList.add("hidden");
  mealsByTypeContainer.classList.remove("hidden");

  const mealTypeConfig = {
    breakfast: { name: 'Сніданок', icon: '🌅', order: 1 },
    lunch: { name: 'Обід', icon: '🍽️', order: 2 },
    dinner: { name: 'Вечеря', icon: '🌙', order: 3 },
    snack: { name: 'Перекус', icon: '☕', order: 4 }
  };

  // Рендеримо картки прийомів
  Object.entries(mealsByType).forEach(([mealType, meals]) => {
    const config = mealTypeConfig[mealType];
    if (!config) return;
    
    // Фільтруємо валідні продукти
    const validMeals = meals.filter(meal => {
      const mealName = meal.name || meal.food;
      return mealName && meal.id;
    });
    
    // Створюємо картку прийому
    const mealCard = document.createElement("div");
    mealCard.className = `meal-type-card ${mealType}`;
    
    // Підраховуємо калорії прийому
    const mealCalories = validMeals.reduce((sum, meal) => sum + (meal.calories || 0), 0);
    
    // Заголовок прийому
    const headerHTML = `
      <div class="meal-type-header">
        <span class="meal-type-header-icon">${config.icon}</span>
        <div class="meal-type-header-info">
          <div class="meal-type-header-name">${config.name}</div>
          <div class="meal-type-header-count">
            ${validMeals.length === 0 ? getMealEmptyText(config.name) : `${validMeals.length} продукт${validMeals.length === 1 ? '' : validMeals.length < 5 ? 'и' : 'ів'}`}
          </div>
        </div>
        ${mealCalories > 0 ? `
          <div class="meal-type-header-calories">
            <div class="meal-type-header-calories-value">${mealCalories}</div>
            <div class="meal-type-header-calories-label">ккал</div>
          </div>
        ` : ''}
      </div>
    `;
    
    // Список продуктів або empty state
    let contentHTML = '';
    
    if (validMeals.length === 0) {
      contentHTML = `
        <div class="meal-empty-state">
          <p class="meal-empty-state-text">${getMealEmptyText(config.name)}</p>
          <button class="add-to-meal-btn" data-meal-type="${mealType}">
            + Додати до ${config.name.toLowerCase()}а
          </button>
        </div>
      `;
    } else {
      // Сортуємо за часом (від найновіших)
      const sortedMeals = [...validMeals].sort((a, b) => new Date(b.time) - new Date(a.time));
      
      contentHTML = `
        <ul class="meal-items-list">
          ${sortedMeals.map(meal => {
            const date = new Date(meal.time);
            const timeStr = date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
            const mealName = meal.name || meal.food;
            const calories = meal.calories || 0;
            const portion = meal.portion || 0;
            
            return `
              <li class="meal-item-card" data-meal-id="${meal.id}">
                <div class="meal-item-info">
                  <div class="meal-item-name">${mealName}</div>
                  <div class="meal-item-details">
                    <span class="meal-item-detail">
                      <span class="meal-item-detail-value">${portion}г</span>
                    </span>
                    <span class="meal-item-detail">
                      <span class="meal-item-detail-value">${calories}</span> ккал
                    </span>
                    <span class="meal-item-time">${timeStr}</span>
                  </div>
                </div>
                <div class="meal-item-actions">
                  <button class="meal-item-delete-btn" data-meal-id="${meal.id}" title="Прибрати">
                    🗑️
                  </button>
                </div>
              </li>
            `;
          }).join('')}
        </ul>
      `;
    }
    
    mealCard.innerHTML = headerHTML + contentHTML;
    mealsByTypeContainer.appendChild(mealCard);
  });
  
  // Додаємо обробники подій
  // Кнопки видалення
  const deleteButtons = mealsByTypeContainer.querySelectorAll('.meal-item-delete-btn');
  deleteButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const mealId = e.target.closest('.meal-item-delete-btn')?.getAttribute('data-meal-id');
      if (mealId) {
        deleteMeal(mealId);
      }
    });
  });
  
  // Кнопки додавання до прийому
  const addToMealButtons = mealsByTypeContainer.querySelectorAll('.add-to-meal-btn');
  addToMealButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const mealType = e.target.closest('.add-to-meal-btn')?.getAttribute('data-meal-type');
      if (mealType) {
        // Встановлюємо тип прийому в формі
        const mealTypeSelect = document.getElementById('mealTypeSelect');
        if (mealTypeSelect) {
          mealTypeSelect.value = mealType;
        }
        // Активуємо відповідну кнопку
        const mealTypeBtn = document.querySelector(`.meal-type-btn[data-type="${mealType}"]`);
        if (mealTypeBtn) {
          document.querySelectorAll('.meal-type-btn').forEach(b => b.classList.remove('active'));
          mealTypeBtn.classList.add('active');
        }
        // Скролимо до форми
        const formCard = document.querySelector('.add-food-form-card');
        if (formCard) {
          formCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
          // Підсвічуємо форму
          formCard.style.animation = 'none';
          requestAnimationFrame(() => {
            formCard.style.animation = 'formHighlight 0.6s ease';
          });
        }
      }
    });
  });
}

// ============================================================
// ВИДАЛЕННЯ ПРОДУКТУ З ПОТОЧНОГО ДНЯ
// ============================================================
// Ця функція видаляє продукт ТІЛЬКИ з даних поточного дня.
//
// ВИМОГИ:
// - Видаляє продукт ТІЛЬКИ з day_YYYY-MM-DD[mealType] (не з DOM!)
// - Ідентифікація запису - за id
// - Після видалення: перераховує totals, оновлює state.plate, оновлює UI
//
// ЗАБОРОНЕНО:
// - Видаляти елементи напряму з DOM
// - Змінювати дані інших днів
//
// ЧОМУ ВИДАЛЕННЯ МАЄ ПРАЦЮВАТИ ТІЛЬКИ ЧЕРЕЗ ДАНІ:
// 1. Єдине джерело правди - localStorage (day_YYYY-MM-DD)
// 2. DOM є лише відображенням даних, не джерелом даних
// 3. Видалення через DOM може призвести до розсинхронізації
// 4. Всі розрахунки (totals, state.plate) базуються на даних, а не на DOM
// 5. Правильний підхід: змінити дані → перерахувати → оновити UI
// ============================================================
function deleteMeal(mealId) {
  if (!mealId) {
    return; // mealId не передано
  }
  
  // Завантажуємо дані ТІЛЬКИ поточного дня (не змінюємо інші дні)
  const today = formatDateToYYYYMMDD(new Date());
  const storageKey = getDayKeyYYYYMMDD(today);
  const dayData = loadDayData(today);
  
  // Перевіряємо, чи є дані для видалення
  const mealTypes = ['breakfast', 'lunch', 'dinner', 'afternoon_snack', 'evening_snack'];
  const hasAnyMeals = mealTypes.some(type => dayData[type] && dayData[type].length > 0);
  if (!hasAnyMeals) {
    return; // Немає продуктів для видалення
  }
  
  // Шукаємо та видаляємо запис ТІЛЬКИ з day_YYYY-MM-DD[mealType] за id
  // НЕ видаляємо з DOM напряму - DOM оновиться через renderTodayMeals()
  let deletedMeal = null;
  let deletedMealType = null;
  
  for (const mealType of mealTypes) {
    if (dayData[mealType] && Array.isArray(dayData[mealType])) {
      const index = dayData[mealType].findIndex(meal => meal.id === mealId);
      if (index !== -1 && index !== undefined) {
        deletedMeal = dayData[mealType][index];
        deletedMealType = mealType;
        // Видаляємо ТІЛЬКИ з даних (не з DOM!)
        dayData[mealType].splice(index, 1);
        break;
      }
    }
  }
  
  if (!deletedMeal) {
    return; // Продукт не знайдено
  }
  
  // Зберігаємо видалений запис у буфер для UNDO
  undoBuffer = {
    meal: deletedMeal,
    mealType: deletedMeal.mealType || deletedMealType,
    dateKey: today
  };
  
  // Після видалення: перераховуємо totals дня
  // recalculateDayTotals() автоматично оновлює state.plate
  recalculateDayTotals(dayData);
  
  // Зберігаємо оновлені дані поточного дня
  if (!dayData.date) dayData.date = today;
  const dayDataStr = JSON.stringify(dayData);
  localStorage.setItem(storageKey, dayDataStr);
  
  // Синхронізуємо на хмару, якщо користувач авторизований
  if (currentUserId) {
    syncDataToCloud(currentUserId, storageKey, dayDataStr);
  }
  
  // Оновлюємо UI (обов'язково після recalculateDayTotals)
  updateUI();
  
  // Оновлюємо список "З'їдено сьогодні" (DOM оновлюється через цю функцію)
  renderTodayMeals();
  
  // Показуємо позитивне повідомлення про додавання продукту
  showPositiveFeedback(food.name);
  
  // Перевіряємо покращення балансу БЖУ
  checkBalanceImprovement();
  
  // Оновлюємо відображення раціону, якщо переглядаємо поточний день
  const selectedDate = document.getElementById("rationDateSelect")?.value;
  if (!selectedDate || selectedDate === today) {
    renderRation(today);
  }
  
  // Показуємо повідомлення UNDO
  showUndoNotification();
}

function showUndoNotification() {
  const undoNotification = document.getElementById("undoNotification");
  const undoBtn = document.getElementById("undoBtn");
  
  if (!undoNotification || !undoBtn) return;
  
  // Показуємо повідомлення
  undoNotification.classList.remove("hidden");
  
  // Очищаємо попередній таймер, якщо є
  if (undoTimer) {
    clearTimeout(undoTimer);
  }
  
  // Додаємо обробник події для кнопки Undo (видаляємо старі, щоб уникнути дублікатів)
  const newUndoBtn = undoBtn.cloneNode(true);
  undoBtn.parentNode.replaceChild(newUndoBtn, undoBtn);
  
  newUndoBtn.addEventListener("click", () => {
    undoDelete();
  });
  
  // Автоматично прибираємо повідомлення через 5 секунд
  undoTimer = setTimeout(() => {
    hideUndoNotification();
    undoBuffer = null; // Очищаємо буфер
  }, 5000);
}

function hideUndoNotification() {
  const undoNotification = document.getElementById("undoNotification");
  if (undoNotification) {
    undoNotification.classList.add("hidden");
  }
  if (undoTimer) {
    clearTimeout(undoTimer);
    undoTimer = null;
  }
}

function undoDelete() {
  if (!undoBuffer) return;
  
  const { meal, mealType, dateKey } = undoBuffer;
  
  // Завантажуємо дані поточного дня з єдиної моделі "День"
  const dayData = loadDayData(dateKey);
  
  // Маппінг mealType до ключів раціону (як у saveToRation)
  const mealTypeMap = {
    'breakfast': 'breakfast',
    'lunch': 'lunch',
    'dinner': 'dinner',
    'snack': 'afternoon_snack',
    'afternoon_snack': 'afternoon_snack',
    'evening_snack': 'evening_snack'
  };
  
  const rationKeyType = mealTypeMap[mealType] || 'lunch';
  
  // Повертаємо запис на місце
  if (!dayData[rationKeyType]) {
    dayData[rationKeyType] = [];
  }
  dayData[rationKeyType].push(meal);
  
  // Перераховуємо totals та автоматично оновлюємо state.plate (ЄДИНЕ ДЖЕРЕЛО ПРАВДИ)
  recalculateDayTotals(dayData);
  
  // Зберігаємо оновлені дані
  const storageKey = getDayKeyYYYYMMDD(dateKey);
  if (!dayData.date) dayData.date = dateKey;
  const dayDataStr = JSON.stringify(dayData);
  localStorage.setItem(storageKey, dayDataStr);
  
  // Синхронізуємо на хмару, якщо користувач авторизований
  if (currentUserId) {
    syncDataToCloud(currentUserId, storageKey, dayDataStr);
  }

  // Оновлюємо UI та список "З'їдено сьогодні"
  updateUI();
  renderTodayMeals();
  
  // Оновлюємо відображення раціону, якщо переглядаємо поточний день
  const today = formatDateToYYYYMMDD(new Date());
  const selectedDate = document.getElementById("rationDateSelect")?.value;
  if (dateKey === today || (!selectedDate || selectedDate === dateKey)) {
    renderRation(dateKey);
  }
  
  // Ховаємо повідомлення UNDO
  hideUndoNotification();
  
  // Очищаємо буфер
  undoBuffer = null;
}

// ============================================================
// ЄДИНА ЕТАЛОННА ФУНКЦІЯ ДЛЯ ДОДАВАННЯ ПРОДУКТІВ
// ============================================================
// Ця функція є ЄДИНОЮ точкою входу для додавання продуктів у NutriSim.
// Всі інші функції повинні використовувати ТІЛЬКИ цю функцію.
//
// ЧОМУ ЄДИНА ТОЧКА ВХОДУ:
// 1. Гарантує однакову структуру даних для всіх продуктів
// 2. Запобігає дублюванню коду (DRY принцип)
// 3. Централізує валідацію та перевірки
// 4. Спрощує підтримку та налагодження
// 5. Забезпечує консистентність даних у всьому додатку
//
// ВИМОГИ:
// - Створює об'єкт СТРОГО вказаного формату
// - Заборонено додавати продукти без id або нутрієнтів
// - Автоматично викликає recalculateDayTotals(), updateUI(), renderTodayMeals()
// ============================================================
function addMealItem(food, portion, mealType, dateKey = null) {
  // Валідація вхідних параметрів
  if (!food || !food.name) {
    return false; // food об'єкт невалідний
  }
  
  if (!portion || portion <= 0) {
    return false; // portion має бути більше 0
  }
  
  // Визначаємо дату (поточний день за замовчуванням)
  if (!dateKey) {
    dateKey = formatDateToYYYYMMDD(new Date());
  }
  
  const storageKey = getDayKeyYYYYMMDD(dateKey);
  
  // Завантажуємо дані дня або створюємо нову модель
  const dayData = loadDayData(dateKey);
  
  // Маппінг mealType до ключів раціону
  const mealTypeMap = {
    'breakfast': 'breakfast',
    'lunch': 'lunch',
    'dinner': 'dinner',
    'snack': 'afternoon_snack',
    'afternoon_snack': 'afternoon_snack',
    'evening_snack': 'evening_snack'
  };
  
  const rationKeyType = mealTypeMap[mealType] || 'lunch';
  
  // Розраховуємо харчову цінність
  const factor = portion / 100;
  const mealProtein = food.protein * factor;
  const mealFat = food.fat * factor;
  const mealCarbs = food.carbs * factor;
  const mealCalories = (food.protein * 4 + food.carbs * 4 + food.fat * 9) * factor;
  
  // Генеруємо унікальний ID
  // Використовуємо crypto.randomUUID() якщо доступний, інакше Date.now()
  let mealId;
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    mealId = crypto.randomUUID();
  } else {
    mealId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
  
  // Створюємо об'єкт СТРОГО вказаного формату
  const mealItem = {
    id: mealId,
    name: food.name,
    portion: portion,
    calories: Math.round(mealCalories),
    protein: mealProtein,
    fat: mealFat,
    carbs: mealCarbs,
    mealType: mealType,
    time: new Date().toISOString()
  };
  
  // ЗАБОРОНА: Перевірка наявності всіх обов'язкових полів
  if (!mealItem.id || !mealItem.name || 
      mealItem.calories === undefined || mealItem.protein === undefined || 
      mealItem.fat === undefined || mealItem.carbs === undefined) {
    return false; // ЗАБОРОНЕНО додавати продукти без id або нутрієнтів
  }
  
  // Додаємо запис у day_YYYY-MM-DD[mealType]
  if (!dayData[rationKeyType]) {
    dayData[rationKeyType] = [];
  }
  dayData[rationKeyType].push(mealItem);
  
  // Переконаємося, що поле date встановлено
  if (!dayData.date) {
    dayData.date = dateKey;
  }
  
  // Перераховуємо totals та автоматично оновлюємо state.plate
  recalculateDayTotals(dayData);
  
  // Зберігаємо оновлені дані у localStorage
  const dayDataStr = JSON.stringify(dayData);
  localStorage.setItem(storageKey, dayDataStr);
  
  // Синхронізуємо на хмару, якщо користувач авторизований
  if (currentUserId) {
    syncDataToCloud(currentUserId, storageKey, dayDataStr);
  }
  
  // Оновлюємо UI (обов'язково після recalculateDayTotals)
  updateUI();
  
  // Оновлюємо список "З'їдено сьогодні"
  renderTodayMeals();
  
  // Показуємо позитивне повідомлення про додавання продукту
  showPositiveFeedback(food.name);
  
  // Перевіряємо досягнення норми та баланс БЖУ
  checkNormAchievement();
  checkBalanceImprovement();
  
  return true; // Успішно додано
}

// Застаріла функція - використовує addMealItem() для сумісності
function saveMeal(food, portion, mealType) {
  return addMealItem(food, portion, mealType);
}

// Застаріла функція - використовує addMealItem() для сумісності
function saveToRation(food, portion, mealType) {
  return addMealItem(food, portion, mealType);
}

function renderRation(selectedDate = null) {
  // Визначаємо дату для відображення
  const dateInput = document.getElementById("rationDateSelect");
  const planModeBtn = document.getElementById("rationPlanMode");
  let dateKey = selectedDate;
  
  if (!dateKey && dateInput) {
    dateKey = dateInput.value || formatDateToYYYYMMDD(new Date());
    dateInput.value = dateKey;
  }
  
  if (!dateKey) {
    dateKey = formatDateToYYYYMMDD(new Date());
  }
  
  // Визначаємо режим (перегляд або планування)
  const today = formatDateToYYYYMMDD(new Date());
  const selectedDateObj = new Date(dateKey);
  const todayObj = new Date(today);
  const isFutureDate = selectedDateObj > todayObj;
  const isPlanMode = planModeBtn && planModeBtn.className.includes("bg-indigo-600");
  
  let dayData;
  
  if (isFutureDate || isPlanMode) {
    // Режим планування - завантажуємо план
    const storageKey = getPlanKey(dateKey);
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        try {
          dayData = JSON.parse(stored);
        } catch (parseError) {
          if (typeof warn === 'function') warn('[loadDayData] Помилка парсингу plan data:', parseError);
          dayData = {
            breakfast: [],
            lunch: [],
            dinner: [],
            afternoon_snack: [],
            evening_snack: [],
            totals: { protein: 0, fat: 0, carbs: 0, calories: 0, fiber: 0 }
          };
        }
      } else {
        dayData = {
          breakfast: [],
          lunch: [],
          dinner: [],
          afternoon_snack: [],
          evening_snack: [],
          totals: { protein: 0, fat: 0, carbs: 0, calories: 0, fiber: 0 }
        };
      }
    } catch (e) {
      console.error("Failed to parse plan data from localStorage:", e);
      dayData = {
        breakfast: [],
        lunch: [],
        dinner: [],
        afternoon_snack: [],
        evening_snack: [],
        totals: { protein: 0, fat: 0, carbs: 0, calories: 0, fiber: 0 }
      };
    }
  } else {
    // Режим перегляду - завантажуємо фактичні дані з єдиної моделі "День"
    dayData = loadDayData(dateKey);
  }
  
  // Відображаємо загальну статистику дня (використовуємо totals з збережених даних)
  renderRationSummary(dayData.totals);
  
  // Відображаємо статус дня
  renderDayStatus(dateKey, isFutureDate, isPlanMode);
  
  // Відображаємо порівняння План vs Факт (тільки для поточного/минулого дня в режимі перегляду)
  if (!isFutureDate && !isPlanMode) {
    renderPlanVsFact(dateKey);
  } else {
    const planVsFactContainer = document.getElementById("planVsFactContainer");
    if (planVsFactContainer) {
      planVsFactContainer.classList.add("hidden");
    }
  }
  
  // Показуємо/ховаємо кнопку "Використати план" для поточного дня
  updateUsePlanButton(dateKey, isFutureDate, isPlanMode);
  
  // Оновлюємо заголовок секції
  const sectionHeader = document.getElementById("rationSectionHeader");
  if (sectionHeader) {
    const headerText = isFutureDate || isPlanMode ? "📋 Заплановано" : "✅ З'їдено";
    const headerH2 = sectionHeader.querySelector("h2");
    if (headerH2) {
      headerH2.textContent = headerText;
      // Застосовуємо різні стилі
      if (isFutureDate || isPlanMode) {
        headerH2.className = "text-base font-semibold text-gray-500";
      } else {
        headerH2.className = "text-base font-semibold text-gray-800";
      }
    }
  }
  
  // Відображаємо продукти по прийомах їжі
  const containers = {
    breakfast: document.getElementById("rationBreakfast"),
    lunch: document.getElementById("rationLunch"),
    dinner: document.getElementById("rationDinner"),
    afternoon_snack: document.getElementById("rationAfternoonSnack"),
    evening_snack: document.getElementById("rationEveningSnack")
  };
  
  Object.keys(containers).forEach(key => {
    const container = containers[key];
    if (!container) return;
    
    container.innerHTML = "";
    
    if (dayData[key] && dayData[key].length > 0) {
      // Фільтруємо записи без назви перед відображенням
      const validItems = dayData[key].filter(item => {
        const itemName = item.name || item.food;
        if (!itemName) {
          return false; // Пропускаємо продукти без назви
        }
        return true;
      });
      
      validItems.forEach((item, index) => {
        const li = document.createElement("li");
        
        // Застосовуємо різні стилі для плану та факту
        if (isFutureDate || isPlanMode) {
          // Приглушений стиль для плану
          li.className = "bg-gray-100 rounded-lg p-2 flex items-center justify-between opacity-75 border border-gray-200";
        } else {
          // Активний стиль для факту
          li.className = "bg-gray-50 rounded-lg p-2 flex items-center justify-between border border-gray-300";
        }
        
        // Форматуємо час (тільки для фактичних даних, не для плану)
        let timeStr = "";
        if (item.time && !isFutureDate && !isPlanMode) {
          const date = new Date(item.time);
          timeStr = date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
        }
        
        // Різні стилі тексту для плану та факту
        const foodTextClass = (isFutureDate || isPlanMode) ? "text-sm text-gray-600" : "text-sm text-gray-800";
        const portionTextClass = (isFutureDate || isPlanMode) ? "text-xs text-gray-500" : "text-xs text-gray-600";
        
        // ЗАХИСТ ВІД UNDEFINED: Використовуємо name (або food для зворотної сумісності)
        const itemName = item.name || item.food;
        
        li.innerHTML = `
          <div class="flex-1">
            <span class="${foodTextClass}">${itemName}</span>
            ${timeStr ? `<span class="text-xs text-gray-500 ml-2">${timeStr}</span>` : ''}
          </div>
          <div class="flex items-center gap-2">
            <span class="${portionTextClass}">${item.portion || 0} г</span>
            ${(isFutureDate || isPlanMode) ? `<button class="text-xs text-red-600 hover:text-red-800" data-plan-remove="${key}" data-plan-index="${index}">✕</button>` : ''}
          </div>
        `;
        container.appendChild(li);
      });
      
      // Додаємо обробники видалення для плану
      if (isFutureDate || isPlanMode) {
        container.querySelectorAll('[data-plan-remove]').forEach(btn => {
          btn.addEventListener("click", () => {
            const mealType = btn.dataset.planRemove;
            const index = parseInt(btn.dataset.planIndex);
            removeFromPlan(dateKey, mealType, index);
          });
        });
      }
    } else {
      const li = document.createElement("li");
      // Застосовуємо приглушений стиль для плану навіть якщо немає продуктів
      if (isFutureDate || isPlanMode) {
        li.className = "text-xs text-gray-400 italic";
      } else {
        li.className = "text-xs text-gray-500";
      }
      li.textContent = "Немає продуктів";
      container.appendChild(li);
    }
  });
}

function removeFromPlan(dateKey, mealType, index) {
  const storageKey = getPlanKey(dateKey);
  let planData = null;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      planData = JSON.parse(stored);
    }
  } catch (e) {
    console.error("Failed to parse plan data from localStorage:", e);
    return;
  }
  
  if (!planData || !planData[mealType] || !planData[mealType][index]) return;
  
  const item = planData[mealType][index];
  
  // Знаходимо продукт для перерахунку totals
  const food = foods.find(f => f.name === item.food);
  if (food) {
    const factor = item.portion / 100;
    planData.totals.protein -= food.protein * factor;
    planData.totals.fat -= food.fat * factor;
    planData.totals.carbs -= food.carbs * factor;
    planData.totals.calories -= (food.protein * 4 + food.carbs * 4 + food.fat * 9) * factor;
    
    const mealFiber = food.fiber !== undefined ? food.fiber : estimateFiberByCategory(food);
    planData.totals.fiber -= mealFiber * factor;
  }
  
  // Видаляємо продукт
  planData[mealType].splice(index, 1);
  
  // Зберігаємо оновлені дані
  localStorage.setItem(storageKey, JSON.stringify(planData));
  
  // Оновлюємо відображення
  renderRation();
}

function updateUsePlanButton(dateKey, isFutureDate, isPlanMode) {
  const usePlanContainer = document.getElementById("usePlanContainer");
  const usePlanBtn = document.getElementById("usePlanBtn");
  
  if (!usePlanContainer || !usePlanBtn) return;
  
  // Показуємо кнопку тільки для поточного дня в режимі перегляду, якщо є план
  const today = formatDateToYYYYMMDD(new Date());
  const isToday = dateKey === today;
  
  if (isToday && !isFutureDate && !isPlanMode) {
    // Перевіряємо наявність плану для поточного дня
    const planKey = getPlanKey(dateKey);
    let planData = null;
    try {
      const stored = localStorage.getItem(planKey);
      if (stored) {
        planData = JSON.parse(stored);
      }
    } catch (e) {
      console.error("Failed to parse plan data from localStorage:", e);
      planData = null;
    }
    
    if (planData && (planData.breakfast?.length > 0 || planData.lunch?.length > 0 || 
        planData.dinner?.length > 0 || planData.afternoon_snack?.length > 0 || 
        planData.evening_snack?.length > 0)) {
      usePlanContainer.classList.remove("hidden");
    } else {
      usePlanContainer.classList.add("hidden");
    }
  } else {
    usePlanContainer.classList.add("hidden");
  }
}

function usePlanForToday() {
  const today = formatDateToYYYYMMDD(new Date());
  const planKey = getPlanKey(today);
  const dayKey = getDayKeyYYYYMMDD(today);
  
  // Завантажуємо план
  let planData = null;
  try {
    const stored = localStorage.getItem(planKey);
    if (stored) {
      planData = JSON.parse(stored);
    }
  } catch (e) {
    console.error("Failed to parse plan data from localStorage:", e);
    return;
  }
  if (!planData) return;
  
  // ВАЖЛИВО: Використовуємо ЄДИНУ функцію addMealItem() для кожного продукту з плану
  // Це гарантує правильну структуру даних та автоматичне оновлення totals, state.plate, UI
  
  const mealTypeMap = {
    'breakfast': 'breakfast',
    'lunch': 'lunch',
    'dinner': 'dinner',
    'afternoon_snack': 'afternoon_snack',
    'evening_snack': 'evening_snack'
  };
  
  // Проходимо по всіх прийомах їжі в плані
  const mealTypes = ['breakfast', 'lunch', 'dinner', 'afternoon_snack', 'evening_snack'];
  
  mealTypes.forEach(rationKeyType => {
    if (planData[rationKeyType] && planData[rationKeyType].length > 0) {
      planData[rationKeyType].forEach(item => {
        // Знаходимо продукт у базі (підтримуємо food та name для зворотної сумісності)
        const foodName = item.name || item.food;
        const food = foods.find(f => f.name === foodName);
        
        if (food && item.portion) {
          // Визначаємо mealType (може бути в item або визначатися з rationKeyType)
          const mealType = item.mealType || rationKeyType;
          
          // Використовуємо ЄДИНУ функцію addMealItem() для додавання кожного продукту
          addMealItem(food, item.portion, mealType, today);
        }
      });
    }
  });
  
  // План НЕ видаляємо - залишається в localStorage
  
  // Оновлюємо відображення раціону
  renderRation(today);
  
  // Ховаємо кнопку після використання
  const usePlanContainer = document.getElementById("usePlanContainer");
  if (usePlanContainer) {
    usePlanContainer.classList.add("hidden");
  }
}

function renderDayStatus(dateKey, isFutureDate, isPlanMode) {
  const badgeEl = document.getElementById("dayStatusBadge");
  if (!badgeEl) return;
  
  // Для майбутніх днів або режиму планування - показуємо статус плану
  if (isFutureDate || isPlanMode) {
    const planKey = getPlanKey(dateKey);
    let planData = null;
    try {
      const stored = localStorage.getItem(planKey);
      if (stored) {
        planData = JSON.parse(stored);
      }
    } catch (e) {
      console.error("Failed to parse plan data from localStorage:", e);
      planData = null;
    }
    
    if (planData && (planData.breakfast?.length > 0 || planData.lunch?.length > 0 || 
        planData.dinner?.length > 0 || planData.afternoon_snack?.length > 0 || 
        planData.evening_snack?.length > 0)) {
      badgeEl.textContent = "📋 Заплановано";
      badgeEl.className = "text-xs px-2 py-1 rounded-full font-medium bg-blue-100 text-blue-700";
      badgeEl.classList.remove("hidden");
    } else {
      badgeEl.classList.add("hidden");
    }
    return;
  }
  
  // Для поточного/минулого дня - визначаємо статус на основі плану та факту
  const planKey = getPlanKey(dateKey);
  const dayKey = getDayKeyYYYYMMDD(dateKey);
  
  let planData = null;
  let factData = null;
  try {
    const storedPlan = localStorage.getItem(planKey);
    if (storedPlan) {
      planData = JSON.parse(storedPlan);
    }
  } catch (e) {
    console.error("Failed to parse plan data from localStorage:", e);
  }
  try {
    const storedFact = localStorage.getItem(dayKey);
    if (storedFact) {
      factData = JSON.parse(storedFact);
    }
  } catch (e) {
    console.error("Failed to parse fact data from localStorage:", e);
  }
  
  const hasPlan = planData && (planData.breakfast?.length > 0 || planData.lunch?.length > 0 || 
      planData.dinner?.length > 0 || planData.afternoon_snack?.length > 0 || 
      planData.evening_snack?.length > 0);
  
  const hasFact = factData && (factData.breakfast?.length > 0 || factData.lunch?.length > 0 || 
      factData.dinner?.length > 0 || factData.afternoon_snack?.length > 0 || 
      factData.evening_snack?.length > 0);
  
  if (!hasPlan) {
    badgeEl.classList.add("hidden");
    return;
  }
  
  if (!hasFact) {
    // Є план, але немає факту
    badgeEl.textContent = "📋 День запланований";
    badgeEl.className = "text-xs px-2 py-1 rounded-full font-medium bg-blue-100 text-blue-700";
    badgeEl.classList.remove("hidden");
    return;
  }
  
  // Є і план, і факт - порівнюємо
  const planTotals = planData.totals || { protein: 0, fat: 0, carbs: 0, calories: 0 };
  const factTotals = factData.totals || { protein: 0, fat: 0, carbs: 0, calories: 0 };
  
  // Розраховуємо відсоток виконання плану (середнє по всіх показниках)
  const caloriesDiff = planTotals.calories > 0 ? Math.abs(factTotals.calories - planTotals.calories) / planTotals.calories * 100 : 0;
  const proteinDiff = planTotals.protein > 0 ? Math.abs(factTotals.protein - planTotals.protein) / planTotals.protein * 100 : 0;
  const fatDiff = planTotals.fat > 0 ? Math.abs(factTotals.fat - planTotals.fat) / planTotals.fat * 100 : 0;
  const carbsDiff = planTotals.carbs > 0 ? Math.abs(factTotals.carbs - planTotals.carbs) / planTotals.carbs * 100 : 0;
  
  const avgDiff = (caloriesDiff + proteinDiff + fatDiff + carbsDiff) / 4;
  
  if (avgDiff <= 10) {
    // План виконано (відміння < 10%)
    badgeEl.textContent = "✅ План виконано";
    badgeEl.className = "text-xs px-2 py-1 rounded-full font-medium bg-green-100 text-green-700";
    badgeEl.classList.remove("hidden");
  } else if (avgDiff <= 30) {
    // День частково виконаний (відміння 10-30%)
    badgeEl.textContent = "⚠️ День частково виконаний";
    badgeEl.className = "text-xs px-2 py-1 rounded-full font-medium bg-yellow-100 text-yellow-700";
    badgeEl.classList.remove("hidden");
  } else {
    // План не виконано (відміння > 30%)
    badgeEl.textContent = "❌ План не виконано";
    badgeEl.className = "text-xs px-2 py-1 rounded-full font-medium bg-red-100 text-red-700";
    badgeEl.classList.remove("hidden");
  }
}

function renderPlanVsFact(dateKey) {
  const container = document.getElementById("planVsFactContainer");
  const contentEl = document.getElementById("planVsFactContent");
  const summaryEl = document.getElementById("planVsFactSummary");
  
  if (!container || !contentEl || !summaryEl) return;
  
  // Завантажуємо план та факт
  const planKey = getPlanKey(dateKey);
  const dayKey = getDayKeyYYYYMMDD(dateKey);
  
  let planData = null;
  let factData = null;
  try {
    const storedPlan = localStorage.getItem(planKey);
    if (storedPlan) {
      planData = JSON.parse(storedPlan);
    }
  } catch (e) {
    console.error("Failed to parse plan data from localStorage:", e);
  }
  try {
    const storedFact = localStorage.getItem(dayKey);
    if (storedFact) {
      factData = JSON.parse(storedFact);
    }
  } catch (e) {
    console.error("Failed to parse fact data from localStorage:", e);
  }
  
  // Перевіряємо, чи є план для порівняння
  if (!planData || (!planData.breakfast?.length && !planData.lunch?.length && 
      !planData.dinner?.length && !planData.afternoon_snack?.length && 
      !planData.evening_snack?.length)) {
    container.classList.add("hidden");
    return;
  }
  
  // Якщо немає фактичних даних, ховаємо порівняння
  if (!factData || (!factData.breakfast?.length && !factData.lunch?.length && 
      !factData.dinner?.length && !factData.afternoon_snack?.length && 
      !factData.evening_snack?.length)) {
    container.classList.add("hidden");
    return;
  }
  
  container.classList.remove("hidden");
  
  // Отримуємо totals з плану та факту
  const planTotals = planData.totals || { protein: 0, fat: 0, carbs: 0, calories: 0 };
  const factTotals = factData.totals || { protein: 0, fat: 0, carbs: 0, calories: 0 };
  
  // Очищаємо контент
  contentEl.innerHTML = "";
  
  // Порівнюємо кожен показник
  const comparisons = [
    { label: "Калорії", planKey: "calories", factKey: "calories", unit: "ккал" },
    { label: "Білки", planKey: "protein", factKey: "protein", unit: "г" },
    { label: "Жири", planKey: "fat", factKey: "fat", unit: "г" },
    { label: "Вуглеводи", planKey: "carbs", factKey: "carbs", unit: "г" }
  ];
  
  const summaryParts = [];
  
  comparisons.forEach(item => {
    const planValue = planTotals[item.planKey] || 0;
    const factValue = factTotals[item.factKey] || 0;
    const diff = factValue - planValue;
    const percent = planValue > 0 ? Math.round((diff / planValue) * 100) : 0;
    
    const li = document.createElement("div");
    li.className = "flex items-center justify-between";
    
    let diffText = "";
    let colorClass = "text-gray-600";
    
    if (Math.abs(diff) < 1) {
      // Практично однаково (в межах похибки)
      diffText = "≈";
      colorClass = "text-green-600";
    } else if (diff > 0) {
      diffText = `+${Math.round(diff)} ${item.unit} (+${percent}%)`;
      colorClass = "text-orange-600";
      if (item.label === "Жири") summaryParts.push("Перевищення жирів");
      if (item.label === "Калорії" && percent > 10) summaryParts.push("Перевищення калорій");
    } else {
      diffText = `${Math.round(diff)} ${item.unit} (${percent}%)`;
      colorClass = "text-blue-600";
      if (item.label === "Білки") summaryParts.push("Недостатньо білка");
      if (item.label === "Калорії" && percent < -10) summaryParts.push("Недостатньо калорій");
      if (item.label === "Вуглеводи" && percent < -15) summaryParts.push("Недостатньо вуглеводів");
    }
    
    li.innerHTML = `
      <span class="text-gray-700">${item.label}:</span>
      <span class="${colorClass} font-medium">${diffText}</span>
    `;
    contentEl.appendChild(li);
  });
  
  // Формуємо короткий висновок
  if (summaryParts.length === 0) {
    summaryEl.textContent = "✅ План виконано";
    summaryEl.className = "mt-2 pt-2 border-t border-gray-200 text-xs font-medium text-green-600";
  } else {
    summaryEl.textContent = summaryParts.join(". ");
    summaryEl.className = "mt-2 pt-2 border-t border-gray-200 text-xs font-medium text-orange-600";
  }
}

function renderRationSummary(totals = null) {
  const summaryEl = document.getElementById("rationSummary");
  if (!summaryEl) return;
  
  // Використовуємо переданні totals або поточний state.plate
  const plate = totals || state.plate;
  
  const caloriesPercent = (plate.calories / state.dailyNorm.calories) * 100;
  const proteinPercent = (plate.protein / state.dailyNorm.protein) * 100;
  const fatPercent = (plate.fat / state.dailyNorm.fat) * 100;
  const carbsPercent = (plate.carbs / state.dailyNorm.carbs) * 100;
  
  // Розрахунок залишку
  const caloriesLeft = Math.max(0, state.dailyNorm.calories - plate.calories);
  const proteinLeft = Math.max(0, state.dailyNorm.protein - plate.protein);
  const fatLeft = Math.max(0, state.dailyNorm.fat - plate.fat);
  const carbsLeft = Math.max(0, state.dailyNorm.carbs - plate.carbs);
  
  // Розрахунок перевищення
  const caloriesExcess = plate.calories > state.dailyNorm.calories 
    ? Math.round(plate.calories - state.dailyNorm.calories) 
    : 0;
  const proteinExcess = plate.protein > state.dailyNorm.protein
    ? (plate.protein - state.dailyNorm.protein).toFixed(1)
    : 0;
  const fatExcess = plate.fat > state.dailyNorm.fat
    ? (plate.fat - state.dailyNorm.fat).toFixed(1)
    : 0;
  const carbsExcess = plate.carbs > state.dailyNorm.carbs
    ? (plate.carbs - state.dailyNorm.carbs).toFixed(1)
    : 0;
  
  // Визначення кольорів (зелений - норма, жовтий - близько до норми, червоний - перевищення)
  const getColorClass = (percent) => {
    if (percent > 120) return "text-red-600 font-semibold";
    if (percent > 100) return "text-orange-600";
    if (percent >= 80) return "text-green-600";
    return "text-gray-600";
  };
  
  const getBgColorClass = (percent) => {
    if (percent > 120) return "bg-red-50 border-red-300";
    if (percent > 100) return "bg-orange-50 border-orange-300";
    if (percent >= 80) return "bg-green-50 border-green-300";
    return "bg-gray-50 border-gray-300";
  };
  
  summaryEl.innerHTML = `
    <div class="${getBgColorClass(caloriesPercent)} border-2 rounded-lg p-3 mb-2">
      <div class="flex justify-between items-center mb-1">
        <span class="font-semibold text-sm">Калорії</span>
        <span class="${getColorClass(caloriesPercent)} font-semibold">
          ${Math.round(plate.calories)} / ${state.dailyNorm.calories} ккал
        </span>
      </div>
      ${caloriesLeft > 0 
        ? `<div class="text-xs text-green-600">Залишок: ${Math.round(caloriesLeft)} ккал</div>`
        : `<div class="text-xs text-red-600 font-semibold">⚠ Перевищення: +${caloriesExcess} ккал</div>`
      }
    </div>
    <div class="${getBgColorClass(proteinPercent)} border-2 rounded-lg p-3 mb-2">
      <div class="flex justify-between items-center mb-1">
        <span class="font-semibold text-sm">Білки</span>
        <span class="${getColorClass(proteinPercent)} font-semibold">
          ${plate.protein.toFixed(1)} / ${state.dailyNorm.protein} г
        </span>
      </div>
      ${proteinLeft > 0 
        ? `<div class="text-xs text-green-600">Залишок: ${proteinLeft.toFixed(1)} г</div>`
        : `<div class="text-xs text-red-600 font-semibold">⚠ Перевищення: +${proteinExcess} г</div>`
      }
    </div>
    <div class="${getBgColorClass(fatPercent)} border-2 rounded-lg p-3 mb-2">
      <div class="flex justify-between items-center mb-1">
        <span class="font-semibold text-sm">Жири</span>
        <span class="${getColorClass(fatPercent)} font-semibold">
          ${plate.fat.toFixed(1)} / ${state.dailyNorm.fat} г
        </span>
      </div>
      ${fatLeft > 0 
        ? `<div class="text-xs text-green-600">Залишок: ${fatLeft.toFixed(1)} г</div>`
        : `<div class="text-xs text-red-600 font-semibold">⚠ Перевищення: +${fatExcess} г</div>`
      }
    </div>
    <div class="${getBgColorClass(carbsPercent)} border-2 rounded-lg p-3">
      <div class="flex justify-between items-center mb-1">
        <span class="font-semibold text-sm">Вуглеводи</span>
        <span class="${getColorClass(carbsPercent)} font-semibold">
          ${plate.carbs.toFixed(1)} / ${state.dailyNorm.carbs} г
        </span>
      </div>
      ${carbsLeft > 0 
        ? `<div class="text-xs text-green-600">Залишок: ${carbsLeft.toFixed(1)} г</div>`
        : `<div class="text-xs text-red-600 font-semibold">⚠ Перевищення: +${carbsExcess} г</div>`
      }
    </div>
  `;
}

// Отримує ключ плану в форматі plan_YYYY-MM-DD (з урахуванням userId)
function getPlanKey(date) {
  const dateStr = formatDateToYYYYMMDD(date);
  const prefix = getStoragePrefix();
  return `${prefix}plan_${dateStr}`;
}

// Синхронізація плану на хмару
function syncPlanToCloud(userId, key, data) {
  if (!userId) return;
  const cloudPrefix = `cloud_user_${userId}_`;
  const localPrefix = `user_${userId}_`;
  if (key.startsWith(localPrefix)) {
    const cloudKey = key.replace(localPrefix, cloudPrefix);
    localStorage.setItem(cloudKey, data);
    updateSyncIndicator(true);
  }
}

function saveToPlan(food, portion, mealType, dateKey) {
  // Зберігаємо продукт у план
  const storageKey = getPlanKey(dateKey);
  
  // Завантажуємо план або створюємо нову структуру
  let planData = null;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      planData = JSON.parse(stored);
    }
  } catch (e) {
    console.error("Failed to parse plan data from localStorage:", e);
  }
  if (!planData) {
    planData = {
      breakfast: [],
      lunch: [],
      dinner: [],
      afternoon_snack: [],
      evening_snack: [],
      totals: { protein: 0, fat: 0, carbs: 0, calories: 0, fiber: 0 }
    };
  }
  
  // Додаємо продукт до відповідного прийому їжі
  planData[mealType].push({
    food: food.name,
    portion: portion
  });
  
  // Оновлюємо підсумок плану
  const factor = portion / 100;
  planData.totals.protein += food.protein * factor;
  planData.totals.fat += food.fat * factor;
  planData.totals.carbs += food.carbs * factor;
  planData.totals.calories += (food.protein * 4 + food.carbs * 4 + food.fat * 9) * factor;
  
  // Оцінка клітковини
  const mealFiber = food.fiber !== undefined ? food.fiber : estimateFiberByCategory(food);
  planData.totals.fiber += mealFiber * factor;
  
  // Зберігаємо оновлені дані
  const planDataStr = JSON.stringify(planData);
  localStorage.setItem(storageKey, planDataStr);
  
  // Синхронізуємо на хмару, якщо користувач авторизований
  if (currentUserId) {
    syncPlanToCloud(currentUserId, storageKey, planDataStr);
  }
}

function generateSuggestedPlan(dateKey) {
  // Розподіл калорій по прийомах їжі
  const mealDistribution = {
    breakfast: 0.25,      // 25% - сніданок
    lunch: 0.35,          // 35% - обід
    dinner: 0.25,         // 25% - вечеря
    afternoon_snack: 0.10, // 10% - полуденок
    evening_snack: 0.05   // 5% - передвечерок
  };
  
  // Розподіл БЖВ по прийомах (приблизно пропорційно калоріям)
  const targetCalories = state.dailyNorm.calories;
  const targetProtein = state.dailyNorm.protein;
  const targetFat = state.dailyNorm.fat;
  const targetCarbs = state.dailyNorm.carbs;
  
  // Створюємо план
  const plan = {
    breakfast: [],
    lunch: [],
    dinner: [],
    afternoon_snack: [],
    evening_snack: [],
    totals: { protein: 0, fat: 0, carbs: 0, calories: 0, fiber: 0 }
  };
  
  // Функція для вибору продукту, який допомагає досягти ціль
  function findFoodForGoal(neededProtein, neededFat, neededCarbs, neededCalories, excludeFoods = []) {
    let bestFood = null;
    let bestScore = Infinity;
    
    for (const food of foods) {
      if (excludeFoods.includes(food.name)) continue;
      
      // Розраховуємо, яка порція потрібна для досягнення цілі
      const caloriesPer100 = food.protein * 4 + food.carbs * 4 + food.fat * 9;
      if (caloriesPer100 === 0) continue;
      
      // Орієнтуємося на калорії
      const portion = Math.min(300, Math.max(50, (neededCalories / caloriesPer100) * 100));
      const factor = portion / 100;
      
      const foodProtein = food.protein * factor;
      const foodFat = food.fat * factor;
      const foodCarbs = food.carbs * factor;
      const foodCalories = caloriesPer100 * factor;
      
      // Оцінюємо, наскільки продукт відповідає цілі
      const proteinDiff = Math.abs(foodProtein - neededProtein);
      const fatDiff = Math.abs(foodFat - neededFat);
      const carbsDiff = Math.abs(foodCarbs - neededCarbs);
      const caloriesDiff = Math.abs(foodCalories - neededCalories);
      
      // Комплексна оцінка (ваги можна налаштувати)
      const score = proteinDiff * 2 + fatDiff * 1.5 + carbsDiff * 1.5 + caloriesDiff * 0.5;
      
      if (score < bestScore) {
        bestScore = score;
        bestFood = { food, portion: Math.round(portion) };
      }
    }
    
    return bestFood;
  }
  
  // Генеруємо продукти для кожного прийому їжі
  const mealTypes = ['breakfast', 'lunch', 'dinner', 'afternoon_snack', 'evening_snack'];
  const usedFoods = [];
  
  mealTypes.forEach(mealType => {
    const mealCalories = targetCalories * mealDistribution[mealType];
    const mealProtein = targetProtein * mealDistribution[mealType];
    const mealFat = targetFat * mealDistribution[mealType];
    const mealCarbs = targetCarbs * mealDistribution[mealType];
    
    // Для кожного прийому їжі додаємо 2-3 продукти
    const productsCount = mealType.includes('snack') ? 1 : 2;
    
    for (let i = 0; i < productsCount; i++) {
      const portionOfGoal = 1 / productsCount;
      const neededProtein = mealProtein * portionOfGoal;
      const neededFat = mealFat * portionOfGoal;
      const neededCarbs = mealCarbs * portionOfGoal;
      const neededCalories = mealCalories * portionOfGoal;
      
      const selected = findFoodForGoal(neededProtein, neededFat, neededCarbs, neededCalories, usedFoods);
      
      if (selected) {
        plan[mealType].push({
          food: selected.food.name,
          portion: selected.portion
        });
        
        usedFoods.push(selected.food.name);
        
        // Оновлюємо totals
        const factor = selected.portion / 100;
        plan.totals.protein += selected.food.protein * factor;
        plan.totals.fat += selected.food.fat * factor;
        plan.totals.carbs += selected.food.carbs * factor;
        plan.totals.calories += (selected.food.protein * 4 + selected.food.carbs * 4 + selected.food.fat * 9) * factor;
        
        const mealFiber = selected.food.fiber !== undefined ? selected.food.fiber : estimateFiberByCategory(selected.food);
        plan.totals.fiber += mealFiber * factor;
      }
    }
  });
  
  // Зберігаємо план
  const storageKey = getPlanKey(dateKey);
  localStorage.setItem(storageKey, JSON.stringify(plan));
  
  return plan;
}

function initRation() {
  const dateInput = document.getElementById("rationDateSelect");
  const viewModeBtn = document.getElementById("rationViewMode");
  const planModeBtn = document.getElementById("rationPlanMode");
  const planForm = document.getElementById("rationPlanForm");
  const dateLabel = document.getElementById("rationDateLabel");
  const planAddBtn = document.getElementById("rationPlanAddBtn");
  const planFoodSelect = document.getElementById("rationPlanFood");
  const planMealTypeSelect = document.getElementById("rationPlanMealType");
  const planPortionInput = document.getElementById("rationPlanPortion");
  
  let isPlanMode = false;
  
  // Функція оновлення режиму
  function updateRationMode() {
    if (!dateInput) return;
    
    const selectedDate = dateInput.value;
    const today = formatDateToYYYYMMDD(new Date());
    const selectedDateObj = new Date(selectedDate);
    const todayObj = new Date(today);
    
    // Визначаємо, чи вибрана майбутня дата
    const isFutureDate = selectedDateObj > todayObj;
    
    if (isFutureDate) {
      // Майбутня дата - автоматично переключаємо на режим планування
      if (!isPlanMode) {
        switchToPlanMode();
      }
      dateInput.max = null; // Дозволяємо вибирати будь-яку майбутню дату
    } else {
      // Минула/поточна дата - режим перегляду
      if (isPlanMode) {
        switchToViewMode();
      }
      dateInput.max = today; // Обмежуємо вибір до сьогодні
    }
    
    renderRation();
  }
  
  function switchToViewMode() {
    isPlanMode = false;
    if (viewModeBtn) viewModeBtn.className = "flex-1 py-2 px-4 rounded-lg bg-indigo-600 text-white text-sm font-medium";
    if (planModeBtn) planModeBtn.className = "flex-1 py-2 px-4 rounded-lg bg-gray-200 text-gray-700 text-sm font-medium";
    if (planForm) planForm.classList.add("hidden");
    if (dateLabel) dateLabel.textContent = "Вибрати дату:";
  }
  
  function switchToPlanMode() {
    isPlanMode = true;
    if (viewModeBtn) viewModeBtn.className = "flex-1 py-2 px-4 rounded-lg bg-gray-200 text-gray-700 text-sm font-medium";
    if (planModeBtn) planModeBtn.className = "flex-1 py-2 px-4 rounded-lg bg-indigo-600 text-white text-sm font-medium";
    if (planForm) planForm.classList.remove("hidden");
    if (dateLabel) dateLabel.textContent = "План на дату:";
    
    // Заповнюємо список продуктів
    if (planFoodSelect) {
      planFoodSelect.innerHTML = '<option value="">Оберіть продукт</option>';
      foods.forEach((food, index) => {
        const option = document.createElement("option");
        option.value = index;
        option.textContent = food.name;
        planFoodSelect.appendChild(option);
      });
    }
  }
  
  if (dateInput) {
    const today = formatDateToYYYYMMDD(new Date());
    dateInput.value = today;
    
    // Обробник зміни дати
    dateInput.addEventListener("change", () => {
      updateRationMode();
    });
  }
  
  // Обробники перемикачів режимів
  if (viewModeBtn) {
    viewModeBtn.addEventListener("click", () => {
      if (dateInput) {
        const selectedDate = dateInput.value;
        const today = formatDateToYYYYMMDD(new Date());
        const selectedDateObj = new Date(selectedDate);
        const todayObj = new Date(today);
        
        if (selectedDateObj > todayObj) {
          // Якщо вибрана майбутня дата, встановлюємо сьогодні
          dateInput.value = today;
        }
      }
      switchToViewMode();
      renderRation();
    });
  }
  
  if (planModeBtn) {
    planModeBtn.addEventListener("click", () => {
      if (dateInput) {
        const selectedDate = dateInput.value;
        const today = formatDateToYYYYMMDD(new Date());
        const selectedDateObj = new Date(selectedDate);
        const todayObj = new Date(today);
        
        if (selectedDateObj <= todayObj) {
          // Якщо вибрана минула/поточна дата, встановлюємо завтра
          const tomorrow = new Date(todayObj);
          tomorrow.setDate(tomorrow.getDate() + 1);
          dateInput.value = formatDateToYYYYMMDD(tomorrow);
        }
        dateInput.max = null; // Дозволяємо вибирати майбутні дати
      }
      switchToPlanMode();
      renderRation();
    });
  }
  
  // Обробник додавання до плану
  if (planAddBtn && planFoodSelect && planMealTypeSelect && planPortionInput) {
    planAddBtn.addEventListener("click", () => {
      const foodIndex = planFoodSelect.value;
      const mealType = planMealTypeSelect.value;
      const portion = Number(planPortionInput.value) || 100;
      
      if (!foodIndex || !mealType || !dateInput?.value) {
        alert("Заповни всі поля, будь ласка 😊");
        return;
      }
      
      const food = foods[foodIndex];
      if (!food) return;
      
      saveToPlan(food, portion, mealType, dateInput.value);
      
      // Очищаємо форму
      planFoodSelect.value = "";
      planPortionInput.value = "100";
      
      renderRation();
    });
  }
  
  // Обробник кнопки "Використати план"
  const usePlanBtn = document.getElementById("usePlanBtn");
  if (usePlanBtn) {
    usePlanBtn.addEventListener("click", () => {
      usePlanForToday();
    });
  }
  
  // Обробник кнопки "Запропонувати план дня"
  const suggestPlanBtn = document.getElementById("suggestPlanBtn");
  if (suggestPlanBtn) {
    suggestPlanBtn.addEventListener("click", () => {
      const dateInput = document.getElementById("rationDateSelect");
      if (!dateInput) return;
      
      const selectedDate = dateInput.value || formatDateToYYYYMMDD(new Date());
      
      // Генеруємо план
      const plan = generateSuggestedPlan(selectedDate);
      
      // Оновлюємо відображення
      renderRation(selectedDate);
      
      // Показуємо повідомлення
      alert(`✅ План дня згенеровано!\n\nКалорії: ${Math.round(plan.totals.calories)} ккал\nБілки: ${plan.totals.protein.toFixed(1)} г\nЖири: ${plan.totals.fat.toFixed(1)} г\nВуглеводи: ${plan.totals.carbs.toFixed(1)} г\n\nЦе рекомендація - ви можете редагувати план.`);
    });
  }
  
  // Початкове відображення
  updateRationMode();
  renderRation();
}

/* ============================================================================
   ⚙️ PERSONALIZATION - Персоналізація (цілі, норми)
   ============================================================================ */

function applyGoalToCalories(baseCalories) {
  const goalMultipliers = {
    'maintain': 1.0,    // Підтримка ваги: стандартні норми
    'lose': 0.8,        // Зниження ваги: -20% (дефіцит ~500 ккал)
    'gain': 1.2,        // Набір маси: +20% (надлишок ~500 ккал)
    'recover': 1.15     // Відновлення: +15% (надлишок ~300 ккал)
  };

  const multiplier = goalMultipliers[state.goal] || 1.0;
  return Math.round(baseCalories * multiplier);
}

function initPersonalization() {
  // Ініціалізація перемикача мови
  const languageSelect = document.getElementById('languageSelect');
  if (languageSelect) {
    languageSelect.value = currentLanguage;
    languageSelect.addEventListener('change', (e) => {
      setLanguage(e.target.value);
    });
  }
  
  const calcNormsBtn = document.getElementById("calcNorms");
  const userGoalSelect = document.getElementById("userGoal");
  
  if (!calcNormsBtn) return;

  // Обробник зміни мети
  if (userGoalSelect) {
    userGoalSelect.addEventListener("change", () => {
      const oldGoal = state.goal;
      state.goal = userGoalSelect.value;
      // Якщо норми вже розраховані, перерахувати з новою метою
      if (state.dailyNorm.calories !== 2000) {
        // Отримуємо базову калорійність (без урахування старої мети)
        const goalMultipliers = {
          'maintain': 1.0,
          'lose': 0.8,
          'gain': 1.2,
          'recover': 1.15
        };
        const oldMultiplier = goalMultipliers[oldGoal] || 1.0;
        const baseCalories = Math.round(state.dailyNorm.calories / oldMultiplier);
        
        state.dailyNorm.calories = applyGoalToCalories(baseCalories);
        state.dailyNorm.protein = Math.round(state.dailyNorm.calories * 0.25 / 4);
        state.dailyNorm.fat = Math.round(state.dailyNorm.calories * 0.25 / 9);
        state.dailyNorm.carbs = Math.round(state.dailyNorm.calories * 0.5 / 4);
        updateUI();
      }
    });
  }

  calcNormsBtn.addEventListener("click", () => {
    const age = +document.getElementById("userAge").value;
    const gender = document.getElementById("userGender").value;
    const activity = +document.getElementById("userActivity").value;
    const goal = userGoalSelect ? userGoalSelect.value : 'maintain';

    if (!age) {
      alert("Будь ласка, введіть ваш вік");
      return;
    }

    state.goal = goal;

    const bmr =
      gender === "male"
        ? 1600 - age * 5
        : 1400 - age * 4;

    const baseCalories = Math.round(bmr * activity);
    const calories = applyGoalToCalories(baseCalories);

    state.dailyNorm.calories = calories;
    state.dailyNorm.protein = Math.round(calories * 0.25 / 4);
    state.dailyNorm.fat = Math.round(calories * 0.25 / 9);
    state.dailyNorm.carbs = Math.round(calories * 0.5 / 4);

    // Оновлюємо UI (включає оновлення норм, прогрес-барів, аналізу та рекомендацій)
    updateUI();

    // Показуємо фідбек з новими нормами
    if (personalizationFeedbackEl && personalizationNormsEl) {
      personalizationNormsEl.textContent = 
        `Калорії: ${calories} ккал | Білки: ${state.dailyNorm.protein} г | Жири: ${state.dailyNorm.fat} г | Вуглеводи: ${state.dailyNorm.carbs} г`;
      personalizationFeedbackEl.classList.remove("hidden");
      
      // Ховаємо через 5 секунд
      setTimeout(() => {
        if (personalizationFeedbackEl) {
          personalizationFeedbackEl.classList.add("hidden");
        }
      }, 5000);
    }
    
    // Прокручуємо до головного екрану, щоб користувач побачив оновлені норми
    const homeBtn = document.querySelector('button[data-nav="home"]');
    if (homeBtn) {
      homeBtn.click();
      // Невелика затримка для плавного переходу
      setTimeout(() => {
        const dailyNormsContainer = document.getElementById("dailyNormsContainer");
        if (dailyNormsContainer) {
          dailyNormsContainer.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 100);
    }
  });
}

/* ============================================================================
   📅 DAY PLANNING - Планування днів
   ============================================================================ */

function getDayKey(date) {
  return `day_${date}`;
}

// Форматує дату в формат YYYY-MM-DD
function formatDateToYYYYMMDD(date) {
  if (typeof date === 'string') {
    // Якщо це вже YYYY-MM-DD формат
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return date;
    }
    // Якщо це Date object в рядку, парсимо
    date = new Date(date);
  }
  const d = date instanceof Date ? date : new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Отримує префікс для ключів localStorage (з userId або без)
function getStoragePrefix() {
  return currentUserId ? `user_${currentUserId}_` : '';
}

// Отримує префікс для хмарних даних
function getCloudPrefix() {
  return currentUserId ? `cloud_user_${currentUserId}_` : '';
}

// Синхронізація даних з хмари (імітація - в реальному додатку буде API)
function syncDataFromCloud(userId) {
  if (!userId) return;
  
  // Імітація завантаження з хмари
  // В реальному додатку тут буде fetch до API
  const cloudPrefix = `cloud_user_${userId}_`;
  const localPrefix = `user_${userId}_`;
  
  // Перевіряємо всі ключі з хмари
  const keysToSync = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(cloudPrefix)) {
      keysToSync.push(key);
    }
  }
  
  // Синхронізуємо дані
  keysToSync.forEach(cloudKey => {
    const localKey = cloudKey.replace(cloudPrefix, localPrefix);
    const cloudData = localStorage.getItem(cloudKey);
    if (cloudData) {
      // Оновлюємо локальні дані з хмари
      localStorage.setItem(localKey, cloudData);
    }
  });
  
  updateSyncIndicator(true);
}

// Синхронізація даних на хмару (імітація - в реальному додатку буде API)
function syncDataToCloud(userId, key, data) {
  if (!userId) return;
  
  // Імітація відправки на хмару
  // В реальному додатку тут буде fetch до API
  const cloudPrefix = `cloud_user_${userId}_`;
  const localPrefix = `user_${userId}_`;
  
  if (key.startsWith(localPrefix)) {
    const cloudKey = key.replace(localPrefix, cloudPrefix);
    localStorage.setItem(cloudKey, data);
    updateSyncIndicator(true);
  }
}

// Оновлює індикатор синхронізації
function updateSyncIndicator(synced) {
  const syncIndicator = document.getElementById('syncIndicator');
  if (syncIndicator) {
    if (synced && currentUserId) {
      syncIndicator.textContent = 'Дані синхронізовано';
      syncIndicator.className = 'mt-1 text-xs text-green-600';
      syncIndicator.classList.remove('hidden');
    } else {
      syncIndicator.classList.add('hidden');
    }
  }
}

// Отримує ключ дня в форматі day_YYYY-MM-DD (з урахуванням userId)
function getDayKeyYYYYMMDD(date) {
  const dateStr = formatDateToYYYYMMDD(date);
  const prefix = getStoragePrefix();
  return `${prefix}day_${dateStr}`;
}

// Створює єдину модель "День"
function createDayModel(date) {
  const dateStr = formatDateToYYYYMMDD(date);
  return {
    date: dateStr,
    breakfast: [],
    lunch: [],
    dinner: [],
    afternoon_snack: [],  // перекус/полуденок
    evening_snack: [],    // передвечерок
    totals: {
      calories: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
      fiber: 0
    }
  };
}

// Нормалізує один запис продукту до правильної структури
function normalizeMealEntry(meal, mealType) {
  // Якщо запис вже має правильну структуру, повертаємо його
  if (meal.id && meal.name && meal.calories !== undefined && 
      meal.protein !== undefined && meal.fat !== undefined && meal.carbs !== undefined) {
    return meal;
  }
  
  // Спроба нормалізувати старий запис
  const normalized = {
    id: meal.id || `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    name: meal.name || meal.food || 'Невідомий продукт',
    portion: meal.portion || 100,
    calories: meal.calories || 0,
    protein: meal.protein || 0,
    fat: meal.fat || 0,
    carbs: meal.carbs || 0,
    fiber: meal.fiber || 0,
    mealType: meal.mealType || mealType || 'lunch',
    time: meal.time || new Date().toISOString()
  };
  
  // Якщо калорії = 0, спробувати перерахувати з нутрієнтів
  if (normalized.calories === 0 && (normalized.protein > 0 || normalized.fat > 0 || normalized.carbs > 0)) {
    normalized.calories = Math.round(normalized.protein * 4 + normalized.carbs * 4 + normalized.fat * 9);
  }
  
  // Якщо все ще 0, спробувати знайти продукт у базі та перерахувати
  if (normalized.calories === 0 || (normalized.protein === 0 && normalized.fat === 0 && normalized.carbs === 0)) {
    const food = foods.find(f => f.name === normalized.name);
    if (food) {
      const factor = normalized.portion / 100;
      normalized.protein = food.protein * factor;
      normalized.fat = food.fat * factor;
      normalized.carbs = food.carbs * factor;
      normalized.calories = Math.round(normalized.protein * 4 + normalized.carbs * 4 + normalized.fat * 9);
      normalized.fiber = (food.fiber !== undefined ? food.fiber : estimateFiberByCategory(food)) * factor;
    }
  }
  
  return normalized;
}

// Завантажує дані дня або повертає нову модель
// Додає нормалізацію старих даних для захисту від неповної структури
function loadDayData(dateKey) {
  const storageKey = getDayKeyYYYYMMDD(dateKey);
  const savedData = localStorage.getItem(storageKey);
  
  if (!savedData) {
    return createDayModel(dateKey);
  }
  
  try {
    let dayData;
    try {
      dayData = JSON.parse(savedData);
    } catch (parseError) {
      if (typeof warn === 'function') warn('[loadDayData] Помилка парсингу savedData:', parseError);
      return createDayModel(dateKey); // Безпечне значення за замовчуванням
    }
    
    // Якщо у збережених даних немає поля date, додаємо його
    if (!dayData.date) {
      dayData.date = formatDateToYYYYMMDD(dateKey);
    }
    
    // Нормалізуємо всі записи продуктів
    const mealTypes = ['breakfast', 'lunch', 'dinner', 'afternoon_snack', 'evening_snack'];
    let hasInvalidEntries = false;
    
    mealTypes.forEach(mealType => {
      if (dayData[mealType] && Array.isArray(dayData[mealType])) {
        dayData[mealType] = dayData[mealType]
          .map(meal => normalizeMealEntry(meal, mealType))
          .filter(meal => {
            // Видаляємо записи без id або name
            if (!meal.id || !meal.name) {
              hasInvalidEntries = true;
              return false;
            }
            return true;
          });
      }
    });
    
    // Якщо були невалідні записи, перераховуємо totals та зберігаємо
    if (hasInvalidEntries) {
      recalculateDayTotals(dayData);
      localStorage.setItem(storageKey, JSON.stringify(dayData));
    }
    
    return dayData;
  } catch (e) {
    // Помилка завантаження даних дня - повертаємо нову модель
    return createDayModel(dateKey);
  }
}

function renderDayMeals(meals) {
  const dayMealsList = document.getElementById("dayMeals");
  if (!dayMealsList) return;
  
  dayMealsList.innerHTML = "";

  if (!meals || meals.length === 0) {
    dayMealsList.innerHTML = "<li class='text-gray-500'>Немає даних</li>";
    return;
  }

  // ВАЖЛИВО: Використовуємо name (або food для зворотної сумісності)
  meals.forEach(m => {
    const mealName = m.name || m.food || 'Невідомий продукт';
    const portion = m.portion || 0;
    const li = document.createElement("li");
    li.textContent = `${mealName} — ${portion} г`;
    dayMealsList.appendChild(li);
  });
}

// ВАЖЛИВО: initDayPlanning() застаріла функція
// Використовується нова система з day_YYYY-MM-DD структурою
// Ця функція залишена для сумісності, але не використовує mealHistory
function initDayPlanning() {
  const planDateInput = document.getElementById("planDate");
  const saveDayBtn = document.getElementById("saveDay");
  const loadDayBtn = document.getElementById("loadDay");

  if (saveDayBtn) {
    saveDayBtn.addEventListener("click", () => {
      const date = planDateInput?.value;
      if (!date) return;

      // ВАЖЛИВО: Використовуємо нову структуру day_YYYY-MM-DD
      const dateKey = formatDateToYYYYMMDD(date);
      const today = formatDateToYYYYMMDD(new Date());
      const dayData = loadDayData(today);
      
      // Конвертуємо в старий формат для сумісності (якщо потрібно)
      const storageKey = getDayKeyYYYYMMDD(dateKey);
      localStorage.setItem(storageKey, JSON.stringify(dayData));
    });
  }

  if (loadDayBtn) {
    loadDayBtn.addEventListener("click", () => {
      const date = planDateInput?.value;
      if (!date) return;

      // ВАЖЛИВО: Використовуємо нову структуру day_YYYY-MM-DD
      const dateKey = formatDateToYYYYMMDD(date);
      const dayData = loadDayData(dateKey);
      
      if (!dayData) {
        renderDayMeals([]);
        return;
      }

      // Синхронізуємо state.plate через recalculateDayTotals
      recalculateDayTotals(dayData);
      updateUI();
      
      // Конвертуємо для renderDayMeals (якщо потрібно)
      const allMeals = [
        ...(dayData.breakfast || []),
        ...(dayData.lunch || []),
        ...(dayData.dinner || []),
        ...(dayData.afternoon_snack || []),
        ...(dayData.evening_snack || [])
      ];
      renderDayMeals(allMeals);
    });
  }
}

/* ============================================================================
   🥗 FOOD MANAGEMENT - Управління продуктами
   ============================================================================ */

function renderCustomFoodsList() {
  const customFoodsList = document.getElementById("customFoodsList");
  const noCustomFoods = document.getElementById("noCustomFoods");
  if (!customFoodsList || !noCustomFoods) return;

  let customFoods = [];
  try {
    const stored = localStorage.getItem("customFoods");
    if (stored) {
      customFoods = JSON.parse(stored) || [];
    }
  } catch (e) {
    console.error("Failed to parse customFoods from localStorage:", e);
    customFoods = [];
  }

  customFoodsList.innerHTML = "";

  if (customFoods.length === 0) {
    noCustomFoods.classList.remove("hidden");
    return;
  }

  noCustomFoods.classList.add("hidden");

  customFoods.forEach((food, index) => {
    const li = document.createElement("li");
    li.className = "bg-gray-50 rounded-lg p-3 flex items-center justify-between";
    
    li.innerHTML = `
      <div class="flex-1">
        <div class="font-medium text-sm">${food.name} ⭐</div>
        <div class="text-xs text-gray-600">
          ${food.category} | Б: ${food.protein}г, Ж: ${food.fat}г, В: ${food.carbs}г
          ${food.gi > 0 ? `| ГІ: ${food.gi}` : ''}
        </div>
      </div>
      <div class="flex gap-2">
        <button class="edit-custom-food-btn bg-yellow-500 text-white px-3 py-1 rounded text-xs"
          data-index="${index}">
          Редагувати
        </button>
        <button class="delete-custom-food-btn bg-red-500 text-white px-3 py-1 rounded text-xs"
          data-name="${food.name}">
          Видалити
        </button>
      </div>
    `;

    customFoodsList.appendChild(li);
  });

  // Додаємо обробники подій
  customFoodsList.querySelectorAll(".edit-custom-food-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const index = parseInt(e.target.dataset.index);
      editCustomFoodFromList(customFoods[index]);
    });
  });

  customFoodsList.querySelectorAll(".delete-custom-food-btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      const foodName = e.target.dataset.name;
      deleteCustomFood(foodName);
    });
  });
}

function editCustomFoodFromList(food) {
  // Заповнюємо форму
  document.getElementById("customName").value = food.name;
  document.getElementById("customCategory").value = food.category;
  document.getElementById("customProtein").value = food.protein;
  document.getElementById("customFat").value = food.fat;
  document.getElementById("customCarbs").value = food.carbs;
  document.getElementById("customGI").value = food.gi || 0;

  // Знаходимо індекс в масиві foods
  const index = foods.findIndex(f => f.name === food.name);
  editingFoodIndex = index !== -1 ? index : null;

  // Показуємо кнопку скасування
  const cancelBtn = document.getElementById("cancelEditFood");
  const addBtn = document.getElementById("addCustomFood");
  if (cancelBtn) cancelBtn.classList.remove("hidden");
  if (addBtn) addBtn.textContent = "Зберегти зміни";

  // Прокручуємо до форми
  document.getElementById("customName").scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("customName").focus();
}

function deleteCustomFood(foodName) {
  if (!confirm(`Видалити продукт "${foodName}"?`)) return;

  let customFoods = [];
  try {
    const stored = localStorage.getItem("customFoods");
    if (stored) {
      customFoods = JSON.parse(stored) || [];
    }
  } catch (e) {
    console.error("Failed to parse customFoods from localStorage:", e);
    customFoods = [];
  }
  customFoods = customFoods.filter(f => f.name !== foodName);
  localStorage.setItem("customFoods", JSON.stringify(customFoods));

  // Видаляємо з масиву foods
  const index = foods.findIndex(f => f.name === foodName);
  if (index !== -1) {
    foods.splice(index, 1);
  }

  // Оновлюємо UI
  updateFoodSelect();
  renderCustomFoodsList();
  
  // Скидаємо редагування, якщо видаляли редагуваний продукт
  if (editingFoodIndex !== null && foods[editingFoodIndex]?.name === foodName) {
    editingFoodIndex = null;
    resetCustomFoodForm();
  }
}

function initFoodManagement() {
  const deleteFoodBtn = document.getElementById("deleteFood");
  const editFoodBtn = document.getElementById("editFood");

  if (deleteFoodBtn) {
    deleteFoodBtn.addEventListener("click", () => {
      if (!foodSelect) return;
      
      const index = foodSelect.value;
      const food = foods[index];

      if (!food) return;

      // НЕ дозволяємо видаляти базові продукти
      let customFoods = [];
  try {
    const stored = localStorage.getItem("customFoods");
    if (stored) {
      customFoods = JSON.parse(stored) || [];
    }
  } catch (e) {
    console.error("Failed to parse customFoods from localStorage:", e);
    customFoods = [];
  }
      const customIndex = customFoods.findIndex(f => f.name === food.name);

      if (customIndex === -1) {
        alert("Цей продукт є базовим і не може бути видалений");
        return;
      }

      // Видаляємо
      customFoods.splice(customIndex, 1);
      localStorage.setItem("customFoods", JSON.stringify(customFoods));

      foods.splice(index, 1);
      updateFoodSelect();
      renderCustomFoodsList();
    });
  }

  if (editFoodBtn) {
    editFoodBtn.addEventListener("click", () => {
      if (!foodSelect) return;
      
      const index = foodSelect.value;
      const food = foods[index];

      if (!food) return;

      // Перевірка: тільки користувацькі
      let customFoods = [];
  try {
    const stored = localStorage.getItem("customFoods");
    if (stored) {
      customFoods = JSON.parse(stored) || [];
    }
  } catch (e) {
    console.error("Failed to parse customFoods from localStorage:", e);
    customFoods = [];
  }
      const isCustom = customFoods.find(f => f.name === food.name);

      if (!isCustom) {
        alert("Можна редагувати лише користувацькі продукти.");
        return;
      }

      // Переходимо в секцію Settings та заповнюємо форму
      editCustomFoodFromList(food);
      
      // Переключаємо на секцію Settings
      const settingsBtn = document.querySelector('button[data-nav="settings"]');
      if (settingsBtn) settingsBtn.click();
    });
  }
}

/* ============================================================================
   🔐 AUTH - Автентифікація користувачів
   ============================================================================ */

// Отримує поточного користувача з localStorage
function getCurrentUser() {
  const userStr = localStorage.getItem('currentUser');
  if (!userStr) return null;
  try {
    return JSON.parse(userStr);
  } catch (e) {
    if (typeof warn === 'function') warn('[getCurrentUser] Помилка парсингу userStr:', e);
    return null; // Безпечне значення за замовчуванням
  }
}

// Зберігає поточного користувача
function setCurrentUser(user) {
  if (user) {
    localStorage.setItem('currentUser', JSON.stringify(user));
    currentUserId = user.id;
    // Після входу синхронізуємо дані з хмари
    if (user.id) {
      syncDataFromCloud(user.id);
    }
  } else {
    localStorage.removeItem('currentUser');
    currentUserId = null;
    updateSyncIndicator(false);
  }
}

// Реєстрація нового користувача
function registerUser(email, password) {
  if (!email || !password) {
    return { success: false, error: 'Заповніть всі поля' };
  }
  
  if (password.length < 4) {
    return { success: false, error: 'Пароль має бути мінімум 4 символи' };
  }
  
  // Перевіряємо, чи існує користувач з таким email
  const usersStr = localStorage.getItem('users');
  let users = {};
  if (usersStr) {
    try {
      users = JSON.parse(usersStr);
    } catch (e) {
      if (typeof warn === 'function') warn('[registerUser] Помилка парсингу users з localStorage:', e);
      users = {}; // Безпечне значення за замовчуванням
    }
  }
  
  if (users[email]) {
    return { success: false, error: 'Користувач з таким email вже існує' };
  }
  
  // Створюємо нового користувача
  const userId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const user = {
    id: userId,
    email: email,
    settings: {}
  };
  
  // Зберігаємо користувача (в реальному додатку пароль би хешувався)
  users[email] = {
    id: userId,
    email: email,
    password: password // В реальному додатку - хеш паролю
  };
  
  localStorage.setItem('users', JSON.stringify(users));
  
  // Автоматично входимо після реєстрації
  setCurrentUser(user);
  
  return { success: true, user: user };
}

// Вхід користувача
function loginUser(email, password) {
  if (!email || !password) {
    return { success: false, error: 'Заповніть всі поля' };
  }
  
  const usersStr = localStorage.getItem('users');
  if (!usersStr) {
    return { success: false, error: 'Користувача з таким email не знайдено' };
  }
  
  let users = {};
  try {
    users = JSON.parse(usersStr);
  } catch (e) {
    if (typeof warn === 'function') warn('[loginUser] Помилка парсингу users з localStorage:', e);
    return { success: false, error: 'Помилка завантаження даних користувачів' };
  }
  
  const userData = users[email];
  
  if (!userData) {
    return { success: false, error: 'Користувача з таким email не знайдено' };
  }
  
  if (userData.password !== password) {
    return { success: false, error: 'Невірний пароль' };
  }
  
  const user = {
    id: userData.id,
    email: userData.email,
    settings: userData.settings || {}
  };
  
  setCurrentUser(user);
  
  return { success: true, user: user };
}

// Вихід користувача
function logoutUser() {
  setCurrentUser(null);
  updateSyncIndicator(false);
}

// Оновлює UI автентифікації
function updateAuthUI() {
  const user = getCurrentUser();
  const userIndicator = document.getElementById('userIndicator');
  const registerForm = document.getElementById('registerForm');
  const loginForm = document.getElementById('loginForm');
  const currentUserInfo = document.getElementById('currentUserInfo');
  const currentUserEmail = document.getElementById('currentUserEmail');
  const authError = document.getElementById('authError');
  
  if (userIndicator) {
    if (user) {
      userIndicator.textContent = `Вхід виконано: ${user.email}`;
      userIndicator.classList.remove('hidden');
      updateSyncIndicator(true);
    } else {
      userIndicator.textContent = 'Вхід не виконано';
      userIndicator.classList.remove('hidden');
      updateSyncIndicator(false);
    }
  }
  
  if (user) {
    // Користувач увійшов
    if (registerForm) registerForm.classList.add('hidden');
    if (loginForm) loginForm.classList.add('hidden');
    if (currentUserInfo) {
      currentUserInfo.classList.remove('hidden');
      if (currentUserEmail) currentUserEmail.textContent = user.email;
    }
  } else {
    // Користувач не увійшов
    if (registerForm) registerForm.classList.remove('hidden');
    if (loginForm) loginForm.classList.add('hidden');
    if (currentUserInfo) currentUserInfo.classList.add('hidden');
  }
  
  if (authError) {
    authError.classList.add('hidden');
  }
}

// Ініціалізація автентифікації
function initAuth() {
  const registerBtn = document.getElementById('registerBtn');
  const loginBtn = document.getElementById('loginBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const showLoginBtn = document.getElementById('showLoginBtn');
  const showRegisterBtn = document.getElementById('showRegisterBtn');
  const registerForm = document.getElementById('registerForm');
  const loginForm = document.getElementById('loginForm');
  
  // Перевіряємо поточного користувача при завантаженні
  const user = getCurrentUser();
  if (user) {
    currentUserId = user.id;
    // Синхронізуємо дані при завантаженні, якщо користувач авторизований
    syncDataFromCloud(user.id);
  } else {
    updateSyncIndicator(false);
  }
  updateAuthUI();
  
  // Реєстрація
  if (registerBtn) {
    registerBtn.addEventListener('click', () => {
      const email = document.getElementById('registerEmail')?.value.trim();
      const password = document.getElementById('registerPassword')?.value;
      const authError = document.getElementById('authError');
      const authErrorText = document.getElementById('authErrorText');
      
      const result = registerUser(email, password);
      
      if (result.success) {
        updateAuthUI();
        // Очищаємо поля
        if (document.getElementById('registerEmail')) document.getElementById('registerEmail').value = '';
        if (document.getElementById('registerPassword')) document.getElementById('registerPassword').value = '';
      } else {
        if (authError) authError.classList.remove('hidden');
        if (authErrorText) authErrorText.textContent = result.error;
      }
    });
  }
  
  // Вхід
  if (loginBtn) {
    loginBtn.addEventListener('click', () => {
      const email = document.getElementById('loginEmail')?.value.trim();
      const password = document.getElementById('loginPassword')?.value;
      const authError = document.getElementById('authError');
      const authErrorText = document.getElementById('authErrorText');
      
      const result = loginUser(email, password);
      
      if (result.success) {
        updateAuthUI();
        // Очищаємо поля
        if (document.getElementById('loginEmail')) document.getElementById('loginEmail').value = '';
        if (document.getElementById('loginPassword')) document.getElementById('loginPassword').value = '';
      } else {
        if (authError) authError.classList.remove('hidden');
        if (authErrorText) authErrorText.textContent = result.error;
      }
    });
  }
  
  // Вихід
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      logoutUser();
      updateAuthUI();
    });
  }
  
  // Перемикання між формами
  if (showLoginBtn) {
    showLoginBtn.addEventListener('click', () => {
      if (registerForm) registerForm.classList.add('hidden');
      if (loginForm) loginForm.classList.remove('hidden');
      const authError = document.getElementById('authError');
      if (authError) authError.classList.add('hidden');
    });
  }
  
  if (showRegisterBtn) {
    showRegisterBtn.addEventListener('click', () => {
      if (loginForm) loginForm.classList.add('hidden');
      if (registerForm) registerForm.classList.remove('hidden');
      const authError = document.getElementById('authError');
      if (authError) authError.classList.add('hidden');
    });
  }
}

/* ============================================================================
   🎨 THEME - Темна/світла тема
   ============================================================================ */
function initTheme() {
  // Завантажуємо збережену тему або використовуємо light за замовчуванням
  const savedTheme = localStorage.getItem('theme') || 'light';
  applyTheme(savedTheme);
}

function applyTheme(theme) {
  // Встановлюємо data-theme атрибут на document.documentElement
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  
  // Оновлюємо toggle, якщо він вже існує
  const themeToggle = document.getElementById('themeToggle');
  if (themeToggle) {
    themeToggle.checked = theme === 'dark';
  }
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  applyTheme(newTheme);
}

function initThemeToggle() {
  const themeToggle = document.getElementById('themeToggle');
  if (themeToggle) {
    // Встановлюємо початковий стан
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
    themeToggle.checked = currentTheme === 'dark';
    
    // Додаємо обробник подій
    themeToggle.addEventListener('change', () => {
      toggleTheme();
    });
  }
}

/* ============================================================================
   📖 ONBOARDING - Онбординг для нових користувачів
   ============================================================================ */

/**
 * Простий onboarding для першого запуску
 * Показується один раз перед основним онбордингом
 */
function initFirstLaunchOnboarding() {
  // Перевіряємо, чи це перший запуск
  try {
    const firstLaunch = localStorage.getItem('firstLaunch');
    
    // Якщо firstLaunch вже встановлено - пропускаємо
    if (firstLaunch === 'false') {
      return;
    }
    
    // Перевіряємо DOM
    if (typeof document === 'undefined' || !document) {
      return;
    }
    
    const firstLaunchOverlay = safeGet('firstLaunchOnboarding');
    const firstLaunchActionBtn = safeGet('firstLaunchActionBtn');
    
    if (!firstLaunchOverlay || !firstLaunchActionBtn) {
      if (typeof warn === 'function') {
        warn('[initFirstLaunchOnboarding] DOM елементи не знайдені');
      }
      return;
    }
    
    // Показуємо onboarding
    firstLaunchOverlay.classList.remove('hidden');
    
    // Обробник кнопки "Додати перший прийом їжі"
    firstLaunchActionBtn.addEventListener('click', function() {
      // Позначаємо, що перший запуск завершено
      try {
        localStorage.setItem('firstLaunch', 'false');
      } catch (e) {
        if (typeof warn === 'function') {
          warn('[initFirstLaunchOnboarding] Помилка збереження firstLaunch:', e);
        }
      }
      
      // Ховаємо onboarding
      firstLaunchOverlay.classList.add('hidden');
      
      // Переходимо на вкладку "Їжа" та скролимо до форми
      if (typeof showSection === 'function') {
        showSection('food');
        
        // Невелика затримка для переходу, потім скрол до форми
        setTimeout(() => {
          const foodSection = document.querySelector('[data-section="food"]');
          if (foodSection) {
            foodSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 300);
      }
    });
    
    const isDevMode = (typeof window !== 'undefined' && window.DEV_MODE) || 
                      (typeof DEV_MODE !== 'undefined' && DEV_MODE) || 
                      false;
    
    if (isDevMode && typeof console !== 'undefined' && console.log) {
      console.log('[initFirstLaunchOnboarding] Перший запуск - показуємо простий onboarding');
    }
    
  } catch (error) {
    handleUIError('initFirstLaunchOnboarding', error);
    // Якщо помилка - не показуємо onboarding, щоб не блокувати додаток
  }
}

/* ============================================================================
   📖 ONBOARDING - Основний онбординг для нових користувачів
   ============================================================================ */
const onboardingSteps = [
  {
    title: "Ласкаво просимо до NutriSim 🎉",
    text: "Це твій персональний помічник для відстеження харчування. Тут ти можеш додавати продукти, аналізувати раціон і планувати прийоми їжі.",
    target: null,
    position: 'center'
  },
  {
    title: "Вкладка 'Їжа' 🍎",
    text: "Тут ти додаєш продукти до свого раціону. Оберіть продукт, вкажи порцію та тип прийому їжі (сніданок, обід, вечеря), потім натисни 'Зʼїсти'.",
    target: 'button[data-nav="food"]',
    position: 'bottom'
  },
  {
    title: "Вкладка 'Аналіз' 📊",
    text: "Тут ти бачиш прогрес по калоріях та БЖВ, а також отримуєш рекомендації щодо покращення раціону.",
    target: 'button[data-nav="analysis"]',
    position: 'bottom'
  },
  {
    title: "Вкладка 'Раціон' 📋",
    text: "Тут зберігається історія твого харчування по днях. Ти можеш планувати майбутні прийоми їжі та порівнювати план з фактом.",
    target: 'button[data-nav="ration"]',
    position: 'bottom'
  },
  {
    title: "Вкладка 'Налаштування' ⚙️",
    text: "Тут ти налаштовуєш мову інтерфейсу, тему (світла/темна) та персональні параметри для розрахунку норм.",
    target: 'button[data-nav="settings"]',
    position: 'bottom'
  }
];

let currentOnboardingStep = 0;
let onboardingOverlay = null;
let onboardingTooltip = null;
let onboardingTitle = null;
let onboardingText = null;
let onboardingStepEl = null;
let onboardingNextBtn = null;
let onboardingSkipBtn = null;

function initOnboarding() {
  // Перевіряємо, чи вже пройдено онбординг
  if (localStorage.getItem('onboardingCompleted') === 'true') {
    return;
  }
  
  // Перевіряємо, чи це перший запуск - якщо так, показуємо простий onboarding
  // Основний onboarding буде показано після першого запуску (опціонально)
  const firstLaunch = localStorage.getItem('firstLaunch');
  if (firstLaunch !== 'false') {
    // Якщо це перший запуск - основний onboarding не показуємо
    // (простий onboarding вже показано в initFirstLaunchOnboarding)
    return;
  }
  
  // Ініціалізуємо DOM елементи
  onboardingOverlay = document.getElementById('onboardingOverlay');
  onboardingTooltip = document.getElementById('onboardingTooltip');
  onboardingTitle = document.getElementById('onboardingTitle');
  onboardingText = document.getElementById('onboardingText');
  onboardingStepEl = document.querySelector('#onboardingStep');
  onboardingNextBtn = document.getElementById('onboardingNext');
  onboardingSkipBtn = document.getElementById('onboardingSkip');
  
  if (!onboardingOverlay || !onboardingTooltip) {
    return;
  }
  
  // Додаємо обробники подій
  if (onboardingNextBtn) {
    onboardingNextBtn.addEventListener('click', handleOnboardingNext);
  }
  
  if (onboardingSkipBtn) {
    onboardingSkipBtn.addEventListener('click', handleOnboardingSkip);
  }
  
  // Запускаємо онбординг
  setTimeout(() => {
    showOnboardingStep(0);
  }, 500); // Невелика затримка для завантаження UI
}

function showOnboardingStep(stepIndex) {
  if (stepIndex >= onboardingSteps.length) {
    completeOnboarding();
    return;
  }
  
  currentOnboardingStep = stepIndex;
  const step = onboardingSteps[stepIndex];
  
  // Оновлюємо текст
  if (onboardingTitle) onboardingTitle.textContent = step.title;
  if (onboardingText) onboardingText.textContent = step.text;
  if (onboardingStepEl) onboardingStepEl.textContent = stepIndex + 1;
  
  // Прибираємо highlight з попереднього елемента
  document.querySelectorAll('.onboarding-highlight').forEach(el => {
    el.classList.remove('onboarding-highlight');
  });
  
  // Показуємо overlay
  if (onboardingOverlay) {
    onboardingOverlay.classList.remove('hidden');
  }
  
  // Якщо є цільовий елемент, виділяємо його
  if (step.target) {
    const targetElement = document.querySelector(step.target);
    if (targetElement) {
      targetElement.classList.add('onboarding-highlight');
      
      // Позиціонуємо tooltip
      positionTooltip(targetElement, step.position);
      
      // Переходимо на потрібну вкладку, якщо це кнопка навігації
      if (step.target.includes('[data-nav=') && showSection) {
        const navName = targetElement.getAttribute('data-nav');
        if (navName) {
          showSection(navName);
        }
      }
    } else {
      // Елемент не знайдено, центруємо tooltip
      positionTooltip(null, 'center');
    }
  } else {
    // Немає цільового елемента, центруємо tooltip
    positionTooltip(null, 'center');
  }
}

function positionTooltip(targetElement, position) {
  if (!onboardingTooltip) return;
  
  if (!targetElement || position === 'center') {
    // Центруємо tooltip
    onboardingTooltip.style.top = '50%';
    onboardingTooltip.style.left = '50%';
    onboardingTooltip.style.transform = 'translate(-50%, -50%)';
    return;
  }
  
  // Отримуємо позицію цільового елемента
  const rect = targetElement.getBoundingClientRect();
  const tooltipRect = onboardingTooltip.getBoundingClientRect();
  
  let top, left;
  
  if (position === 'bottom') {
    top = rect.bottom + 16;
    left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
    
    // Перевіряємо, чи не виходить за межі екрана
    if (left < 16) left = 16;
    if (left + tooltipRect.width > window.innerWidth - 16) {
      left = window.innerWidth - tooltipRect.width - 16;
    }
    
    // Перевіряємо, чи не виходить за нижню межу
    if (top + tooltipRect.height > window.innerHeight - 16) {
      top = rect.top - tooltipRect.height - 16;
    }
  } else if (position === 'top') {
    top = rect.top - tooltipRect.height - 16;
    left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
    
    if (left < 16) left = 16;
    if (left + tooltipRect.width > window.innerWidth - 16) {
      left = window.innerWidth - tooltipRect.width - 16;
    }
    
    if (top < 16) {
      top = rect.bottom + 16;
    }
  } else {
    // За замовчуванням - справа
    top = rect.top + (rect.height / 2) - (tooltipRect.height / 2);
    left = rect.right + 16;
    
    if (left + tooltipRect.width > window.innerWidth - 16) {
      left = rect.left - tooltipRect.width - 16;
    }
    
    if (top < 16) top = 16;
    if (top + tooltipRect.height > window.innerHeight - 16) {
      top = window.innerHeight - tooltipRect.height - 16;
    }
  }
  
  onboardingTooltip.style.top = `${top}px`;
  onboardingTooltip.style.left = `${left}px`;
  onboardingTooltip.style.transform = 'none';
}

function handleOnboardingNext() {
  showOnboardingStep(currentOnboardingStep + 1);
}

function handleOnboardingSkip() {
  completeOnboarding();
}

function completeOnboarding() {
  // Зберігаємо, що онбординг завершено
  localStorage.setItem('onboardingCompleted', 'true');
  
  // Прибираємо highlight
  document.querySelectorAll('.onboarding-highlight').forEach(el => {
    el.classList.remove('onboarding-highlight');
  });
  
  // Ховаємо overlay
  if (onboardingOverlay) {
    onboardingOverlay.classList.add('hidden');
  }
}

/* ============================================================================
   🚀 DOMContentLoaded - Головна точка входу (ініціалізація додатку)
   Правильний порядок:
   0. Завантаження теми (ПЕРШИМ)
   1. DOM готовий
   2. Ініціалізація елементів
   3. Логіка
   4. Навігація (з стабільною точкою старту)
   ============================ */

document.addEventListener("DOMContentLoaded", () => {
  // ГЛОБАЛЬНИЙ ЗАХИСТ: приложение ВСЕГДА стартует, даже при критических ошибках
  console.log("[INIT] Застосунок починає ініціалізацію...");
  
  // Перевірка критичних залежностей
  if (typeof document === 'undefined' || !document) {
    console.error("[INIT] КРИТИЧНА ПОМИЛКА: document недоступний. Застосунок не може стартувати.");
    return;
  }

  // ЗАХИСНИЙ БЛОК: кожен крок обгорнутий в окремий try/catch
  // Щоб помилка на одному кроці не зупиняла весь процес

  // ========================================
  // STEP 0: Тема, мова, автентифікація
  // ========================================
  try {
    console.log("[INIT] Крок 0: Тема, мова, автентифікація");
    
    // Завантаження теми (не критично якщо не вдалося)
    try {
      if (typeof initTheme === 'function') {
        initTheme();
      }
    } catch (e) {
      if (typeof warn === 'function') warn("[INIT] Крок 0.1: Помилка ініціалізації теми:", e);
    }
    
    // Завантаження мови (не критично якщо не вдалося)
    try {
      if (typeof loadLanguage === 'function') {
        loadLanguage();
      }
    } catch (e) {
      if (typeof warn === 'function') warn("[INIT] Крок 0.2: Помилка завантаження мови:", e);
    }
    
    // Ініціалізація автентифікації (не критично якщо не вдалося)
    try {
      if (typeof initAuth === 'function') {
        initAuth();
      }
    } catch (e) {
      if (typeof warn === 'function') warn("[INIT] Крок 0.3: Помилка ініціалізації автентифікації:", e);
    }
    
    console.log("[INIT] Крок 0: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 0: КРИТИЧНА ПОМИЛКА:", e);
  }

  // ========================================
  // STEP 0.5: Ініціалізація користувацького сценарію
  // ========================================
  try {
    console.log("[INIT] Крок 0.5: Ініціалізація користувацького сценарію");
    if (typeof initUserScenario === 'function') {
      try {
        initUserScenario();
      } catch (e) {
        if (typeof warn === 'function') warn("[INIT] Крок 0.5: Помилка ініціалізації сценарію:", e);
      }
    }
    console.log("[INIT] Крок 0.5: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 0.5: ПОМИЛКА ініціалізації сценарію:", e);
  }

  // ========================================
  // STEP 1: DOM елементи
  // ========================================
  try {
    console.log("[INIT] Крок 1: Ініціалізація DOM елементів");
    if (typeof initDOMElements === 'function') {
      initDOMElements();
    } else {
      if (typeof warn === 'function') warn("[INIT] Крок 1: initDOMElements не визначено");
    }
    console.log("[INIT] Крок 1: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 1: ПОМИЛКА ініціалізації DOM:", e);
    console.error("[INIT] Крок 1: Stack:", e.stack);
  }

  // ========================================
  // STEP 2: Перевірка нового дня (localStorage)
  // ========================================
  try {
    console.log("[INIT] Крок 2: Перевірка нового дня");
    
    // БЕЗПЕЧНА перевірка localStorage
    let canUseStorage = false;
    try {
      localStorage.setItem('__test__', 'test');
      localStorage.removeItem('__test__');
      canUseStorage = true;
    } catch (e) {
      if (typeof warn === 'function') warn("[INIT] Крок 2: localStorage недоступний (приватний режим?):", e);
      canUseStorage = false;
    }
    
    if (canUseStorage && typeof checkNewDay === 'function') {
      try {
        checkNewDay();
      } catch (e) {
        if (typeof warn === 'function') warn("[INIT] Крок 2: Помилка checkNewDay:", e);
      }
    }
    
    console.log("[INIT] Крок 2: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 2: ПОМИЛКА перевірки дня:", e);
  }

  // ========================================
  // STEP 3: Перерахунок тоталів дня
  // ========================================
  try {
    console.log("[INIT] Крок 3: Перерахунок тоталів дня");
    
    if (typeof formatDateToYYYYMMDD === 'function' && typeof loadDayData === 'function' && typeof recalculateDayTotals === 'function') {
      try {
        const today = formatDateToYYYYMMDD(new Date());
        const dayData = loadDayData(today);
        recalculateDayTotals(dayData);
      } catch (e) {
        if (typeof warn === 'function') warn("[INIT] Крок 3: Помилка перерахунку тоталів:", e);
        // Встановлюємо безпечні значення за замовчуванням
        if (state && state.plate) {
          state.plate = { protein: 0, fat: 0, carbs: 0, calories: 0, fiber: 0 };
        }
      }
    }
    
    console.log("[INIT] Крок 3: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 3: ПОМИЛКА перерахунку:", e);
  }

  // ========================================
  // STEP 4: Ініціалізація продуктів
  // ========================================
  try {
    console.log("[INIT] Крок 4: Ініціалізація продуктів");
    
    if (typeof initFoods === 'function') {
      try {
        initFoods();
      } catch (e) {
        if (typeof warn === 'function') warn("[INIT] Крок 4.1: Помилка initFoods:", e);
      }
    }
    
    if (typeof renderCustomFoodsList === 'function') {
      try {
        renderCustomFoodsList();
      } catch (e) {
        if (typeof warn === 'function') warn("[INIT] Крок 4.2: Помилка renderCustomFoodsList:", e);
      }
    }
    
    console.log("[INIT] Крок 4: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 4: ПОМИЛКА ініціалізації продуктів:", e);
  }

  // ========================================
  // STEP 5: Ініціалізація функціоналу
  // ========================================
  try {
    console.log("[INIT] Крок 5: Ініціалізація функціоналу");
    
    // Кожна функція ініціалізації обгорнута в окремий try/catch
    const initFunctions = [
      { name: 'initPredictionMode', fn: initPredictionMode },
      { name: 'initEatButton', fn: initEatButton },
      { name: 'initDrinkWaterButton', fn: initDrinkWaterButton },
      { name: 'initCustomFood', fn: initCustomFood },
      { name: 'initPersonalization', fn: initPersonalization },
      { name: 'initThemeToggle', fn: initThemeToggle },
      { name: 'initDayPlanning', fn: initDayPlanning },
      { name: 'initFoodManagement', fn: initFoodManagement },
      { name: 'initRation', fn: initRation }
    ];
    
    initFunctions.forEach(({ name, fn }) => {
      if (typeof fn === 'function') {
        try {
          fn();
        } catch (e) {
          if (typeof warn === 'function') warn(`[INIT] Крок 5: Помилка ${name}:`, e);
        }
      } else {
        if (typeof warn === 'function') warn(`[INIT] Крок 5: ${name} не визначено`);
      }
    });
    
    console.log("[INIT] Крок 5: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 5: ПОМИЛКА ініціалізації функціоналу:", e);
  }

  // ========================================
  // STEP 6: Ініціалізація charts (якщо доступно)
  // ========================================
  try {
    console.log("[INIT] Крок 6: Ініціалізація charts");
    
    if (typeof initCharts === 'function') {
      try {
        const updateChartsFn = initCharts();
        // Зберігаємо функцію оновлення charts (якщо потрібно)
        if (typeof updateChartsFn === 'function') {
          window.updateCharts = updateChartsFn;
        }
      } catch (e) {
        if (typeof warn === 'function') warn("[INIT] Крок 6: Помилка ініціалізації charts:", e);
      }
    } else {
      console.log("[INIT] Крок 6: initCharts не визначено (charts.js не підключений)");
    }
    
    console.log("[INIT] Крок 6: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 6: ПОМИЛКА ініціалізації charts:", e);
  }

  // ========================================
  // STEP 7: Навігація (КРИТИЧНО - має працювати завжди)
  // ========================================
  try {
    console.log("[INIT] Крок 7: Ініціалізація навігації");
    
    if (typeof initNavigation === 'function') {
      try {
        initNavigation();
        console.log("[INIT] Крок 7: Навігація успішно ініціалізована");
      } catch (e) {
        console.error("[INIT] Крок 7: КРИТИЧНА ПОМИЛКА навігації:", e);
        // Спробуємо створити базову навігацію вручну
        try {
          if (typeof showSection === 'undefined') {
            showSection = function(name) {
              if (typeof warn === 'function') warn('[INIT] showSection викликано, але навігація не ініціалізована:', name);
            };
          }
        } catch (fallbackError) {
          console.error("[INIT] Крок 7: Не вдалося створити fallback навігацію:", fallbackError);
        }
      }
    } else {
      console.error("[INIT] Крок 7: initNavigation не визначено - НАВІГАЦІЯ НЕ ПРАЦЮВАТИМЕ");
      // Створюємо мінімальну fallback функцію
      if (typeof showSection === 'undefined') {
        showSection = function(name) {
          if (typeof warn === 'function') warn('[INIT] showSection викликано, але навігація недоступна:', name);
        };
      }
    }
    
    console.log("[INIT] Крок 7: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 7: КРИТИЧНА ПОМИЛКА навігації:", e);
    console.error("[INIT] Крок 7: Stack:", e.stack);
  }

  // ========================================
  // ВСТАНОВЛЕННЯ appReady = true (після критичних кроків)
  // ========================================
  try {
    // Перевіряємо критичні компоненти перед встановленням appReady
    const domReady = typeof document !== 'undefined' && document;
    const stateReady = typeof state !== 'undefined' && state !== null && 
                       typeof state.plate === 'object' && 
                       typeof state.dailyNorm === 'object';
    const navigationReady = typeof showSection === 'function';
    
    if (domReady && stateReady && navigationReady) {
      appReady = true;
      console.log("[INIT] ✅ appReady = true (додаток готовий до роботи)");
      
      // Логуємо подію запуску додатку
      if (typeof logAnalyticsEvent === 'function') {
        logAnalyticsEvent('app_start');
      }
      
      // Показуємо звіт аналітики в DEV_MODE
      if (typeof showAnalyticsReport === 'function') {
        setTimeout(() => {
          showAnalyticsReport();
        }, 2000); // Затримка 2 секунди для завершення ініціалізації
      }
    } else {
      if (typeof warn === 'function') {
        warn("[INIT] ⚠️ appReady залишився false:", {
          domReady,
          stateReady,
          navigationReady
        });
      }
    }
  } catch (e) {
    console.error("[INIT] Помилка перевірки готовності:", e);
    appReady = false;
  }

  // ========================================
  // STEP 8: Оновлення UI (тільки якщо appReady = true)
  // ========================================
  try {
    console.log("[INIT] Крок 8: Оновлення UI");
    
    if (!appReady) {
      if (typeof warn === 'function') warn("[INIT] Крок 8: Пропущено - appReady = false");
      console.log("[INIT] Крок 8: Пропущено");
    } else {
      if (typeof updateUI === 'function') {
        try {
          updateUI();
        } catch (e) {
          if (typeof warn === 'function') warn("[INIT] Крок 8.1: Помилка updateUI:", e);
        }
      }
      
      if (typeof renderTodayMeals === 'function') {
        try {
          renderTodayMeals();
        } catch (e) {
          if (typeof warn === 'function') warn("[INIT] Крок 8.2: Помилка renderTodayMeals:", e);
        }
      }
      
      console.log("[INIT] Крок 8: Завершено");
    }
  } catch (e) {
    console.error("[INIT] Крок 8: ПОМИЛКА оновлення UI:", e);
  }

  // ========================================
  // STEP 9: Онбординг (не критично)
  // ========================================
  try {
    console.log("[INIT] Крок 9: Перевірка першого запуску");
    
    if (typeof initFirstLaunchOnboarding === 'function') {
      try {
        initFirstLaunchOnboarding();
      } catch (e) {
        if (typeof warn === 'function') warn("[INIT] Крок 9: Помилка першого запуску:", e);
      }
    }
    
    console.log("[INIT] Крок 9: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 9: ПОМИЛКА перевірки першого запуску:", e);
  }

  // ========================================
  // STEP 10: Основний онбординг (якщо потрібно)
  // ========================================
  try {
    console.log("[INIT] Крок 10: Ініціалізація основного онбордингу");
    
    if (typeof initOnboarding === 'function') {
      try {
        initOnboarding();
      } catch (e) {
        if (typeof warn === 'function') warn("[INIT] Крок 10: Помилка основного онбордингу:", e);
      }
    }
    
    console.log("[INIT] Крок 10: Завершено");
  } catch (e) {
    console.error("[INIT] Крок 10: ПОМИЛКА основного онбордингу:", e);
  }

  // ========================================
  // ФІНАЛЬНИЙ ЗВІТ
  // ========================================
  console.log("[INIT] ========================================");
  console.log("[INIT] Ініціалізація застосунку завершена");
  console.log("[INIT] Навігація:", typeof showSection === 'function' ? '✅ Готова' : '❌ Недоступна');
  console.log("[INIT] State:", typeof state !== 'undefined' ? '✅ Готовий' : '❌ Недоступний');
  console.log("[INIT] Charts:", typeof window.updateCharts === 'function' ? '✅ Доступні' : '⚠️ Недоступні');
  console.log("[INIT] ========================================");
});

/* ============================
   PWA SERVICE WORKER
   ============================ */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {
      // Service Worker не критичний для роботи додатку
    });
  });
}
