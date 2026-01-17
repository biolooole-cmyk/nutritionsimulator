/**
 * ============================================================================
 * ТЕСТИ ДЛЯ КЛЮЧОВИХ ЧИСТИХ ФУНКЦІЙ NUTRISIM
 * ============================================================================
 * 
 * ВИМОГИ:
 * - Без Jest, без зовнішніх бібліотек
 * - Прості assert-перевірки
 * - Тести не впливають на продакшен
 * 
 * ЗАПУСК:
 * 1. Відкрити tests.html в браузері
 * 2. Або в консолі браузера на сторінці app.js: window.runTests()
 * 
 * ============================================================================
 */

// Простий assert для тестування
function assert(condition, message) {
  if (!condition) {
    throw new Error(`❌ TEST FAILED: ${message}`);
  }
}

// Рахує кількість пройдених/провалених тестів
let testStats = {
  passed: 0,
  failed: 0,
  total: 0
};

function test(name, testFn) {
  testStats.total++;
  try {
    testFn();
    testStats.passed++;
    console.log(`✅ ${name}`);
  } catch (error) {
    testStats.failed++;
    console.error(`❌ ${name}:`, error.message);
  }
}

// ============================================================================
// ТЕСТОВІ ДОПОМІЖНІ ФУНКЦІЇ
// ============================================================================

/**
 * Розраховує БЖУ та калорії для продукту з порцією
 * (Чиста функція - витягнута з addMealItem)
 */
function calculateBJU(food, portion) {
  const factor = portion / 100;
  return {
    protein: food.protein * factor,
    fat: food.fat * factor,
    carbs: food.carbs * factor,
    calories: (food.protein * 4 + food.carbs * 4 + food.fat * 9) * factor
  };
}

/**
 * Симуляція digestMeal без setTimeout для тестування
 * (Спрощена версія для тестування логіки)
 */
function digestMealLogic(meal, mealType, initialState) {
  const state = {
    energy: initialState.energy || 50,
    glucose: initialState.glucose || 90,
    enzymes: initialState.enzymes || 80,
    water: initialState.water || 1000,
    dailyNorm: initialState.dailyNorm || { water: 2000 }
  };
  
  // Симуляція травлення
  let energyGain = meal.calories * 0.05;
  
  // Вплив активності ферментів
  const enzymeMultiplier = state.enzymes / 100;
  energyGain *= enzymeMultiplier;
  
  // Вплив гідратації
  if (state.water < state.dailyNorm.water * 0.5) {
    energyGain *= 0.7;
  } else if (state.water >= state.dailyNorm.water) {
    energyGain *= 1.1;
  }
  
  state.energy = Math.min(100, state.energy + energyGain);
  
  // Глюкоза залежить від ГІ
  if (meal.gi > 0) {
    let glucoseImpact = (meal.carbs * meal.gi) / 100;
    
    const impactMultipliers = {
      'breakfast': 0.7,
      'lunch': 1.0,
      'dinner': 1.0,
      'snack': 0.5
    };
    
    glucoseImpact *= impactMultipliers[mealType] || 1.0;
    state.glucose = Math.min(140, state.glucose + glucoseImpact);
  }
  
  return state;
}

/**
 * Розрахунок totals для дня (спрощена версія recalculateDayTotals)
 */
function recalculateDayTotalsLogic(day) {
  if (!day) {
    return null;
  }
  
  const totals = {
    calories: 0,
    protein: 0,
    fat: 0,
    carbs: 0,
    fiber: 0
  };
  
  const mealTypes = ['breakfast', 'lunch', 'dinner', 'afternoon_snack', 'evening_snack'];
  
  mealTypes.forEach(mealType => {
    if (day[mealType] && Array.isArray(day[mealType])) {
      day[mealType].forEach(meal => {
        totals.protein += meal.protein || 0;
        totals.fat += meal.fat || 0;
        totals.carbs += meal.carbs || 0;
        totals.calories += meal.calories || 0;
        totals.fiber += meal.fiber || 0;
      });
    }
  });
  
  // Округлення
  totals.calories = Math.round(totals.calories);
  totals.protein = Math.round(totals.protein * 10) / 10;
  totals.fat = Math.round(totals.fat * 10) / 10;
  totals.carbs = Math.round(totals.carbs * 10) / 10;
  totals.fiber = Math.round(totals.fiber * 10) / 10;
  
  return totals;
}

// ============================================================================
// ТЕСТИ
// ============================================================================

