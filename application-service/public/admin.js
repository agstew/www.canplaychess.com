'use strict';

const login = document.getElementById('login-form');
const dashboard = document.getElementById('dashboard');
const list = document.getElementById('applications');
const status = document.getElementById('status');
let page = 0;

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401) {
      dashboard.hidden = true;
      login.hidden = false;
    }
    throw new Error(data.error || 'Request failed.');
  }
  return data;
}

function showError(error) {
  status.textContent = error.message || 'The request failed. Please try again.';
}

async function refresh() {
  const result = await request(`/api/admin/applications?page=${page}`);
  list.replaceChildren();
  document.getElementById('previous').hidden = page === 0;
  document.getElementById('next').hidden = !result.hasMore;
  if (!result.applications.length) list.textContent = 'No applications.';
  for (const application of result.applications) {
    const card = document.createElement('section');
    card.className = 'application';
    const details = document.createElement('p');
    details.textContent = `${application.name} — ${application.email} — ${application.status} — ${new Date(application.createdAt).toLocaleString()}`;
    const photo = document.createElement('a');
    photo.href = `/api/admin/applications/${encodeURIComponent(application._id)}/photo`;
    photo.textContent = 'Download photo';
    card.append(details, photo);
    for (const [label, value] of [['Approve', 'approved'], ['Reject', 'rejected'], ['Delete', 'delete']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', async () => {
        if (value === 'delete' && !window.confirm('Delete this application and its photo permanently?')) return;
        button.disabled = true;
        try {
          const options = value === 'delete'
            ? { method: 'DELETE' }
            : { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: value }) };
          const result = await request(`/api/admin/applications/${encodeURIComponent(application._id)}`, options);
          await refresh();
          status.textContent = result.message;
        } catch (error) {
          showError(error);
          button.disabled = false;
        }
      });
      card.append(button);
    }
    list.append(card);
  }
}

login.addEventListener('submit', async event => {
  event.preventDefault();
  const key = document.getElementById('admin-key');
  try {
    await request('/api/admin/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key.value })
    });
    key.value = '';
    login.hidden = true;
    dashboard.hidden = false;
    await refresh();
    status.textContent = 'Signed in.';
  } catch (error) {
    key.value = '';
    showError(error);
  }
});
document.getElementById('refresh').addEventListener('click', () => refresh().catch(showError));
document.getElementById('previous').addEventListener('click', () => {
  page -= 1;
  refresh().catch(showError);
});
document.getElementById('next').addEventListener('click', () => {
  page += 1;
  refresh().catch(showError);
});
document.getElementById('logout').addEventListener('click', async () => {
  try {
    await request('/api/admin/logout', { method: 'POST' });
    dashboard.hidden = true;
    list.replaceChildren();
    login.hidden = false;
    status.textContent = 'Signed out.';
  } catch (error) {
    showError(error);
  }
});
