import { describe, expect, it } from 'vitest';
import type { NaturalInputContext } from '../../types/naturalInput';
import { parseNaturalInput } from '../naturalInputParser';

/** Tuesday. */
const TODAY = new Date(2026, 11, 22, 14, 5);
const TODAY_ISO = '2026-12-22';
const TOMORROW_ISO = '2026-12-23';
const FRIDAY_ISO = '2026-12-25';
const SATURDAY_ISO = '2026-12-26';

function parse(input: string, overrides: Partial<NaturalInputContext> = {}) {
  return parseNaturalInput(input, { locale: 'en', today: TODAY, collectionNames: [], archivedCollectionNames: [], dismissed: [], ...overrides });
}

const parsePt = (input: string, overrides: Partial<NaturalInputContext> = {}) => parse(input, { locale: 'pt-BR', ...overrides });

const recognised = (result: ReturnType<typeof parse>) => result.spans.map(({ kind, text }) => [kind, text]);

const NOTHING = { tagNames: [] };

describe('parseNaturalInput', () => {
  it('recognises every part of a full sentence', () => {
    const input = 'call anna on friday at 6 pm @calls !!';
    const result = parse(input, { collectionNames: ['Work', 'Calls'] });

    expect(result.title).toBe('call anna');
    expect(result.fields).toEqual({
      dueDate: FRIDAY_ISO,
      dueTime: '18:00',
      collectionName: 'Calls',
      priority: 2,
      tagNames: [],
    });
    expect(result.spans).toEqual([
      { kind: 'date', start: 10, end: 19, text: 'on friday' },
      { kind: 'time', start: 20, end: 27, text: 'at 6 pm' },
      { kind: 'collection', start: 28, end: 34, text: '@calls' },
      { kind: 'priority', start: 35, end: 37, text: '!!' },
    ]);
  });

  it('recognises every part of a full sentence in Portuguese', () => {
    const result = parsePt('Ligar para Ana na sexta às 15h30 por 1h em ligações #família p1', { collectionNames: ['Ligações'] });

    expect(result.title).toBe('Ligar para Ana');
    expect(result.fields).toEqual({
      dueDate: FRIDAY_ISO,
      dueTime: '15:30',
      durationMinutes: 60,
      collectionName: 'Ligações',
      tagNames: ['família'],
      priority: 1,
    });
  });

  it('returns plain text untouched apart from surplus spaces', () => {
    expect(parse('  buy   milk ')).toEqual({ spans: [], title: 'buy milk', fields: NOTHING });
    expect(parse('')).toEqual({ spans: [], title: '', fields: NOTHING });
  });

  it('indexes spans into the raw input when lowercasing would change its length', () => {
    const input = 'İİİ meet Friday';
    const [span] = parse(input).spans;
    expect(input.slice(span.start, span.end)).toBe('Friday');
    expect(parse(input).title).toBe('İİİ meet');
  });

  describe('date', () => {
    it.each([
      ['today', TODAY_ISO],
      ['tomorrow', TOMORROW_ISO],
      ['yesterday', '2026-12-21'],
      ['friday', FRIDAY_ISO],
      ['on Friday', FRIDAY_ISO],
      ['next tuesday', '2026-12-29'],
      ['in 3 days', FRIDAY_ISO],
      ['next week', '2026-12-29'],
    ])('en: %s', (phrase, dueDate) => {
      const result = parse(`plan ${phrase} trip`);
      expect(recognised(result)).toEqual([['date', phrase]]);
      expect(result.title).toBe('plan trip');
      expect(result.fields).toEqual({ ...NOTHING, dueDate });
    });

    it.each([
      ['hoje', TODAY_ISO],
      ['amanhã', TOMORROW_ISO],
      ['ontem', '2026-12-21'],
      ['na sexta', FRIDAY_ISO],
      ['na sexta-feira', FRIDAY_ISO],
      ['no sábado', SATURDAY_ISO],
      ['próximo sábado', SATURDAY_ISO],
      ['próxima segunda-feira', '2026-12-28'],
      ['na próxima semana', '2026-12-29'],
      ['em 3 dias', FRIDAY_ISO],
    ])('pt-BR: %s', (phrase, dueDate) => {
      const result = parsePt(`planejar ${phrase} viagem`);
      expect(recognised(result)).toEqual([['date', phrase]]);
      expect(result.title).toBe('planejar viagem');
      expect(result.fields).toEqual({ ...NOTHING, dueDate });
    });

    it.each(['fix mondays list', "review friday's notes", 'mail bob@today.com', 'read https://x.com/today'])(
      'leaves "%s" alone',
      (input) => {
        expect(parse(input)).toEqual({ spans: [], title: input, fields: NOTHING });
      },
    );

    it('does not take a preposition from the end of another word', () => {
      expect(parse('buy melon friday').title).toBe('buy melon');
    });

    it('uses the first date and keeps later ones in the title', () => {
      const result = parse('friday prep for monday meeting');
      expect(recognised(result)).toEqual([['date', 'friday']]);
      expect(result.title).toBe('prep for monday meeting');
    });

    it('ignores an offset too large to be a date', () => {
      expect(parse('ship in 9999999 days').spans).toEqual([]);
      expect(parse('ship in 99999999999999 days').spans).toEqual([]);
    });
  });

  describe('repeat', () => {
    it.each([
      ['every day', { type: 'daily', interval: 1 }, TODAY_ISO],
      ['every week', { type: 'weekly', interval: 1 }, TODAY_ISO],
      ['every month', { type: 'monthly', interval: 1 }, TODAY_ISO],
      ['every friday', { type: 'weekly', interval: 1, weekdays: [5] }, FRIDAY_ISO],
    ])('en: %s', (phrase, recurrenceRule, dueDate) => {
      const result = parse(`stretch ${phrase}`);
      expect(recognised(result)).toEqual([['repeat', phrase]]);
      expect(result.title).toBe('stretch');
      expect(result.fields).toEqual({ ...NOTHING, recurrenceRule, dueDate });
    });

    it.each([
      ['todo dia', { type: 'daily', interval: 1 }, TODAY_ISO],
      ['todo dia 15', { type: 'monthly', interval: 1, dayOfMonth: 15 }, '2027-01-15'],
      ['toda semana', { type: 'weekly', interval: 1 }, TODAY_ISO],
      ['todo domingo', { type: 'weekly', interval: 1, weekdays: [0] }, '2026-12-27'],
      ['toda sexta', { type: 'weekly', interval: 1, weekdays: [5] }, FRIDAY_ISO],
      ['todo mês', { type: 'monthly', interval: 1 }, TODAY_ISO],
    ])('pt-BR: %s', (phrase, recurrenceRule, dueDate) => {
      const result = parsePt(`pagar ${phrase}`);
      expect(recognised(result)).toEqual([['repeat', phrase]]);
      expect(result.title).toBe('pagar');
      expect(result.fields).toEqual({ ...NOTHING, recurrenceRule, dueDate });
    });

    it('starts on the last day of a month that is shorter than the typed one', () => {
      expect(parsePt('pagar todo dia 31', { today: new Date(2026, 3, 15) }).fields).toEqual({
        ...NOTHING, recurrenceRule: { type: 'monthly', interval: 1, dayOfMonth: 31 }, dueDate: '2026-04-30',
      });
    });

    it('reads a day no month has as every day', () => {
      const result = parsePt('pagar todo dia 40');
      expect(result.title).toBe('pagar 40');
      expect(result.fields.recurrenceRule).toEqual({ type: 'daily', interval: 1 });
    });

    it('starts on a date typed next to it', () => {
      expect(parse('water plants every week tomorrow').fields).toMatchObject({
        recurrenceRule: { type: 'weekly', interval: 1 },
        dueDate: TOMORROW_ISO,
      });
    });

    it('keeps its first occurrence when a time is typed too', () => {
      expect(parse('standup every friday at 9am').fields).toMatchObject({ dueDate: FRIDAY_ISO, dueTime: '09:00' });
    });
  });

  describe('time', () => {
    it.each([
      ['at 3pm', '15:00'],
      ['at 6 PM', '18:00'],
      ['at 12am', '00:00'],
      ['at 12pm', '12:00'],
      ['at 3:45pm', '15:45'],
      ['at 15:30', '15:30'],
      ['15:30', '15:30'],
      ['9:05', '09:05'],
    ])('en: %s', (phrase, dueTime) => {
      const result = parse(`lunch ${phrase}`);
      expect(recognised(result)).toEqual([['time', phrase]]);
      expect(result.title).toBe('lunch');
      expect(result.fields).toEqual({ ...NOTHING, dueTime, dueDate: TODAY_ISO });
    });

    it.each([
      ['às 15h', '15:00'],
      ['às 15h30', '15:30'],
      ['às 9:05', '09:05'],
      ['15:30', '15:30'],
    ])('pt-BR: %s', (phrase, dueTime) => {
      const result = parsePt(`almoço ${phrase}`);
      expect(recognised(result)).toEqual([['time', phrase]]);
      expect(result.title).toBe('almoço');
      expect(result.fields).toEqual({ ...NOTHING, dueTime, dueDate: TODAY_ISO });
    });

    it.each(['look at 15', 'meet at 25:00', 'meet at 13pm', 'meet at 10:75', 'shift 15:30-16:30', 'ratio 1:15:30'])(
      'leaves "%s" alone',
      (input) => {
        expect(parse(input).spans).toEqual([]);
      },
    );

    it('uses the typed date', () => {
      expect(parse('lunch at 1pm tomorrow').fields).toEqual({ ...NOTHING, dueTime: '13:00', dueDate: TOMORROW_ISO });
    });
  });

  describe('duration', () => {
    it.each([
      ['for 30min', 30],
      ['for 1h', 60],
      ['for 1h30', 90],
    ])('en: %s', (phrase, durationMinutes) => {
      const result = parse(`read ${phrase}`);
      expect(recognised(result)).toEqual([['duration', phrase]]);
      expect(result.title).toBe('read');
      expect(result.fields).toEqual({ ...NOTHING, durationMinutes });
    });

    it.each([
      ['por 30min', 30],
      ['por 1h', 60],
      ['por 1h30', 90],
    ])('pt-BR: %s', (phrase, durationMinutes) => {
      const result = parsePt(`ler ${phrase}`);
      expect(recognised(result)).toEqual([['duration', phrase]]);
      expect(result.fields).toEqual({ ...NOTHING, durationMinutes });
    });

    it('accepts up to a day, the most the API stores', () => {
      expect(parse('fast for 24h').fields.durationMinutes).toBe(1440);
      expect(parse('fast for 25h').spans).toEqual([]);
      expect(parse('fast for 0min').spans).toEqual([]);
    });
  });

  describe('deadline', () => {
    it.each([
      ['by fri', FRIDAY_ISO],
      ['by friday', FRIDAY_ISO],
      ['deadline fri', FRIDAY_ISO],
      ['deadline tomorrow', TOMORROW_ISO],
      ['by next tuesday', '2026-12-29'],
    ])('en: %s', (phrase, deadlineDate) => {
      const result = parse(`send report ${phrase}`);
      expect(recognised(result)).toEqual([['deadline', phrase]]);
      expect(result.title).toBe('send report');
      expect(result.fields).toEqual({ ...NOTHING, deadlineDate });
    });

    it.each([
      ['prazo sexta', FRIDAY_ISO],
      ['até sexta', FRIDAY_ISO],
      ['até sex', FRIDAY_ISO],
      ['até sáb', SATURDAY_ISO],
      ['até amanhã', TOMORROW_ISO],
    ])('pt-BR: %s', (phrase, deadlineDate) => {
      const result = parsePt(`enviar relatório ${phrase}`);
      expect(recognised(result)).toEqual([['deadline', phrase]]);
      expect(result.title).toBe('enviar relatório');
      expect(result.fields).toEqual({ ...NOTHING, deadlineDate });
    });

    it('needs the keyword for a short weekday', () => {
      expect(parse('fri report').spans).toEqual([]);
    });

    it('needs a date after the keyword', () => {
      expect(parse('stand by the door').spans).toEqual([]);
    });

    it('sits next to a due date', () => {
      expect(parse('draft tomorrow by friday').fields).toEqual({
        ...NOTHING,
        dueDate: TOMORROW_ISO,
        deadlineDate: FRIDAY_ISO,
      });
    });

    it('takes a time typed right after it as the deadline time', () => {
      const result = parse('send report by friday at 5pm');
      expect(recognised(result)).toEqual([['deadline', 'by friday at 5pm']]);
      expect(result.fields).toEqual({ ...NOTHING, deadlineDate: FRIDAY_ISO, deadlineTime: '17:00' });
    });

    it('reads a time alone after the keyword as today', () => {
      const result = parsePt('enviar relatório até 17:00');
      expect(result.title).toBe('enviar relatório');
      expect(result.fields).toEqual({ ...NOTHING, deadlineDate: TODAY_ISO, deadlineTime: '17:00' });
    });
  });

  describe('collection', () => {
    const collectionNames = ['My', 'My Project', 'Saúde', 'bulletplanner.org'];

    it.each([
      ['@my-project', 'My Project'],
      ['@myproject', 'My Project'],
      ['in my project', 'My Project'],
      ['@MY_PROJECT', 'My Project'],
      ['@my', 'My'],
      ['@saude', 'Saúde'],
      ['@bulletplanner.org', 'bulletplanner.org'],
    ])('en: %s', (phrase, collectionName) => {
      const result = parse(`write spec ${phrase}`, { collectionNames });
      expect(recognised(result)).toEqual([['collection', phrase]]);
      expect(result.title).toBe('write spec');
      expect(result.fields).toEqual({ ...NOTHING, collectionName });
    });

    it('pt-BR: em nome', () => {
      const result = parsePt('marcar consulta em saude amanhã', { collectionNames });
      expect(recognised(result)).toEqual([['collection', 'em saude'], ['date', 'amanhã']]);
      expect(result.fields.collectionName).toBe('Saúde');
    });

    it.each([
      ['@garden', 'garden'],
      ['@Jardim_2', 'Jardim_2'],
      ['@ação-2026', 'ação-2026'],
      ['@сад', 'сад'],
      ['@friday', 'friday'],
      ['@mystery', 'mystery'],
    ])('reads %s, which no collection is called, as a new one', (phrase, collectionName) => {
      const result = parse(`buy seeds ${phrase}, today`, { collectionNames });
      expect(recognised(result)).toEqual([['collection', phrase], ['date', 'today']]);
      expect(result.fields).toEqual({ ...NOTHING, collectionName, dueDate: TODAY_ISO });
    });

    it('reads only one word as the name of a new one', () => {
      const result = parse('call @nowhere in space', { collectionNames });
      expect(recognised(result)).toEqual([['collection', '@nowhere']]);
      expect(result.title).toBe('call in space');
    });

    it.each([
      'meet @ noon', 'see @2026', 'see @20-26', 'ask @-ana', "read @ana's notes", 'open @planner.org', 'read x.com/@ana', 'eat in space',
      `ask @${'a'.repeat(121)}`,
    ])('reads no new collection in "%s"', (input) => {
      expect(parse(input, { collectionNames })).toEqual({ spans: [], title: input, fields: NOTHING });
    });

    it.each([
      ['call @ana @my', '@my', 'call @ana'],
      ['call @ana in my project', 'in my project', 'call @ana'],
      ['call ana @my-', '@my', 'call ana -'],
    ])('prefers one that exists to a new one in "%s"', (input, phrase, title) => {
      const result = parse(input, { collectionNames });
      expect(recognised(result)).toEqual([['collection', phrase]]);
      expect(result.title).toBe(title);
    });

    it('takes a new one once the one that exists is undone', () => {
      const result = parse('review @my notes @garden', { collectionNames, dismissed: [{ kind: 'collection', text: '@my' }] });
      expect(result.fields.collectionName).toBe('garden');
      expect(result.title).toBe('review @my notes');
    });

    it.each(['call @old-plans', 'call @Saúde2'])('leaves the name of an archived one in "%s" alone', (input) => {
      expect(parse(input, { collectionNames, archivedCollectionNames: ['Old Plans', 'saude 2'] })).toEqual({
        spans: [],
        title: input,
        fields: NOTHING,
      });
    });

    it.each(['email ana@example.com', 'email ana@example'])('does not read "%s" as a collection', (input) => {
      expect(parse(input, { collectionNames: ['Example', 'example.com'] })).toEqual({
        spans: [],
        title: input,
        fields: NOTHING,
      });
    });

    it('does not match part of a longer word', () => {
      expect(parse('call mystery in mylar', { collectionNames }).spans).toEqual([]);
    });

    it('uses the first one typed', () => {
      const result = parse('call @my @saude', { collectionNames });
      expect(result.fields.collectionName).toBe('My');
      expect(result.title).toBe('call @saude');
    });
  });

  describe('tag', () => {
    it.each(['en', 'pt-BR'] as const)('%s: takes every tag, known or not', (locale) => {
      const result = parse('buy milk #home #loja_2, #follow-up', { locale });
      expect(recognised(result)).toEqual([['tag', '#home'], ['tag', '#loja_2'], ['tag', '#follow-up']]);
      expect(result.fields.tagNames).toEqual(['home', 'loja_2', 'follow-up']);
    });

    it('lists a repeated tag once, ignoring case and accents', () => {
      const result = parse('run #Saúde #saude');
      expect(result.spans).toHaveLength(2);
      expect(result.title).toBe('run');
      expect(result.fields.tagNames).toEqual(['Saúde']);
    });

    it.each(['learn c# basics', 'rename a#b', 'meet # noon', 'say #日本'])('leaves "%s" alone', (input) => {
      expect(parse(input)).toEqual({ spans: [], title: input, fields: NOTHING });
    });

    it.each(['review PR #630', 'review #630-631', 'close #630, then rest'])('leaves the number in "%s" alone', (input) => {
      expect(parse(input)).toEqual({ spans: [], title: input, fields: NOTHING });
    });

    it.each([
      ['#q4', 'q4'],
      ['#2fa', '2fa'],
      ['#630_', '630_'],
    ])('takes %s, which is more than a number', (phrase, tagName) => {
      const result = parse(`plan ${phrase}`);
      expect(recognised(result)).toEqual([['tag', phrase]]);
      expect(result.fields.tagNames).toEqual([tagName]);
    });

    it('takes a word that is also a collection as a tag', () => {
      const result = parse('buy milk #home', { collectionNames: ['Home'] });
      expect(result.fields).toEqual({ tagNames: ['home'] });
    });
  });

  describe('priority', () => {
    it.each([
      ['!!!', 1],
      ['p1', 1],
      ['!!', 2],
      ['P2', 2],
      ['!', 3],
      ['p3', 3],
    ])('%s', (token, priority) => {
      for (const result of [parse(`fix ${token} bug`), parsePt(`fix ${token} bug`)]) {
        expect(recognised(result)).toEqual([['priority', token]]);
        expect(result.title).toBe('fix bug');
        expect(result.fields).toEqual({ ...NOTHING, priority });
      }
    });

    it.each(['Wow!', 'fix p10', 'fix p4', 'fix !!!!', 'fix (p1)'])('leaves "%s" alone', (input) => {
      expect(parse(input)).toEqual({ spans: [], title: input, fields: NOTHING });
    });

    it('uses the last one typed and clears them all from the title', () => {
      const result = parse('!!! fix bug p3');
      expect(result.title).toBe('fix bug');
      expect(result.fields.priority).toBe(3);
    });
  });

  describe('overlaps', () => {
    it.each([
      ['pay rent every friday', 'en', [['repeat', 'every friday']]],
      ['pay rent by friday', 'en', [['deadline', 'by friday']]],
      ['pagar toda sexta', 'pt-BR', [['repeat', 'toda sexta']]],
      ['pagar até sexta', 'pt-BR', [['deadline', 'até sexta']]],
      ['meet #friday', 'en', [['tag', '#friday']]],
    ] as const)('%s', (input, locale, expected) => {
      const result = parse(input, { locale });
      expect(recognised(result)).toEqual(expected);
    });

    it('prefers a known collection to the weekday inside its name', () => {
      const result = parse('ideas in friday club', { collectionNames: ['Friday Club'] });
      expect(recognised(result)).toEqual([['collection', 'in friday club']]);
      expect(result.fields).toEqual({ ...NOTHING, collectionName: 'Friday Club' });
    });
  });

  describe('dismissal', () => {
    it('leaves the text in the title and the field unset', () => {
      const result = parse('call anna on Friday !!', { dismissed: [{ kind: 'date', text: 'on friday' }] });
      expect(result.title).toBe('call anna on Friday');
      expect(result.fields).toEqual({ ...NOTHING, priority: 2 });
    });

    it('does not offer a weaker reading of the dismissed text', () => {
      const result = parse('pay rent every friday', { dismissed: [{ kind: 'repeat', text: 'every friday' }] });
      expect(result).toEqual({ spans: [], title: 'pay rent every friday', fields: NOTHING });
    });

    it('only covers the dismissed kind and text', () => {
      const result = parse('pay rent every friday', { dismissed: [{ kind: 'date', text: 'friday' }] });
      expect(recognised(result)).toEqual([['repeat', 'every friday']]);
    });

    it('hands the field to the next candidate', () => {
      const result = parse('prep for monday meeting friday', { dismissed: [{ kind: 'date', text: 'monday' }] });
      expect(result.title).toBe('prep for monday meeting');
      expect(result.fields.dueDate).toBe(FRIDAY_ISO);
    });
  });
});

describe('parseNaturalInput, "ter" in pt-BR', () => {
  it('reads "ter" as the verb when another word follows it', () => {
    const result = parsePt('esperar até ter resposta');

    expect(result.spans).toEqual([]);
    expect(result.title).toBe('esperar até ter resposta');
  });

  it('reads "ter" as Tuesday when no word follows it', () => {
    expect(recognised(parsePt('entregar até ter'))).toEqual([['deadline', 'até ter']]);
    expect(recognised(parsePt('entregar até ter @casa', { collectionNames: ['Casa'] }))).toEqual([
      ['deadline', 'até ter'],
      ['collection', '@casa'],
    ]);
  });
});
