'use strict';

const STORAGE_KEY = 'krylov-2027-check';

const form = document.getElementById('answer-form');
const formError = document.getElementById('form-error');

form.addEventListener('submit', (event) => {
  event.preventDefault();
  formError.hidden = true;
  if (!form.reportValidity()) return;

  const variant = Number(document.getElementById('variant').value);
  const answers = [];
  for (let task = 1; task <= 12; task += 1) {
    answers.push(document.getElementById('task-' + task).value);
  }
  const task14 = [
    document.getElementById('task-14-1').value,
    document.getElementById('task-14-2').value,
    document.getElementById('task-14-3').value,
  ];

  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ variant, answers, task14 }));
  } catch (error) {
    formError.hidden = false;
    return;
  }

  window.location.href = 'check.html';
});
