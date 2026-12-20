import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('membership printing rejects blank values and preserves entered text', async () => {
  const html = await readFile(new URL('../membership-application.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const fields = Object.fromEntries(['full-name', 'email', 'phone', 'address', 'comments'].map(id => [
    id, { value: id === 'comments' ? '  ' : id, error: '', setCustomValidity(error) { this.error = error; } }
  ]));
  const outputs = Object.keys(fields).map(id => ({ dataset: { printFor: id }, textContent: '' }));
  const listeners = {};
  const form = {
    addEventListener(type, fn) { listeners[type] = fn; },
    querySelectorAll() { return Object.values(fields); },
    reportValidity() { return Object.values(fields).every(field => !field.error); }
  };
  let printCalls = 0;
  const window = {
    addEventListener(type, fn) { listeners[type] = fn; },
    print() { printCalls += 1; }
  };
  const document = {
    getElementById(id) { return id === 'membership-application' ? form : fields[id]; },
    querySelectorAll() { return outputs; }
  };
  runInNewContext(script, { window, document });

  listeners.submit({ preventDefault() {} });
  assert.equal(printCalls, 0);
  assert.ok(fields.comments.error);
  fields.comments.value = 'First line\nSecond line';
  listeners.input({ target: fields.comments });
  listeners.submit({ preventDefault() {} });
  assert.equal(printCalls, 1);
  listeners.beforeprint();
  assert.equal(outputs.at(-1).textContent, 'First line\nSecond line');
});
