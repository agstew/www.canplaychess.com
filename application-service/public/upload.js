'use strict';

const form = document.getElementById('upload-form');
const status = document.getElementById('status');
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  status.textContent = 'Submitting...';
  try {
    const response = await fetch('/api/applications', { method: 'POST', body: new FormData(form) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Submission failed.');
    form.reset();
    status.textContent = result.message;
  } catch (error) {
    status.textContent = error.message || 'Could not submit. Please try again.';
  } finally {
    button.disabled = false;
  }
});
