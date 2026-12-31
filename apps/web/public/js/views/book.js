import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { refreshMe } from '../app.js';
import { t } from '../i18n.js';
import { w } from '../expense-words.js';
import { b } from '../book-words.js';
import { carPhoto } from '../visuals.js';
import { $, busy, confirmBox, fail, toast } from '../ui.js';
import { carLabel, empty } from '../components.js';
import { watchForm } from '../form.js';
import { pushOn, pushState } from '../push.js';
import * as c from '../book-components.js';
import {
  byUrgency,
  checkEntry,
  checkReminder,
  dueState,
  estimateKm,
  staleReading,
  addMonths,
  isPaper,
  papers,
  parseKm,
  planFor,
  readLine,
  today,
} from '../domain/car-book.mjs';

const FIRST = 8; // entries on show before "all"
// The page that is being written: it survives a change of language, and can be started from another screen.
let writing = null;
export const startWriting = (car, draft) => {
  writing = { car, draft, key: null };
};

/** Shows what is understood while the line is typed, and hands it over when it is sent. */
export function mountQuick(root, onLine) {
  const form = $('[data-quick]', root);
  if (!form) return;
  const read = () => readLine(form.line.value, today());
  form.addEventListener('input', () => {
    $('.read', form).innerHTML = form.line.value.trim() ? String(c.readBack(read())) : '';
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const d = read();
    if (!form.line.value.trim()) return form.line.focus();
    // Something we have no name for keeps the driver's own.
    onLine(d.topic || !d.label ? d : { ...d, topic: 'other' });
  });
}
const wordOf = err =>
  err.code === 'KM_BACKWARDS' && err.fields?.nearKm
    ? b.backwards(Number(err.fields.nearKm), c.dayWords(err.fields.nearOn))
    : '';

