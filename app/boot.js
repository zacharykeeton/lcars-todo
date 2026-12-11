// Start-up: fetch the template and the shared data, then mount the app.
import { mount } from './runtime.js';
import { store } from './store.js';
import { settings } from './settings.js';
import { Component } from './logic.js';

const root = document.getElementById('dc-root');
try {
  const [template] = await Promise.all([
    fetch('app/view.html', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('app/view.html: HTTP ' + r.status); return r.text(); }),
    store.init(),
  ]);
  store.attach(await mount(root, { Logic: Component, template, props: settings }));
} catch (e) {
  console.error(e);
  root.innerHTML = '<div style="padding:24px;font:600 20px/1.4 \'Antonio\',sans-serif;letter-spacing:.06em;color:#CC6666">Cannot start<div id="why" style="margin:8px 0 16px;font-weight:400;font-size:15px;color:#9999CC;text-transform:none"></div><button onclick="location.reload()" style="height:44px;padding:0 22px;border:none;border-radius:0 22px 22px 0;background:#FF9900;color:#000;font:600 15px \'Antonio\',sans-serif;letter-spacing:.04em;cursor:pointer">Retry</button></div>';
  root.querySelector('#why').textContent = String(e?.message || e) + '. Is the dev server running?';
}
