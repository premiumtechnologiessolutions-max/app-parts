import { addDays, dueState, nameOfTopic } from '../../../packages/domain/src/car-book.mjs';

const words = {
  ar: {
    about: 'التاريخ تقريبي، حسب كم بتسوق.',
    car: c => `${c.makeAr ?? c.make} ${c.modelAr ?? c.model} ${c.year}`,
  },
  en: {
    about: 'The day is an estimate from how much you drive.',
    car: c => `${c.make} ${c.model} ${c.year}`,
  },
};
const plain = s => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/** Lines of a calendar file hold 75 bytes at most. An Arabic letter is two, and is never cut in half. */
function fold(line) {
  const out = [''];
  for (const c of line) {
    if (Buffer.byteLength(out.at(-1) + c) > 73) out.push(' ');
    out[out.length - 1] += c;
  }
  return out.join('\r\n');
}
/**
 * The car's reminders as a calendar file, for phones that will not take notifications: every phone has a calendar.
 * Each one rings at nine in the morning, three days before. One that cannot be dated is left out.
 */
export function calendar({ car, odometer, reminders, lang, day }) {
  const w = words[lang],
    date = d => d.replaceAll('-', ''),
    stamp = date(day) + 'T000000Z';
  const events = reminders.flatMap(r => {
    const due = dueState(r, odometer, day);
    if (!due.on) return [];
    const on = due.on > day ? due.on : addDays(day, 1);
    return [
      'BEGIN:VEVENT',
      `UID:${r.id}@961-auto-parts`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${date(on)}`,
      `DTEND;VALUE=DATE:${date(addDays(on, 1))}`,
      `SUMMARY:${plain(`${nameOfTopic(r, lang)} - ${w.car(car)}`)}`,
      ...(due.about ? [`DESCRIPTION:${plain(w.about)}`] : []),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${plain(nameOfTopic(r, lang))}`,
      'TRIGGER:-P2DT15H',
      'END:VALARM',
      'END:VEVENT',
    ];
  });
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//961 Auto Parts//Car book//EN',
      'CALSCALE:GREGORIAN',
      ...events,
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  );
}