export async function book({ params, query, reload }) {
  const car = store.garage.find(x => x.id === params.id);
  if (!car) throw Object.assign(new Error('missing'), { code: 'NOT_FOUND', status: 404 });
  const [data, alerts] = await Promise.all([api.book(car.id), pushState().catch(() => 'unsupported')]);
  const { odometer, reminders, entries, spent } = data,
    day = today(),
    km = staleReading(odometer, day) ? null : (estimateKm(odometer, day)?.km ?? null),
    dated = reminders.some(r => dueState(r, odometer, day).on),
    missing = Object.keys(papers).filter(k => !reminders.some(r => r.topic === k)),
    [year] = [...new Set(spent.map(x => x.year))],
    link = data.share && `${location.origin}/car/${data.share}`;
  return {
    title: b.title,
    body: html`<div class="wrap split book">
      <div class="stack">
        <div class="bookhead">
          <div><p class="muted">${b.title}</p><h1>${carLabel(car)}</h1></div>
          ${carPhoto(car, { eager: true, personal: true })}
        </div>
        <a class="textlink" href="/garage/${car.id}/expenses">${w.title}</a>
        <div class="stack" data-start-entry>${c.quickLine()} ${c.topicChips()}</div>
        <div data-writing></div>
        <section class="section">
          <h2>${b.next}</h2><p class="small muted">${w.personal}</p>
          ${
            reminders.length
              ? c.dueList(byUrgency(reminders, odometer, day), odometer)
              : html`<p class="muted">${b.nextNoneBody}</p>`
          }
          ${
            missing.length
              ? html`<div class="chips wrapped" role="group" aria-label="${b.papers}">
                  ${missing.map(k => html`<button type="button" data-topic="${k}">+ ${planFor(k)[store.lang]}</button>`)}
                </div>`
              : ''
          }
        </section>
        <section class="section">
          <h2>${b.history}</h2>
          ${
            entries.length
              ? html`<ul class="rows booklog">${entries.slice(0, FIRST).map(e => c.entryRow(e))}</ul>
                  ${
                    entries.length > FIRST
                      ? html`<details><summary class="textlink">${b.allNext(entries.length)}</summary><ul class="rows booklog">${entries.slice(FIRST).map(e => c.entryRow(e))}</ul></details>`
                      : ''
                  }`
              : empty(b.historyNone, b.historyNoneBody, '', 'air_filter')
          }
        </section>
      </div>
      <div class="stack">
        <div data-odobox>${c.odometerCard(odometer)}</div>
        ${
          year
            ? c.spentCard(
                year,
                spent.filter(x => x.year === year),
              )
            : ''
        }
        ${c.tellBox(alerts, car.id, dated)} ${c.shareBox(link, !!navigator.share)}
      </div>
    </div>`,
    mount(root) {
      const box = $('[data-writing]', root),
        key = history.state?.key;
      c.drive(root);
      c.drawBars(root);
      const done = async said => {
        writing = null;
        await refreshMe().catch(() => {}); // the home screen shows the same reminders
        await reload();
        toast(said);
      };
      const act = (button, work, said) =>
        busy(button, async () => {
          try {
            await work();
          } catch (e) {
            return fail(e);
          }
          await done(said);
        });

      /** Opens the form with everything that is known: what was typed, and what was chosen last time. */
      const write = (d, { still = false } = {}) => {
        const label = d.topic === 'other' ? (d.label ?? '') : '',
          last = reminders.find(r => r.topic === d.topic && r.label === label),
          before = entries.some(e => e.topic === d.topic && e.label === label);
        const draft = {
          cost: null,
          on: null,
          ...d,
          everyKm: d.everyKm ?? last?.everyKm ?? null,
          everyMonths: d.everyMonths ?? last?.everyMonths ?? null,
          asked: !!last || before || !!d.everyKm || !!d.everyMonths,
        };
        writing = { car: car.id, draft: d, key };
        root.querySelector('[data-start-entry]').hidden = !!d.orderId;
        box.innerHTML = c.entryForm(draft, km).s;
        mountEntry(draft);
        if (still) return;
        box.scrollIntoView({ block: 'start', behavior: 'smooth' });
        const form = $('form', box);
        [form.label, form.dueOn, form.km].find(i => i && !i.value)?.focus({ preventScroll: true });
      };
      const typed = form => {
        const x = Object.fromEntries(new FormData(form));
        return {
          ...writing.draft,
          ...(x.km && { km: parseKm(x.km) }),
          ...(x.on && { on: x.on }),
          ...(x.note && { note: x.note }),
        };
      };
      function mountEntry(d) {
        const form = $('form', box);
        form.addEventListener('click', e => {
          if (e.target.closest('[data-cancel]')) {
            writing = null;
            box.innerHTML = '';
            root.querySelector('[data-start-entry]').hidden = false;
            $('#line', root).focus();
          } else if (e.target.closest('[data-retopic]')) write({ ...typed(form), topic: null });
        });
        if (!d.topic) {
          form.addEventListener('change', e => write({ ...typed(form), topic: e.target.value }));
          return;
        }
        const paper = isPaper(d.topic),
          asks = !!$('#remind', form);
        const check = x => {
          if (paper) return checkReminder({ ...x, everyMonths: planFor(d.topic).months[0] }, today());
          const { value, errors } = checkEntry(x, today());
          if (asks && x.everyKm === undefined && x.everyMonths === undefined) errors.remind = 'REMIND_CHOICE';
          return { value, errors };
        };
        const watch = watchForm(form, {
          labels: paper
            ? { dueOn: b.untilDay, cost: b.cost }
            : {
                label: b.whatLabel,
                on: b.day,
                km: b.kmField,
                cost: b.cost,
                ...(asks && { remind: b.remind }),
              },
          groups: { everyKm: 'remind', everyMonths: 'remind' },
          title: b.fix,
          check,
        });
        form.addEventListener('submit', e => {
          e.preventDefault();
          if (!watch.ready()) return;
          const values = watch.values(),
            { value } = check(values);
          busy($('.btn.wide', form), async () => {
            try {
              if (paper)
                await api.setReminder(car.id, { ...values, everyMonths: planFor(d.topic).months[0] });
              else await api.addEntry(car.id, d.orderId ? { ...values, orderId: d.orderId } : values);
            } catch (err) {
              if (err.fields) watch.mark(err.fields);
              const said = wordOf(err);
              if (said) $('#km-e', form).textContent = said;
              return err.fields ? undefined : fail(err);
            }
            $('[data-quick]', root).reset();
            await done(sayWhen(value, odometer));
          });
        });
      }
      mountQuick(root, write);
      root.addEventListener('click', click);
      function click(e) {
        const on = s => e.target.closest(s);
        const topic = on('[data-topic]');
        if (topic) return write({ topic: topic.dataset.topic });
        const again = on('[data-done]');
        if (again) return write({ topic: again.dataset.done, label: again.dataset.label });
        const forget = on('[data-forget]');
        if (forget) {
          const r = reminders.find(x => x.id === forget.dataset.forget);
          return confirmBox(b.dropSure(c.topicName(r)), b.drop).then(
            yes => yes && act(forget, () => api.removeReminder(car.id, r.id), b.dropped),
          );
        }
        const erase = on('[data-erase]');
        if (erase) {
          const x = entries.find(y => y.id === erase.dataset.erase);
          return confirmBox(b.removeSure(c.topicName(x)), b.remove).then(
            yes => yes && act(erase, () => api.removeEntry(car.id, x.id), b.removed),
          );
        }
        if (on('[data-odo]')) return askKm();
        const share = on('[data-share]');
        if (share) return act(share, () => api.shareCar(car.id), b.linkOn.replace(':', ''));
        if (on('[data-send]'))
          return void navigator.share({ title: b.shared.title, url: link }).catch(() => {});
        if (on('[data-copy]')) return copy();
        const stop = on('[data-unshare]');
        if (stop)
          return confirmBox(b.stopLinkSure, b.stopLink).then(
            yes => yes && act(stop, () => api.unshareCar(car.id), b.linkStopped),
          );
        const tell = on('[data-tell]');
        if (tell)
          return busy(tell, async () => {
            try {
              (await pushOn()) === 'on'
                ? (toast(t.tellMeOn), await reload())
                : toast(t.desk.alertsIs.denied, true);
            } catch (err) {
              fail(err);
            }
          });
      }
      async function copy() {
        $('#link', root).select();
        try {
          await navigator.clipboard.writeText(link);
        } catch {
          document.execCommand('copy'); // the box is selected; old browsers copy that
        }
        toast(b.copied);
      }
      function askKm() {
        const odo = $('[data-odobox]', root);
        odo.innerHTML = html`<section class="panel">${c.odometerForm(km)}</section>`.s;
        const form = $('form', odo);
        form.newKm.select();
        $('[data-cancel]', form).addEventListener('click', () => {
          odo.innerHTML = c.odometerCard(odometer).s;
        });
        const watch = watchForm(form, {
          labels: { newKm: b.newKm },
          title: b.fix,
          check: x => ({ errors: parseKm(x.newKm) === null ? { newKm: 'INVALID_KM' } : {} }),
        });
        form.addEventListener('submit', e => {
          e.preventDefault();
          if (!watch.ready()) return;
          busy($('.btn', form), async () => {
            try {
              await api.setOdometer(car.id, parseKm(form.newKm.value));
            } catch (err) {
              if (!err.fields) return fail(err);
              watch.mark({ newKm: err.code });
              const said = wordOf(err);
              if (said) $('#newKm-e', form).textContent = said;
              return;
            }
            await done(b.updated);
          });
        });
      }
      if (query.get('odometer') === '1') {
        history.replaceState(history.state, '', location.pathname);
        askKm();
        requestAnimationFrame(() => root.querySelector('#newKm')?.scrollIntoView({ block: 'center' }));
      }
      // Started on another screen, or open before the language changed.
      if (writing?.car === car.id && (writing.key === null || writing.key === key))
        write(writing.draft, { still: writing.key === key });
      return () => root.removeEventListener('click', click);
    },
  };
}
/** What the driver is told after saving: the day to expect us, when there is one. */
function sayWhen(v, odometer) {
  const dueOn = v.dueOn ?? (v.everyMonths ? addMonths(v.on, v.everyMonths) : null),
    dueKm = v.everyKm && v.km !== null ? v.km + v.everyKm : null;
  if (!dueOn && !dueKm) return b.saved;
  const { on } = dueState(
    { dueOn, dueKm, everyKm: v.everyKm ?? null, everyMonths: v.everyMonths ?? null },
    odometer,
    today(),
  );
  return on && on > today() ? b.savedUntil(c.dayWords(on)) : b.saved;
}
