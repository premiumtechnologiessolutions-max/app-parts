import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { busy, confirmBox, fail, toast } from '../ui.js';
import { carLabel } from '../components.js';
import { w } from '../expense-words.js';
import { today, isDay, planFor } from '../domain/car-book.mjs';
import { expenseKinds, expenseCsv, totals, expenseValue, parseExpense } from '../domain/expenses.mjs';

// One in-memory draft. A language switch keeps the value and retry id without persisting financial input.
let draft;
const price = (amount, currency) =>
  html`<bdi class="ledger-value" dir="ltr">${expenseValue(amount, currency)} ${currency}</bdi>`;
const summary = rows => {
  const sums = totals(rows);
  return rows.length ? ['USD', 'LBP'].map(k => (sums[k] ? price(sums[k], k) : '')) : w.noCost;
};
const category = r => (r.source === 'book' ? planFor(r.category)[store.lang] : w.categories[r.category]);
const option = (key, label, selected) =>
  html`<option value="${key}" ${selected ? html`selected` : ''}>${label}</option>`;
const inMonth = (month, day) => (month === day.slice(0, 7) ? day : month + '-01');

export async function expenses({ params, query, go, reload }) {
  const car = store.garage.find(c => c.id === params.id);
  if (!car) throw Object.assign(new Error('missing'), { code: 'NOT_FOUND', status: 404 });
  const day = today(),
    current = day.slice(0, 7),
    requested = query.get('month');
  const month =
    isDay(requested + '-01') && requested >= '1900-01' && requested <= current ? requested : current;
  const { summary: rows, entries, page, more } = await api.expenses(car.id, month, query.get('page'));
  const [year, m] = month.split('-').map(Number),
    monthly = rows.filter(r => r.month === month);
  const book = '/garage/' + car.id,
    path = book + '/expenses',
    url = (mo, p = 0) => path + '?month=' + mo + (p ? '&page=' + p : '');
  const months = w.monthLabels;
  return {
    title: w.title,
    body: html`<div class="wrap ledger">
 <a class="textlink" href="/garage">${w.back}</a>
 <div class="head"><h1>${w.title}</h1><a class="mycar" href="${book}">${carLabel(car)}</a></div>
 <button type="button" class="btn wide ledger-jump" data-jump>+ ${w.add}</button><div class="split"><div class="stack">
 <form data-no-draft data-period class="ledger-pair">
 <label>${w.month}<select class="input" name="month">${months.map((n, i) => option(i + 1, n, i + 1 === m))}</select></label>
 <label>${w.year}<select class="input" name="year">${Array.from({ length: Number(current.slice(0, 4)) - 1899 }, (_, i) => Number(current.slice(0, 4)) - i).map(y => option(y, y, y === year))}</select></label>
 <button class="btn plain">${w.all}</button></form>
 <section class="ledger-summary stack" data-summary><h2>${w.summary}</h2>
 <div><small>${months[m - 1]} ${year}</small><div class="ledger-amounts">${summary(monthly)}</div></div>
 <div><small>${w.year} ${year}</small><div class="ledger-amounts">${summary(rows)}</div></div>
 ${rows.length ? html`<button type="button" class="btn plain" data-csv>${w.csv}</button>` : ''}</section>
 ${monthly.length ? html`<ul class="rows">${monthly.map(r => html`<li class="ledger-line"><span>${category(r)}${r.source === 'book' ? html`<small class="muted">${w.book}</small>` : ''}</span>${price(r.amount, r.currency)}</li>`)}</ul>` : ''}
 </div>
 <div class="stack"><form class="panel stack" autocomplete="off" data-no-draft data-expense novalidate><h2>${w.add}</h2><p class="muted small">${w.note}</p>
 <label>${w.category}<select class="input" name="category">${expenseKinds.map(k => option(k, w.categories[k], false))}</select></label>
 <div class="ledger-pair"><label>${w.amount}<input class="input" data-amount name="amount" dir="ltr" maxlength="20" inputmode="decimal" required aria-describedby="expense-error"></label>
 <label>${w.currency}<select class="input" name="currency"><option>USD</option><option>LBP</option></select></label></div>
 <label>${w.on}<input type="date" class="input" name="on" min="1900-01-01" max="${day}" value="${inMonth(month, day)}" required aria-describedby="expense-error"></label>
 <p id="expense-error" class="error" role="alert" hidden></p><button class="btn wide">${w.save}</button></form>
 <a class="textlink" href="${book}">${w.editBook}</a></div></div>
 <section class="section"><h2>${w.history} · ${months[m - 1]} ${year}</h2>
 ${entries.length ? html`<ul class="rows">${entries.map(r => html`<li class="ledger-line"><span>${category(r)}<small class="muted"><bdi>${r.on}</bdi> ${r.source === 'book' ? w.book : ''}</small></span>${price(r.amount, r.currency)}${r.source === 'expense' ? html`<button class="textlink" data-remove-expense="${r.id}" aria-label="${w.delete} ${category(r)} ${r.on} ${expenseValue(r.amount, r.currency)} ${r.currency}">${w.delete}</button>` : ''}</li>`)}</ul>` : html`<p>${w.none}</p>`}
 <div class="actions">${page ? html`<a class="textlink" href="${url(month, page - 1)}">${w.prev}</a>` : ''}${more ? html`<a class="textlink" href="${url(month, page + 1)}">${w.next}</a>` : ''}</div></section>
 </div>`,
    mount(root) {
      const period = root.querySelector('[data-period]'),
        form = root.querySelector('[data-expense]'),
        error = form.querySelector('[role=alert]');
      const limitPeriod = () => {
        const fields = period.elements;
        const last = fields.year.value === current.slice(0, 4) ? Number(current.slice(5)) : 12;
        for (const o of fields.month.options) o.disabled = Number(o.value) > last;
        if (Number(fields.month.value) > last) fields.month.value = String(last);
      };
      period.elements.year.onchange = limitPeriod;
      limitPeriod();
      period.onsubmit = e => {
        e.preventDefault();
        const fields = period.elements,
          mo = fields.year.value + '-' + fields.month.value.padStart(2, '0');
        go(url(mo > current ? current : mo));
      };
      root.querySelector('[data-csv]')?.addEventListener('click', () => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([expenseCsv(rows)], { type: 'text/csv;charset=utf-8' }));
        link.download = '961-' + year + '.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      });
      const explain = (message, field) => {
        error.textContent = message;
        error.hidden = false;
        if (field) {
          field.setAttribute('aria-invalid', 'true');
          field.focus();
        }
      };
      root.querySelector('[data-jump]').onclick = () => {
        form.elements.category.focus({ preventScroll: true });
        form.scrollIntoView({ block: 'center' });
      };
      const key = history.state?.key;
      if (draft?.vehicle !== car.id || draft.key !== key)
        draft = { vehicle: car.id, key, id: crypto.randomUUID() };
      const currentDraft = draft;
      for (const [name, value] of Object.entries(draft.fields ?? {}))
        form.elements.namedItem(name).value = value;
      form.oninput = () => {
        currentDraft.fields = Object.fromEntries(new FormData(form));
      };
      const requestId = currentDraft.id;
      form.onsubmit = e => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        error.hidden = true;
        form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
        if (!parseExpense(data.amount, data.currency)) return explain(w.error, form.elements.amount);
        if (!isDay(data.on) || data.on > day || data.on < '1900-01-01')
          return explain(w.dateError, form.elements.on);
        busy(form.querySelector('button'), async () => {
          try {
            await api.addExpense(car.id, { ...data, id: requestId });
          } catch (err) {
            if (err.status === 422) return explain(w.error, form.elements.amount);
            return explain(w.unsure);
          }
          if (draft === currentDraft) draft = null;
          form.reset();
          const me = await api.me().catch(() => null);
          if (me) Object.assign(store, me);
          if (!form.isConnected) return;
          await go(url(data.on.slice(0, 7)), { replace: true });
          toast(w.saved);
        });
      };
      root.querySelectorAll('[data-remove-expense]').forEach(
        button =>
          (button.onclick = async () => {
            if (!(await confirmBox(w.ask, w.delete))) return;
            busy(button, async () => {
              try {
                await api.removeExpense(car.id, button.dataset.removeExpense);
              } catch (e) {
                return fail(e);
              }
              const me = await api.me().catch(() => null);
              if (me) Object.assign(store, me);
              if (entries.length === 1 && page) await go(url(month, page - 1), { replace: true });
              else await reload();
              toast(w.deleted);
            });
          }),
      );
      return () => {
        if ((location.pathname !== path || key !== history.state?.key) && draft === currentDraft)
          draft = null;
      };
    },
  };
}
