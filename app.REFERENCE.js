/* ============================================================
   ЕТАЛОННА АРХІТЕКТУРА NUTRISIM
   ============================================================
   Цей файл є РЕФЕРЕНСОМ правильної архітектури.
   Він демонструє принципи та структуру, які повинні
   використовуватися для забезпечення чистоти коду та
   надійності даних.
   ============================================================ */

/* ============================================================
   ГЛОБАЛЬНИЙ СТАН
   ============================================================ */

let state = {
  energy: 100,
  glucose: 90,
  water: 0,
  enzymes: 80,
  goal: 'maintain',
  
  plate: {
    protein: 0,
    fat: 0,
    carbs: 0,
    calories: 0,
    fiber: 0
  },
  
  dailyNorm: {
    calories: 2000,
    protein: 90,
    fat: 70,
    carbs: 250,
    water: 2000
  }
};

/* ============================================================
   МОДЕЛЬ ДНЯ (ЕТАЛОННА СТРУКТУРА)
   ============================================================
   day = {
     date: "2024-01-01",
     meals: {
       snidanok: [],      // Сніданок
       obid: [],          // Обід
       vecheria: [],      // Вечеря
       perekus: [],       // Перекус
       peredvechir: []    // Передвечерок
     },
     totals: {
       calories: 0,
       protein: 0,
       fat: 0,
       carbs: 0,
       fiber: 0
     }
   }
   
   Кожен meal item має структуру:
   {
     id: "унікальний-id",
     name: "Назва продукту",
     portion: 100,
     calories: 250,
     protein: 20,
     fat: 10,
     carbs: 30,
     mealType: "snidanok",
     time: "2024-01-01T10:00:00.000Z"
   }
   ============================================================ */

/* ============================================================
   ФУНКЦІЇ ДЛЯ РОБОТИ З ДНЕМ
   ============================================================ */

/**
 * Отримує ключ для поточного дня у форматі day_YYYY-MM-DD
 * @returns {string} Ключ для localStorage
 */
function getTodayKey() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `day_${year}-${month}-${day}`;
}

/**
 * Створює нову модель дня
 * @param {string} dateKey - Дата у форматі YYYY-MM-DD
 * @returns {Object} Нова модель дня
 */
function createDayModel(dateKey) {
  return {
    date: dateKey,
    meals: {
      snidanok: [],
      obid: [],
      vecheria: [],
      perekus: [],
      peredvechir: []
    },
    totals: {
      calories: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
      fiber: 0
    }
  };
}

/**
 * Завантажує дані дня з localStorage або створює нову модель
 * ЄДИНЕ ДЖЕРЕЛО ПРАВДИ для даних дня
 * @param {string} dateKey - Дата у форматі YYYY-MM-DD (опціонально)
 * @returns {Object} Дані дня
 */
function loadDay(dateKey = null) {
  const key = dateKey ? `day_${dateKey}` : getTodayKey();
  const savedData = localStorage.getItem(key);
  
  if (!savedData) {
    const newDateKey = dateKey || new Date().toISOString().split('T')[0];
    return createDayModel(newDateKey);
  }
  
  try {
    const day = JSON.parse(savedData);
    
    // Нормалізація: перевірка наявності всіх полів
    if (!day.date) {
      day.date = dateKey || new Date().toISOString().split('T')[0];
    }
    
    if (!day.meals) {
      day.meals = {
        snidanok: [],
        obid: [],
        vecheria: [],
        perekus: [],
        peredvechir: []
      };
    }
    
    if (!day.totals) {
      day.totals = {
        calories: 0,
        protein: 0,
        fat: 0,
        carbs: 0,
        fiber: 0
      };
    }
    
    return day;
  } catch (e) {
    console.error('Помилка завантаження дня:', e);
    const newDateKey = dateKey || new Date().toISOString().split('T')[0];
    return createDayModel(newDateKey);
  }
}

/**
 * Зберігає дані дня у localStorage
 * @param {Object} day - Дані дня
 * @param {string} dateKey - Дата у форматі YYYY-MM-DD (опціонально)
 */
function saveDay(day, dateKey = null) {
  const key = dateKey ? `day_${dateKey}` : getTodayKey();
  localStorage.setItem(key, JSON.stringify(day));
}