function runTests() {
  console.log('========================================');
  console.log('🧪 ЗАПУСК ТЕСТІВ NUTRISIM');
  console.log('========================================\n');
  
  // Скидаємо статистику
  testStats = { passed: 0, failed: 0, total: 0 };
  
  // ==========================================================================
  // ТЕСТИ РОЗРАХУНКУ БЖУ
  // ==========================================================================
  console.log('📊 Тести розрахунку БЖУ:');
  console.log('─'.repeat(40));
  
  test('Розрахунок БЖУ для 100г продукту', () => {
    const food = { protein: 20, fat: 10, carbs: 5 };
    const portion = 100;
    const result = calculateBJU(food, portion);
    
    assert(result.protein === 20, `Очікувалось protein=20, отримано ${result.protein}`);
    assert(result.fat === 10, `Очікувалось fat=10, отримано ${result.fat}`);
    assert(result.carbs === 5, `Очікувалось carbs=5, отримано ${result.carbs}`);
    
    // Калорії: 20*4 + 5*4 + 10*9 = 80 + 20 + 90 = 190
    assert(result.calories === 190, `Очікувалось calories=190, отримано ${result.calories}`);
  });
  
  test('Розрахунок БЖУ для 50г продукту (половина порції)', () => {
    const food = { protein: 20, fat: 10, carbs: 5 };
    const portion = 50;
    const result = calculateBJU(food, portion);
    
    assert(result.protein === 10, `Очікувалось protein=10, отримано ${result.protein}`);
    assert(result.fat === 5, `Очікувалось fat=5, отримано ${result.fat}`);
    assert(result.carbs === 2.5, `Очікувалось carbs=2.5, отримано ${result.carbs}`);
    
    // Калорії: 10*4 + 2.5*4 + 5*9 = 40 + 10 + 45 = 95
    assert(result.calories === 95, `Очікувалось calories=95, отримано ${result.calories}`);
  });
  
  test('Розрахунок БЖУ для 200г продукту (подвійна порція)', () => {
    const food = { protein: 15, fat: 8, carbs: 30 };
    const portion = 200;
    const result = calculateBJU(food, portion);
    
    assert(result.protein === 30, `Очікувалось protein=30, отримано ${result.protein}`);
    assert(result.fat === 16, `Очікувалось fat=16, отримано ${result.fat}`);
    assert(result.carbs === 60, `Очікувалось carbs=60, отримано ${result.carbs}`);
    
    // Калорії: 30*4 + 60*4 + 16*9 = 120 + 240 + 144 = 504
    assert(result.calories === 504, `Очікувалось calories=504, отримано ${result.calories}`);
  });
  
  test('Розрахунок БЖУ для продукту з нульовими значеннями', () => {
    const food = { protein: 0, fat: 0, carbs: 0 };
    const portion = 100;
    const result = calculateBJU(food, portion);
    
    assert(result.protein === 0, `Очікувалось protein=0`);
    assert(result.fat === 0, `Очікувалось fat=0`);
    assert(result.carbs === 0, `Очікувалось carbs=0`);
    assert(result.calories === 0, `Очікувалось calories=0`);
  });
  
  // ==========================================================================
  // ТЕСТИ ОНОВЛЕННЯ STATE (recalculateDayTotals)
  // ==========================================================================
  console.log('\n🔄 Тести оновлення state (recalculateDayTotals):');
  console.log('─'.repeat(40));
  
  test('Розрахунок totals для порожнього дня', () => {
    const day = {
      breakfast: [],
      lunch: [],
      dinner: [],
      afternoon_snack: [],
      evening_snack: []
    };
    
    const totals = recalculateDayTotalsLogic(day);
    
    assert(totals.calories === 0, `Очікувалось calories=0`);
    assert(totals.protein === 0, `Очікувалось protein=0`);
    assert(totals.fat === 0, `Очікувалось fat=0`);
    assert(totals.carbs === 0, `Очікувалось carbs=0`);
  });
  
  test('Розрахунок totals для одного продукту', () => {
    const day = {
      breakfast: [],
      lunch: [{
        protein: 20,
        fat: 10,
        carbs: 5,
        calories: 190,
        fiber: 2
      }],
      dinner: [],
      afternoon_snack: [],
      evening_snack: []
    };
    
    const totals = recalculateDayTotalsLogic(day);
    
    assert(totals.protein === 20, `Очікувалось protein=20, отримано ${totals.protein}`);
    assert(totals.fat === 10, `Очікувалось fat=10, отримано ${totals.fat}`);
    assert(totals.carbs === 5, `Очікувалось carbs=5, отримано ${totals.carbs}`);
    assert(totals.calories === 190, `Очікувалось calories=190, отримано ${totals.calories}`);
    assert(totals.fiber === 2, `Очікувалось fiber=2, отримано ${totals.fiber}`);
  });
  
  test('Розрахунок totals для кількох прийомів їжі', () => {
    const day = {
      breakfast: [{
        protein: 15,
        fat: 8,
        carbs: 30,
        calories: 252,
        fiber: 3
      }],
      lunch: [{
        protein: 20,
        fat: 10,
        carbs: 5,
        calories: 190,
        fiber: 2
      }],
      dinner: [{
        protein: 25,
        fat: 12,
        carbs: 40,
        calories: 388,
        fiber: 4
      }],
      afternoon_snack: [],
      evening_snack: []
    };
    
    const totals = recalculateDayTotalsLogic(day);
    
    assert(totals.protein === 60, `Очікувалось protein=60, отримано ${totals.protein}`);
    assert(totals.fat === 30, `Очікувалось fat=30, отримано ${totals.fat}`);
    assert(totals.carbs === 75, `Очікувалось carbs=75, отримано ${totals.carbs}`);
    assert(totals.calories === 830, `Очікувалось calories=830, отримано ${totals.calories}`);
    assert(totals.fiber === 9, `Очікувалось fiber=9, отримано ${totals.fiber}`);
  });
  
  test('Розрахунок totals з округленням', () => {
    const day = {
      breakfast: [],
      lunch: [{
        protein: 20.15,
        fat: 10.33,
        carbs: 5.67,
        calories: 187.5,
        fiber: 2.34
      }],
      dinner: [],
      afternoon_snack: [],
      evening_snack: []
    };
    
    const totals = recalculateDayTotalsLogic(day);
    
    // Перевіряємо округлення до 1 знаку після коми
    assert(totals.protein === 20.1, `Очікувалось protein=20.1, отримано ${totals.protein}`);
    assert(totals.fat === 10.3, `Очікувалось fat=10.3, отримано ${totals.fat}`);
    assert(totals.carbs === 5.7, `Очікувалось carbs=5.7, отримано ${totals.carbs}`);
    assert(totals.calories === 188, `Очікувалось calories=188, отримано ${totals.calories}`);
    assert(totals.fiber === 2.3, `Очікувалось fiber=2.3, отримано ${totals.fiber}`);
  });
  
  test('Розрахунок totals для null/undefined', () => {
    const result = recalculateDayTotalsLogic(null);
    assert(result === null, `Очікувалось null для null input`);
    
    const result2 = recalculateDayTotalsLogic(undefined);
    assert(result2 === null, `Очікувалось null для undefined input`);
  });
  
  // ==========================================================================
  // ТЕСТИ ЛОГІКИ digestMeal
  // ==========================================================================
  console.log('\n🍽️ Тести логіки digestMeal:');
  console.log('─'.repeat(40));
  
  test('Збільшення енергії після прийому їжі', () => {
    const meal = { calories: 500, carbs: 60, gi: 50 };
    const initialState = {
      energy: 50,
      glucose: 90,
      enzymes: 80,
      water: 1500,
      dailyNorm: { water: 2000 }
    };
    
    const newState = digestMealLogic(meal, 'lunch', initialState);
    
    // Енергія повинна збільшитись: 500 * 0.05 * 0.8 = 20
    assert(newState.energy > initialState.energy, 
      `Енергія повинна збільшитись, було ${initialState.energy}, стало ${newState.energy}`);
    assert(newState.energy <= 100, `Енергія не повинна перевищувати 100, отримано ${newState.energy}`);
  });
  
  test('Вплив ферментів на енергію', () => {
    const meal = { calories: 500, carbs: 60, gi: 50 };
    
    // Низька активність ферментів
    const lowEnzymes = {
      energy: 50,
      glucose: 90,
      enzymes: 50,
      water: 1500,
      dailyNorm: { water: 2000 }
    };
    
    // Висока активність ферментів
    const highEnzymes = {
      energy: 50,
      glucose: 90,
      enzymes: 100,
      water: 1500,
      dailyNorm: { water: 2000 }
    };
    
    const stateLow = digestMealLogic(meal, 'lunch', lowEnzymes);
    const stateHigh = digestMealLogic(meal, 'lunch', highEnzymes);
    
    // З вищими ферментами енергія повинна збільшуватись більше
    assert(stateHigh.energy > stateLow.energy,
      `При високих ферментах енергія повинна збільшуватись більше`);
  });
  
  test('Вплив гідратації на енергію', () => {
    const meal = { calories: 500, carbs: 60, gi: 50 };
    
    // Недостатня гідратація (< 50%)
    const lowWater = {
      energy: 50,
      glucose: 90,
      enzymes: 80,
      water: 500, // < 1000 (50% від 2000)
      dailyNorm: { water: 2000 }
    };
    
    // Достатня гідратація (>= 100%)
    const highWater = {
      energy: 50,
      glucose: 90,
      enzymes: 80,
      water: 2000, // >= 2000
      dailyNorm: { water: 2000 }
    };
    
    const stateLow = digestMealLogic(meal, 'lunch', lowWater);
    const stateHigh = digestMealLogic(meal, 'lunch', highWater);
    
    // При високій гідратації енергія повинна збільшуватись більше
    assert(stateHigh.energy > stateLow.energy,
      `При високій гідратації енергія повинна збільшуватись більше`);
  });
  
  test('Вплив ГІ на глюкозу', () => {
    const mealLowGI = { calories: 300, carbs: 50, gi: 30 };
    const mealHighGI = { calories: 300, carbs: 50, gi: 80 };
    
    const initialState = {
      energy: 50,
      glucose: 90,
      enzymes: 80,
      water: 1500,
      dailyNorm: { water: 2000 }
    };
    
    const stateLow = digestMealLogic(mealLowGI, 'lunch', initialState);
    const stateHigh = digestMealLogic(mealHighGI, 'lunch', initialState);
    
    // Високий ГІ повинен збільшувати глюкозу більше
    assert(stateHigh.glucose > stateLow.glucose,
      `Високий ГІ повинен збільшувати глюкозу більше`);
  });
  
  test('Вплив типу прийому їжі на глюкозу', () => {
    const meal = { calories: 300, carbs: 50, gi: 60 };
    const initialState = {
      energy: 50,
      glucose: 90,
      enzymes: 80,
      water: 1500,
      dailyNorm: { water: 2000 }
    };
    
    const stateBreakfast = digestMealLogic(meal, 'breakfast', initialState);
    const stateLunch = digestMealLogic(meal, 'lunch', initialState);
    const stateSnack = digestMealLogic(meal, 'snack', initialState);
    
    // Сніданок та перекус повинні мати менший вплив на глюкозу
    assert(stateBreakfast.glucose < stateLunch.glucose,
      `Сніданок повинен мати менший вплив на глюкозу`);
    assert(stateSnack.glucose < stateLunch.glucose,
      `Перекус повинен мати менший вплив на глюкозу`);
  });
  
  test('Обмеження глюкози до 140', () => {
    const meal = { calories: 300, carbs: 100, gi: 100 };
    const initialState = {
      energy: 50,
      glucose: 130, // Вже високий рівень
      enzymes: 80,
      water: 1500,
      dailyNorm: { water: 2000 }
    };
    
    const newState = digestMealLogic(meal, 'lunch', initialState);
    
    assert(newState.glucose <= 140,
      `Глюкоза не повинна перевищувати 140, отримано ${newState.glucose}`);
  });
  
  test('Обмеження енергії до 100', () => {
    const meal = { calories: 1000, carbs: 60, gi: 50 };
    const initialState = {
      energy: 95, // Вже високий рівень
      glucose: 90,
      enzymes: 100, // Максимальні ферменти
      water: 2000, // Максимальна гідратація
      dailyNorm: { water: 2000 }
    };
    
    const newState = digestMealLogic(meal, 'lunch', initialState);
    
    assert(newState.energy <= 100,
      `Енергія не повинна перевищувати 100, отримано ${newState.energy}`);
  });
  
  // ==========================================================================
  // ПІДСУМОК
  // ==========================================================================
  console.log('\n========================================');
  console.log('📊 РЕЗУЛЬТАТИ ТЕСТІВ:');
  console.log('========================================');
  console.log(`✅ Пройдено: ${testStats.passed}`);
  console.log(`❌ Провалено: ${testStats.failed}`);
  console.log(`📝 Всього: ${testStats.total}`);
  console.log(`📈 Успішність: ${Math.round((testStats.passed / testStats.total) * 100)}%`);
  console.log('========================================\n');
  
  if (testStats.failed === 0) {
    console.log('🎉 Всі тести пройдені успішно!');
  } else {
    console.log('⚠️ Деякі тести провалились. Перевірте виведення вище.');
  }
  
  return testStats;
}

// Експорт для використання в браузері
if (typeof window !== 'undefined') {
  window.runTests = runTests;
  window.calculateBJU = calculateBJU;
  window.digestMealLogic = digestMealLogic;
  window.recalculateDayTotalsLogic = recalculateDayTotalsLogic;
}

// Автоматичний запуск якщо виконується в Node.js (для можливості запуску через node tests.js)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    runTests,
    calculateBJU,
    digestMealLogic,
    recalculateDayTotalsLogic
  };
  
  // Автозапуск
  runTests();
}

