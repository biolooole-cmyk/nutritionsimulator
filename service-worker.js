/* ============================
   SERVICE WORKER
   ============================ */

// DEV_MODE доступний через self (якщо config.js завантажився)
// Якщо недоступний - встановлюємо за замовчуванням
const DEV_MODE = (typeof self !== 'undefined' && self.DEV_MODE !== undefined) 
  ? self.DEV_MODE 
  : false;

const devLog = (typeof self !== 'undefined' && self.devLog) 
  ? self.devLog 
  : function() {}; // Пуста функція якщо недоступна

const devWarn = (typeof self !== 'undefined' && self.devWarn) 
  ? self.devWarn 
  : function() {};

const devError = (typeof self !== 'undefined' && self.devError) 
  ? self.devError 
  : function() { console.error(...arguments); }; // Все одно логуємо помилки

const CACHE_NAME = "nutrisim-v1";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./foods.js",
  "./digestion.js",
  "./charts.js",
  "./manifest.json"
];

self.addEventListener("install", event => {
  if (DEV_MODE) {
    devLog('[SW] Service Worker installing...');
  }
  
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      if (DEV_MODE) {
        devLog('[SW] Cache opened:', CACHE_NAME);
      }
      return cache.addAll(FILES_TO_CACHE);
    }).catch(error => {
      devError('[SW] Failed to cache files:', error);
      throw error;
    })
  );
});

self.addEventListener("fetch", event => {
  event.respondWith(
    caches.match(event.request).then(response => {
      if (DEV_MODE && response) {
        devLog('[SW] Serving from cache:', event.request.url);
      }
      return response || fetch(event.request).catch(error => {
        devError('[SW] Fetch failed:', event.request.url, error);
        throw error;
      });
    })
  );
});