/* ============================================================
   ФУНКЦІЇ ДЛЯ РОБОТИ З ПРОДУКТАМИ
   ============================================================ */

/**
 * Додає продукт до дня
 * ЄДИНА ТОЧКА ВХОДУ для додавання продуктів
 * @param {Object} food - Об'єкт продукту з бази
 * @param {number} portion - Порція в грамах
 * @param {string} mealType - Тип прийому їжі (snidanok, obid, vecheria, perekus, peredvechir)
 * @param {string} dateKey - Дата у форматі YYYY-MM-DD (опціонально)
 * @returns {boolean} Успіх операції
 */
function addMealItem(food, portion, mealType, dateKey = null) {
  // Валідація вхідних даних
  if (!food || !food.name) {
    console.error('Помилка: невалідний об\'єкт продукту', food);
    return false;
  }
  
  if (!portion || portion <= 0) {
    console.error('Помилка: невалідна порція', portion);
    return false;
  }
  
  const validMealTypes = ['snidanok', 'obid', 'vecheria', 'perekus', 'peredvechir'];
  if (!validMealTypes.includes(mealType)) {
    console.error('Помилка: невалідний тип прийому їжі', mealType);
    return false;
  }
  
  // Завантажуємо дані дня (ЄДИНЕ ДЖЕРЕЛО ПРАВДИ)
  const day = loadDay(dateKey);
  
  // Розраховуємо нутрієнти
  const factor = portion / 100;
  const mealItem = {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    name: food.name,
    portion: portion,
    calories: Math.round((food.protein * 4 + food.carbs * 4 + food.fat * 9) * factor),
    protein: food.protein * factor,
    fat: food.fat * factor,
    carbs: food.carbs * factor,
    fiber: (food.fiber || 0) * factor,
    mealType: mealType,
    time: new Date().toISOString()
  };
  
  // Додаємо до відповідного прийому їжі
  day.meals[mealType].push(mealItem);
  
  // Перераховуємо totals
  recalculateDayTotals(day);
  
  // Зберігаємо день
  saveDay(day, dateKey);
  
  // Оновлюємо UI
  updatePlateUI();
  renderEatenToday();
  
  return true;
}

/**
 * Видаляє продукт з дня по ID
 * @param {string} mealId - ID продукту для видалення
 * @param {string} dateKey - Дата у форматі YYYY-MM-DD (опціонально)
 * @returns {boolean} Успіх операції
 */
function removeMealItem(mealId, dateKey = null) {
  if (!mealId) {
    console.error('Помилка: mealId не передано');
    return false;
  }
  
  // Завантажуємо дані дня (ЄДИНЕ ДЖЕРЕЛО ПРАВДИ)
  const day = loadDay(dateKey);
  
  // Шукаємо та видаляємо продукт
  let found = false;
  const mealTypes = ['snidanok', 'obid', 'vecheria', 'perekus', 'peredvechir'];
  
  for (const mealType of mealTypes) {
    const index = day.meals[mealType].findIndex(meal => meal.id === mealId);
    if (index !== -1) {
      day.meals[mealType].splice(index, 1);
      found = true;
      break;
    }
  }
  
  if (!found) {
    console.warn('Продукт з id', mealId, 'не знайдено');
    return false;
  }
  
  // Перераховуємо totals
  recalculateDayTotals(day);
  
  // Зберігаємо день
  saveDay(day, dateKey);
  
  // Оновлюємо UI
  updatePlateUI();
  renderEatenToday();
  
  return true;
}

/**
 * Перераховує totals дня на основі meals
 * ЄДИНА ФУНКЦІЯ для розрахунку totals
 * Оновлює state.plate автоматично
 * @param {Object} day - Дані дня
 */
