# Простий onboarding для першого запуску

## Реалізація

Додано простий onboarding, який показується один раз при першому запуску додатку.

---

## 1. Логіка визначення першого запуску

**Розташування:** `app.js` (рядки 6175-6236)

```javascript
function initFirstLaunchOnboarding() {
  // Перевіряємо localStorage
  const firstLaunch = localStorage.getItem('firstLaunch');
  
  // Якщо firstLaunch === 'false' - пропускаємо
  if (firstLaunch === 'false') {
    return;
  }
  
  // Показуємо onboarding
  // При натисканні кнопки встановлюємо:
  localStorage.setItem('firstLaunch', 'false');
}
```

**Логіка:**
- Якщо `localStorage.getItem('firstLaunch')` повертає `null` або будь-що, крім `'false'` → показуємо onboarding
- Якщо `firstLaunch === 'false'` → пропускаємо (не перший запуск)

---

## 2. Мінімальний UI onboarding

**Розташування:** `index.html` (рядки 815-829)

```html
<div id="firstLaunchOnboarding" class="first-launch-overlay hidden">
  <div class="first-launch-content">
    <div class="first-launch-icon">🍽️</div>
    <h2 class="first-launch-title">Ласкаво просимо до NutriSim!</h2>
    <p class="first-launch-text">
      Це конструктор раціону та симуляція роботи ШКТ. 
      Додай свій перший прийом їжі, щоб почати відстежувати свій раціон.
    </p>
    <button id="firstLaunchActionBtn" class="first-launch-action-btn">
      Додати перший прийом їжі
    </button>
  </div>
</div>
```

**Структура:**
- Overlay (фон з затемненням)
- Контентна картка (центрована)
- Іконка 🍽️
- Заголовок
- Короткий текст (1-2 речення)
- Кнопка дії

**Стилі:** `style.css` (рядки 2923-2990)
- Прості переходи (opacity, transform)
- Без складних анімацій
- Адаптивний дизайн (max-width: 400px, padding)

---

## 3. Поведінка кнопки

**При натисканні кнопки "Додати перший прийом їжі":**

1. Зберігаємо `localStorage.setItem('firstLaunch', 'false')`
2. Ховаємо onboarding (`classList.add('hidden')`)
3. Переходимо на вкладку "Їжа" (`showSection('food')`)
4. Скролимо до форми (через 300ms для плавності)

---

## 4. Інтеграція в поточний код

### Де він встраивается:

**В DOMContentLoaded:** `app.js` (STEP 9)

```javascript
// STEP 9: Перший запуск (простий onboarding)
if (typeof initFirstLaunchOnboarding === 'function') {
  initFirstLaunchOnboarding();
}

// STEP 10: Основний онбординг (якщо потрібно)
if (typeof initOnboarding === 'function') {
  initOnboarding(); // Не показується, якщо firstLaunch !== 'false'
}
```

### Порядок виконання:

1. **STEP 0-8**: Ініціалізація додатку (тема, DOM, state, навігація, UI)
2. **STEP 9**: Перевірка першого запуску → показує простий onboarding (якщо потрібно)
3. **STEP 10**: Основний onboarding (пропускається, якщо це перший запуск)

### Взаємодія з основним onboarding:

**В `initOnboarding()`:** `app.js` (рядки 6267-6271)

```javascript
function initOnboarding() {
  // Перевіряємо, чи це перший запуск
  const firstLaunch = localStorage.getItem('firstLaunch');
  if (firstLaunch !== 'false') {
    // Якщо перший запуск - основний onboarding не показуємо
    return;
  }
  // ... решта логіки основного onboarding
}
```

**Логіка:**
- Якщо це перший запуск → показується тільки простий onboarding
- Якщо це не перший запуск, але основний onboarding не пройдено → показується основний onboarding (якщо потрібно)

---

## 5. Безпека та обробка помилок

✅ **Перевірки:**
- Перевірка DOM перед використанням
- Перевірка `safeGet()` для отримання елементів
- Try/catch навколо всієї логіки
- Обробка помилок через `handleUIError()`

✅ **Graceful degradation:**
- Якщо DOM елементи не знайдені → onboarding не показується (не ламає додаток)
- Якщо `localStorage` недоступний → onboarding показується щоразу (не критично)

---

## 6. Як не ламає існуючий UI

1. **Окремий overlay**: `first-launch-overlay` не конфліктує з `onboarding-overlay`
2. **Інший z-index**: `z-index: 9999` (основний onboarding має `z-index: 10000`)
3. **Не заважає основним функціям**: показується тільки при першому запуску
4. **Не блокує додаток**: якщо щось пішло не так, onboarding просто не показується

---

## 7. Приклад використання

**Перший запуск:**
1. Користувач відкриває додаток
2. Бачить простий onboarding з текстом та кнопкою
3. Натискає "Додати перший прийом їжі"
4. Переходить на вкладку "Їжа"
5. `firstLaunch` зберігається як `'false'` в localStorage

**Наступні запуски:**
1. Користувач відкриває додаток
2. `firstLaunch === 'false'` → простий onboarding не показується
3. Додаток працює як зазвичай

---

## 8. Тестування

**Для перевірки першого запуску:**
```javascript
// В консолі браузера:
localStorage.removeItem('firstLaunch');
// Перезавантажити сторінку → onboarding повинен показатися
```

**Для перевірки наступних запусків:**
```javascript
localStorage.setItem('firstLaunch', 'false');
// Перезавантажити сторінку → onboarding не повинен показуватися
```

---

## Висновок

✅ Простий onboarding додано  
✅ Показується тільки один раз  
✅ Не ламає існуючий UI  
✅ Безпечно інтегровано в поточний код  
✅ Мінімальний UI без складних анімацій

