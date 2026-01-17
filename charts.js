/* ============================
   CHARTS INITIALIZATION
   БЕЗПЕЧНА ВЕРСІЯ - нічого не виконується на верхньому рівні
   ============================ */

/**
 * Ініціалізує графіки Chart.js для глюкози та енергії
 * Повертає функцію updateCharts() для оновлення даних
 * 
 * ПРАВИЛА:
 * - Нічого не виконується на верхньому рівні
 * - Перевіряє наявність Chart.js та canvas елементів
 * - Безпечно завершується якщо щось відсутнє
 * - updateCharts() не падає навіть якщо графіки не створені
 */
function initCharts() {
  // Внутрішні змінні - доступні тільки всередині initCharts()
  let labels = [];
  let glucoseData = [];
  let energyData = [];
  let glucoseChart = null;
  let energyChart = null;
  let isInitialized = false;

  // ПЕРЕВІРКА 1: Chart.js завантажений?
  if (typeof window === 'undefined' || !window.Chart) {
    if (typeof warn === 'function') warn('[Charts] Chart.js не завантажений. Графіки недоступні.');
    // Повертаємо пусту функцію updateCharts, щоб не падало
    return function updateCharts() {
      // Пуста функція - нічого не робить, але не падає
    };
  }

  // ПЕРЕВІРКА 2: document готовий?
  if (typeof document === 'undefined') {
    if (typeof warn === 'function') warn('[Charts] document недоступний. Графіки недоступні.');
    return function updateCharts() {
      // Пуста функція
    };
  }

  // ПЕРЕВІРКА 3: Canvas елементи існують?
  const glucoseCanvas = document.getElementById('glucoseChart');
  const energyCanvas = document.getElementById('energyChart');

  if (!glucoseCanvas || !energyCanvas) {
    // Canvas відсутні - завершуємо БЕЗ помилки
    if (!glucoseCanvas) {
      if (typeof log === 'function') log('[Charts] Canvas #glucoseChart не знайдено. Графік глюкози пропущено.');
    }
    if (!energyCanvas) {
      if (typeof log === 'function') log('[Charts] Canvas #energyChart не знайдено. Графік енергії пропущено.');
    }
    // Повертаємо пусту функцію updateCharts
    return function updateCharts() {
      // Пуста функція - нічого не робить, але не падає
    };
  }

  // ПЕРЕВІРКА 4: Можемо отримати контекст canvas?
  let glucoseCtx = null;
  let energyCtx = null;

  try {
    glucoseCtx = glucoseCanvas.getContext('2d');
    energyCtx = energyCanvas.getContext('2d');
  } catch (e) {
    if (typeof warn === 'function') warn('[Charts] Помилка отримання контексту canvas:', e);
    return function updateCharts() {
      // Пуста функція
    };
  }

  if (!glucoseCtx || !energyCtx) {
    if (typeof warn === 'function') warn('[Charts] Не вдалося отримати контекст canvas. Графіки недоступні.');
    return function updateCharts() {
      // Пуста функція
    };
  }

  // ВСЕ ОК - створюємо графіки
  try {
    // Графік глюкози (діапазон 60-200)
    glucoseChart = new window.Chart(glucoseCtx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          label: 'Глюкоза',
          data: glucoseData,
          borderColor: 'rgb(139, 92, 246)', // Фіолетовий колір
          backgroundColor: 'rgba(139, 92, 246, 0.1)',
          borderWidth: 2,
          tension: 0.4,
          fill: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'top'
          },
          tooltip: {
            mode: 'index',
            intersect: false
          }
        },
        scales: {
          y: {
            min: 60,
            max: 200,
            beginAtZero: false,
            title: {
              display: true,
              text: 'Глюкоза (мг/дл)'
            }
          },
          x: {
            title: {
              display: true,
              text: 'Час'
            }
          }
        }
      }
    });

    // Графік енергії (діапазон 0-100)
    energyChart = new window.Chart(energyCtx, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          label: 'Енергія',
          data: energyData,
          borderColor: 'rgb(59, 130, 246)', // Синій колір
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          borderWidth: 2,
          tension: 0.4,
          fill: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'top'
          },
          tooltip: {
            mode: 'index',
            intersect: false
          }
        },
        scales: {
          y: {
            min: 0,
            max: 100,
            beginAtZero: true,
            title: {
              display: true,
              text: 'Енергія (%)'
            }
          },
          x: {
            title: {
              display: true,
              text: 'Час'
            }
          }
        }
      }
    });

    isInitialized = true;
    if (typeof log === 'function') log('[Charts] Графіки успішно ініціалізовано.');

  } catch (e) {
    console.error('[Charts] Помилка створення графіків:', e);
    // Скидаємо посилання на графіки
    glucoseChart = null;
    energyChart = null;
    isInitialized = false;
    
    // Повертаємо пусту функцію
    return function updateCharts() {
      // Пуста функція
    };
  }

  /**
   * Оновлює дані графіків
   * БЕЗПЕЧНА: не падає навіть якщо графіки не створені
   * 
   * Очікує глобальну змінну state з полями:
   * - state.glucose (число, 60-200)
   * - state.energy (число, 0-100)
   */
  function updateCharts() {
    // ПЕРЕВІРКА: графіки ініціалізовані?
    if (!isInitialized || !glucoseChart || !energyChart) {
      // Графіки не готові - просто виходимо без помилки
      return;
    }

    // ПЕРЕВІРКА: state доступний?
    if (typeof state === 'undefined') {
      if (typeof warn === 'function') warn('[Charts] state недоступний. Оновлення графіків пропущено.');
      return;
    }

    try {
      // Отримуємо поточний час
      const timeLabel = new Date().toLocaleTimeString();

      // Додаємо нові дані
      labels.push(timeLabel);
      
      // Безпечне отримання значень з state (з перевірками)
      const glucoseValue = typeof state.glucose === 'number' ? state.glucose : 90;
      const energyValue = typeof state.energy === 'number' ? state.energy : 100;
      
      glucoseData.push(glucoseValue);
      energyData.push(energyValue);

      // Обмежуємо кількість точок (зберігаємо останні 15)
      if (labels.length > 15) {
        labels.shift();
        glucoseData.shift();
        energyData.shift();
      }

      // Оновлюємо графіки
      // БЕЗПЕЧНА ПЕРЕВІРКА: перевіряємо наявність методів перед викликом
      if (glucoseChart && typeof glucoseChart.update === 'function') {
        glucoseChart.update('none'); // 'none' = без анімації для швидкості
      }
      
      if (energyChart && typeof energyChart.update === 'function') {
        energyChart.update('none');
      }

    } catch (e) {
      // Якщо щось пішло не так - просто логуємо, але не падаємо
      if (typeof warn === 'function') warn('[Charts] Помилка оновлення графіків:', e);
    }
  }

  // Повертаємо функцію оновлення
  return updateCharts;
}