function recalculateDayTotals(day) {
  if (!day || !day.meals) {
    console.error('Помилка: невалідні дані дня');
    return;
  }
  
  // Скидаємо totals
  day.totals = {
    calories: 0,
    protein: 0,
    fat: 0,
    carbs: 0,
    fiber: 0
  };
  
  // Сумуємо нутрієнти з усіх прийомів їжі
  const mealTypes = ['snidanok', 'obid', 'vecheria', 'perekus', 'peredvechir'];
  
  mealTypes.forEach(mealType => {
    if (day.meals[mealType] && Array.isArray(day.meals[mealType])) {
      day.meals[mealType].forEach(meal => {
        day.totals.calories += meal.calories || 0;
        day.totals.protein += meal.protein || 0;
        day.totals.fat += meal.fat || 0;
        day.totals.carbs += meal.carbs || 0;
        day.totals.fiber += meal.fiber || 0;
      });
    }
  });
  
  // Округлюємо значення
  day.totals.calories = Math.round(day.totals.calories);
  day.totals.protein = Math.round(day.totals.protein * 10) / 10;
  day.totals.fat = Math.round(day.totals.fat * 10) / 10;
  day.totals.carbs = Math.round(day.totals.carbs * 10) / 10;
  day.totals.fiber = Math.round(day.totals.fiber * 10) / 10;
  
  // Синхронізуємо state.plate (ЄДИНЕ ДЖЕРЕЛО ПРАВДИ для UI)
  state.plate.calories = day.totals.calories;
  state.plate.protein = day.totals.protein;
  state.plate.fat = day.totals.fat;
  state.plate.carbs = day.totals.carbs;
  state.plate.fiber = day.totals.fiber;
}

/* ============================================================
   ФУНКЦІЇ ВІДОБРАЖЕННЯ (UI)
   ============================================================
   ВАЖЛИВО: UI лише відображає дані, не змінює їх!
   ============================================================ */

/**
 * Відображає прийоми їжі у вкладці "Раціон"
 * @param {string} dateKey - Дата у форматі YYYY-MM-DD (опціонально)
 */
function renderMeals(dateKey = null) {
  // Завантажуємо дані дня (ЄДИНЕ ДЖЕРЕЛО ПРАВДИ)
  const day = loadDay(dateKey);
  
  const mealTypeNames = {
    snidanok: 'Сніданок',
    obid: 'Обід',
    vecheria: 'Вечеря',
    perekus: 'Перекус',
    peredvechir: 'Передвечерок'
  };
  
  const containers = {
    snidanok: document.getElementById('rationSnidanok'),
    obid: document.getElementById('rationObid'),
    vecheria: document.getElementById('rationVecheria'),
    perekus: document.getElementById('rationPerekus'),
    peredvechir: document.getElementById('rationPeredvechir')
  };
  
  // Оновлюємо кожен контейнер
  Object.keys(containers).forEach(mealType => {
    const container = containers[mealType];
    if (!container) return;
    
    container.innerHTML = '';
    
    if (day.meals[mealType] && day.meals[mealType].length > 0) {
      day.meals[mealType].forEach(meal => {
        const li = document.createElement('li');
        li.className = 'bg-gray-50 rounded-lg p-2 flex items-center justify-between';
        
        const time = new Date(meal.time);
        const timeStr = time.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
        
        li.innerHTML = `
          <div class="flex-1">
            <span class="text-sm font-medium">${meal.name}</span>
            <span class="text-xs text-gray-500 ml-2">${timeStr}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs text-gray-600">${meal.portion}г</span>
            <span class="text-xs text-gray-600">${meal.calories} ккал</span>
          </div>
        `;
        
        container.appendChild(li);
      });
    }
  });
}

/**
 * Відображає список "З'їдено сьогодні"
 */
