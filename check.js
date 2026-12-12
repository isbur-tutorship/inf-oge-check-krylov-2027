'use strict';

const STORAGE_KEY = 'krylov-2027-check';

function normalizeAnswer(value) {
  return String(value).trim().toUpperCase().replace(/Ё/g, 'Е').replace(/\s+/g, '');
}

function showPanel(name) {
  document.getElementById('pending').hidden = name !== 'pending';
  document.getElementById('unavailable').hidden = name !== 'unavailable';
  document.getElementById('result').hidden = name !== 'result';
  if (name !== 'result') {
    document.getElementById('answers').replaceChildren();
  }
}

function readPayload() {
  let raw = null;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    return null;
  }
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const variant = data && data.variant;
    const answers = data && data.answers;
    if (!Number.isInteger(variant) || variant < 1 || variant > 20) return null;
    if (!Array.isArray(answers) || answers.length !== 12) return null;
    if (!answers.every((item) => typeof item === 'string')) return null;
    return { variant, answers };
  } catch (error) {
    return null;
  }
}

function appendAnswer(task, entered, ok) {
  const item = document.createElement('li');
  item.className = ok ? 'answer ok' : 'answer bad';

  const meta = document.createElement('div');
  meta.className = 'meta';
  const title = document.createElement('span');
  title.textContent = 'Задание ' + task;
  const mark = document.createElement('span');
  mark.textContent = ok ? 'верно' : 'неверно';
  meta.append(title, mark);

  const value = document.createElement('p');
  value.className = 'value';
  value.textContent = entered.trim() === '' ? 'Ответ не введён' : entered;
  item.append(meta, value);
  document.getElementById('answers').append(item);
}

async function loadHashes() {
  const embedded = window.ANSWER_HASHES;
  if (embedded && typeof embedded === 'object') return embedded;
  try {
    const response = await fetch('hashes.json', { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || typeof data !== 'object') return null;
    return data;
  } catch (error) {
    return null;
  }
}

async function renderResult(payload) {
  const table = await loadHashes();
  const row = table && table[String(payload.variant)];
  if (!Array.isArray(row) || row.length !== 12) {
    const text = document.getElementById('unavailable-text');
    text.textContent = 'Не удалось загрузить файл с хешами. Проверка сейчас невозможна.';
    showPanel('unavailable');
    return;
  }

  let correct = 0;
  for (let task = 1; task <= 12; task += 1) {
    const entered = payload.answers[task - 1];
    const actual = await sha256Hex(
      'krylov-2027|' + payload.variant + '|' + task + '|' + normalizeAnswer(entered)
    );
    const ok = actual === row[task - 1];
    if (ok) correct += 1;
    appendAnswer(task, entered, ok);
  }

  document.getElementById('variant-label').textContent = String(payload.variant);
  document.getElementById('score').textContent = 'Верно: ' + correct + ' из 12';
  document.title = 'Результат проверки';
  showPanel('result');
}

async function startCheck(fromCache) {
  if (fromCache) {
    showPanel('unavailable');
    return;
  }
  const payload = readPayload();
  if (!payload) {
    showPanel('unavailable');
    return;
  }
  showPanel('pending');
  try {
    await renderResult(payload);
  } catch (error) {
    showPanel('unavailable');
  }
}

let checkStarted = false;

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    showPanel('unavailable');
    return;
  }
  if (checkStarted) return;
  checkStarted = true;
  startCheck(false);
});
