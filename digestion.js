/* ============================
   DIGESTION STATE
   ============================ */

let digestionState = {
  lactaseDeficit: false,
  antibiotics: false,
  poisoning: false
};

/* ============================
   UI → STATE BINDING
   ============================ */

const lactaseToggle = document.getElementById("lactaseToggle");
const antibioticToggle = document.getElementById("antibioticToggle");
const poisonToggle = document.getElementById("poisonToggle");

if (lactaseToggle) {
  lactaseToggle.addEventListener("change", e => {
    digestionState.lactaseDeficit = e.target.checked;
  });
}

if (antibioticToggle) {
  antibioticToggle.addEventListener("change", e => {
    digestionState.antibiotics = e.target.checked;
  });
}

if (poisonToggle) {
  poisonToggle.addEventListener("change", e => {
    digestionState.poisoning = e.target.checked;
  });
}

/* ============================
   CORE DIGESTION FUNCTION
   ============================ */

function digestMeal(meal) {
  /*
    meal = {
      protein,
      fat,
      carbs,
      gi,
      lactose
    }
  */

  let absorption = 1.0;

  /* ---------- ПАТОЛОГІЧНІ СТАНИ ---------- */

  if (digestionState.antibiotics) {
    absorption -= 0.2;
  }

  if (digestionState.poisoning) {
    absorption -= 0.4;
  }

  if (digestionState.lactaseDeficit && meal.lactose) {
    absorption -= 0.3;
  }

  absorption = Math.max(absorption, 0.3);

  /* ---------- ВУГЛЕВОДИ → ГЛЮКОЗА ---------- */

  const absorbedCarbs = meal.carbs * absorption;

  const glucoseRise =
    (meal.gi / 100) *
    absorbedCarbs *
    1.8;

  state.glucose += glucoseRise;

  /* ---------- ЕНЕРГІЯ ---------- */

  state.energy += absorbedCarbs * 0.4;

  /* ---------- ОБМЕЖЕННЯ ---------- */

  state.glucose = Math.min(state.glucose, 180);
  state.energy = Math.min(state.energy, 100);

  /* ---------- ПОВІЛЬНЕ ЗНИЖЕННЯ (МЕТАБОЛІЗМ) ---------- */

  setTimeout(() => {
    state.glucose = Math.max(state.glucose - 6, 70);
    state.energy = Math.max(state.energy - 3, 0);
    updateUI();
  }, 4000);
}