function renderEatenToday() {
  const container = document.getElementById('todayMealsList');
  if (!container) return;
  
  // Завантажуємо дані поточного дня (ЄДИНЕ ДЖЕРЕЛО ПРАВДИ)
  const day = loadDay();
  
  // Збираємо всі продукти в один масив
  const allMeals = [
    ...day.meals.snidanok,
    ...day.meals.obid,
    ...day.meals.vecheria,
    ...day.meals.perekus,
    ...day.meals.peredvechir
  ];
  
  container.innerHTML = '';
  
  if (allMeals.length === 0) {
    const noMeals = document.getElementById('noTodayMeals');
    if (noMeals) noMeals.classList.remove('hidden');
    return;
  }
  
  const noMeals = document.getElementById('noTodayMeals');
  if (noMeals) noMeals.classList.add('hidden');
  
  const mealTypeNames = {
    snidanok: 'Сніданок',
    obid: 'Обід',
    vecheria: 'Вечеря',
    perekus: 'Перекус',
    peredvechir: 'Передвечерок'
  };
  
  // Сортуємо за часом (від найновіших)
  allMeals.sort((a, b) => new Date(b.time) - new Date(a.time));
  
  // Відображаємо продукти
  allMeals.forEach(meal => {
    const li = document.createElement('li');
    li.className = 'bg-gray-50 rounded-lg p-3 flex items-start justify-between';
    
    const time = new Date(meal.time);
    const timeStr = time.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
    
    li.innerHTML = `
      <div class="flex-1">
        <div class="font-medium text-sm mb-1">${meal.name}</div>
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs text-gray-600">${meal.portion}г</span>
          <span class="text-xs text-gray-400">•</span>
          <span class="text-xs text-gray-600">${meal.calories} ккал</span>
          <span class="text-xs text-gray-400">•</span>
          <span class="text-xs text-gray-600">${timeStr}</span>
          <span class="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">${mealTypeNames[meal.mealType]}</span>
        </div>
      </div>
      <button 
        class="delete-meal-btn ml-2 text-red-500 hover:text-red-700 text-lg font-bold"
        data-meal-id="${meal.id}"
        title="Видалити"
      >
        ❌
      </button>
    `;
    
    container.appendChild(li);
  });
  
  // Додаємо обробники подій для кнопок видалення
  container.querySelectorAll('.delete-meal-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const mealId = e.target.getAttribute('data-meal-id');
      if (mealId) {
        removeMealItem(mealId);
      }
    });
  });
}

/**
 * Оновлює відображення тарілки харчування
 * Використовує дані з state.plate (синхронізовані через recalculateDayTotals)
 */
function updatePlateUI() {
  // Оновлюємо прогрес-бари, діаграму та інші елементи UI
  // на основі state.plate
  
  const proteinEl = document.getElementById('proteinProgress');
  const fatEl = document.getElementById('fatProgress');
  const carbsEl = document.getElementById('carbsProgress');
  const caloriesEl = document.getElementById('caloriesProgress');
  
  if (proteinEl) {
    const percent = (state.plate.protein / state.dailyNorm.protein) * 100;
    proteinEl.style.width = `${Math.min(percent, 100)}%`;
  }
  
  if (fatEl) {
    const percent = (state.plate.fat / state.dailyNorm.fat) * 100;
    fatEl.style.width = `${Math.min(percent, 100)}%`;
  }
  
  if (carbsEl) {
    const percent = (state.plate.carbs / state.dailyNorm.carbs) * 100;
    carbsEl.style.width = `${Math.min(percent, 100)}%`;
  }
  
  if (caloriesEl) {
    const percent = (state.plate.calories / state.dailyNorm.calories) * 100;
    caloriesEl.style.width = `${Math.min(percent, 100)}%`;
  }
  
  // Оновлюємо кругову діаграму тарілки
  const plateChart = document.getElementById('plateChart');
  if (plateChart) {
    const total = state.plate.protein + state.plate.fat + state.plate.carbs;
    
    if (total === 0) {
      plateChart.style.background = 'conic-gradient(#e5e7eb 0deg 360deg)';
    } else {
      const proteinPercent = (state.plate.protein / total) * 100;
      const fatPercent = (state.plate.fat / total) * 100;
      const carbsPercent = (state.plate.carbs / total) * 100;
      
      const proteinDeg = (proteinPercent / 100) * 360;
      const fatDeg = (fatPercent / 100) * 360;
      const carbsDeg = (carbsPercent / 100) * 360;
      
      plateChart.style.background = `
        conic-gradient(
          #3b82f6 0deg ${proteinDeg}deg,
          #fbbf24 ${proteinDeg}deg ${proteinDeg + fatDeg}deg,
          #a855f7 ${proteinDeg + fatDeg}deg 360deg
        )
      `;
    }
  }
}

/* ============================================================
   ІНІЦІАЛІЗАЦІЯ
   ============================================================ */

document.addEventListener('DOMContentLoaded', () => {
  // Завантажуємо дані поточного дня
  const day = loadDay();
  
  // Перераховуємо totals (автоматично оновлює state.plate)
  recalculateDayTotals(day);
  
  // Оновлюємо UI
  updatePlateUI();
  renderEatenToday();
  renderMeals();
});







