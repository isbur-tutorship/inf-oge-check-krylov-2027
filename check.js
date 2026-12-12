'use strict';

const STORAGE_KEY = 'krylov-2027-check';

function normalizeAnswer(value) {
  return String(value).trim().toUpperCase().replace(/Ё/g, 'Е').replace(/\s+/g, '');
}

function canonicalNumber(value) {
  let text = normalizeAnswer(value).replace(/,/g, '.');
  if (text.endsWith('.')) text = text.slice(0, -1);
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) return text;
  const negative = text.startsWith('-');
  const unsigned = text.replace(/^[+-]/, '');
  const parts = unsigned.split('.');
  const whole = parts[0].replace(/^0+(?=\d)/, '');
  const fraction = (parts[1] || '').replace(/0+$/, '');
  let result = fraction ? whole + '.' + fraction : whole;
  if (result === '' || result === '.') result = '0';
  return negative && result !== '0' ? '-' + result : result;
}

function separatorNumbers(input) {
  const tokens = String(input)
    .replace(/,/g, ' ')
    .split(/[^0-9.]+/)
    .filter(Boolean)
    .map((token) => token.replace(/\.+$/, ''));
  if (tokens.length !== 3 || tokens.some((token) => !/^\d+(?:\.\d+)?$/.test(token))) return null;
  return tokens;
}

function decimalNumbers(input) {
  const chunks = String(input)
    .split(/[^0-9,.]+/)
    .map((chunk) => chunk.replace(/^,+|,+$/g, ''))
    .filter(Boolean);
  const numbers = [];
  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index];
    if (/^\d+(?:\.\d+)?$/.test(chunk)) {
      numbers.push(chunk);
      continue;
    }
    if (/^\d+,\d+$/.test(chunk)) {
      numbers.push(chunk.replace(',', '.'));
      continue;
    }
    const bits = chunk.split(',').filter(Boolean);
    if (chunk.includes('.') && bits.length > 1 && bits.every((bit) => /^\d+(?:\.\d+)?$/.test(bit))) {
      numbers.push(...bits);
      continue;
    }
    return null;
  }
  if (numbers.length !== 3) return null;
  return numbers;
}

function canonicalRatio(value) {
  const numbers = separatorNumbers(value) || decimalNumbers(value);
  if (!numbers) return null;
  const canonical = numbers.map(canonicalNumber);
  if (canonical.some((item) => !/^\d+(?:\.\d+)?$/.test(item))) return null;
  canonical.sort((left, right) => Number(left) - Number(right));
  return canonical.join(':');
}

function showPanel(name) {
  document.getElementById('pending').hidden = name !== 'pending';
  document.getElementById('unavailable').hidden = name !== 'unavailable';
  document.getElementById('result').hidden = name !== 'result';
  if (name !== 'result') {
    document.getElementById('answers').replaceChildren();
    document.getElementById('score').textContent = '';
    document.getElementById('variant-label').textContent = '';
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
    const task14 = data && data.task14;
    if (task14 !== undefined) {
      if (!Array.isArray(task14) || task14.length !== 3) return null;
      if (!task14.every((item) => typeof item === 'string')) return null;
    }
    return { variant, answers, task14: task14 || ['', '', ''] };
  } catch (error) {
    return null;
  }
}

function appendAnswer(label, entered, ok) {
  const item = document.createElement('li');
  item.className = ok ? 'answer ok' : 'answer bad';

  const meta = document.createElement('div');
  meta.className = 'meta';
  const title = document.createElement('span');
  title.textContent = label;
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
  if (embedded && typeof embedded === 'object') {
    return { part1: embedded, task14: window.TASK14_HASHES || null };
  }
  try {
    const response = await fetch('hashes.json', { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (data.part1) return { part1: data.part1, task14: data.task14 || null };
    return { part1: data, task14: null };
  } catch (error) {
    return null;
  }
}

async function renderResult(payload) {
  const table = await loadHashes();
  const row = table && table.part1 && table.part1[String(payload.variant)];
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
    appendAnswer('Задание ' + task, entered, ok);
  }

  const row14 = table.task14 && table.task14[String(payload.variant)];
  let total = 12;
  if (table.task14) {
    if (!Array.isArray(row14) || row14.length !== 3) {
      const text = document.getElementById('unavailable-text');
      text.textContent = 'Не удалось загрузить файл с хешами. Проверка сейчас невозможна.';
      showPanel('unavailable');
      return;
    }
    total = 15;
    for (let part = 1; part <= 3; part += 1) {
      const entered = payload.task14[part - 1];
      const canonical = part === 3 ? canonicalRatio(entered) : canonicalNumber(entered);
      const ok = canonical !== null && (await sha256Hex(
        'krylov-2027|' + payload.variant + '|14.' + part + '|' + canonical
      )) === row14[part - 1];
      if (ok) correct += 1;
      appendAnswer('Задание 14, пункт ' + part, entered, ok);
    }
  }

  document.getElementById('variant-label').textContent = String(payload.variant);
  document.getElementById('score').textContent = 'Верно: ' + correct + ' из ' + total;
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
