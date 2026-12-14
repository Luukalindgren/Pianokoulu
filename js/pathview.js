// Oppimispolun näkymä. Sisältö ja suoritusehdot ovat moduulissa path.js.
import * as Path from './path.js';
import * as store from './storage.js';
import { listSongs } from './songs.js';
import { LEVELS } from './drill.js';
import { PATTERNS } from './rhythm.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** setView(v): vaihtaa välilehden. openSong(id): avaa kappaleen harjoitteluun. */
export function createPathView({ setView, openSong }) {
  const data = () => ({
    drillBest: store.load('drillBest', {}),
    rhythmBest: store.load('rhythmBest', {}),
    songBest: store.load('songBest', {}),
  });
  const names = () => ({
    level: LEVELS.map((L) => L.title),
    pattern: PATTERNS.map((p) => p.title),
    song: Object.fromEntries(listSongs().map((s) => [s.id, s.title])),
  });

  /** Avaa tehtävän harjoitus. Tila ja taso valitaan painamalla näkymän omia painikkeita. */
  function startTask(t) {
    if (t.kind === 'level') {
      setView('drill');
      const m = document.querySelector('#dModes button[data-mode=time]');
      if (m) m.click();
      const b = document.querySelector(`#dLevels button:nth-child(${t.level + 1})`);
      if (b) b.click();
    } else if (t.kind === 'rhythm') {
      setView('train');
      const k = document.querySelector('#tKind button[data-kind=rhythm]');
      if (k) k.click();
      const b = document.querySelector(`#rPatterns button:nth-child(${t.pattern + 1})`);
      if (b) b.click();
    } else if (t.kind === 'song') {
      setView('songs');
      openSong(t.id);
    }
  }

  function render() {
    const d = data();
    const nm = names();
    const skip = store.load('pathSkip', {});
    const state = Path.pathState(d, skip);
    const next = Path.nextTask(state);

    $('paFill').style.width = (Path.pathProgress(state) * 100).toFixed(1) + '%';
    const done = state.filter((s) => s.complete).length;
    $('paSummary').textContent = `${done} / ${state.length} oppituntia suoritettu.`;
    const nx = $('paNext');
    nx.innerHTML = '';
    if (next) {
      const L = Path.LESSONS[next.lesson];
      const t = L.tasks[next.task];
      const txt = el('div', 'panexttxt');
      txt.append(el('small', 'muted', `Seuraavaksi · ${next.lesson + 1}. ${L.title}`), el('b', '', Path.taskLabel(t, nm)), el('small', 'muted', 'Tavoite: ' + Path.goalLabel(t)));
      const go = el('button', 'primary', 'Aloita');
      go.addEventListener('click', () => startTask(t));
      nx.append(txt, go);
    } else {
      nx.append(el('b', '', 'Koko polku on suoritettu. Hienoa! Jatka kappaleiden ja kertauksen parissa.'));
    }

    const box = $('paLessons');
    box.innerHTML = '';
    Path.LESSONS.forEach((L, i) => {
      const st = state[i];
      const card = el('div', 'card panel lesson' + (st.open ? '' : ' locked') + (st.complete ? ' complete' : '') + (next && next.lesson === i ? ' current' : ''));
      const head = el('div', 'lhead');
      head.append(el('span', 'lnum', st.complete ? '✓' : String(i + 1)), el('h3', '', L.title), el('span', 'lcount muted', st.skipped ? 'ohitettu' : `${st.count}/${st.total}`));
      card.appendChild(head);
      if (!st.open) card.appendChild(el('p', 'muted lnote', 'Avautuu, kun edellinen oppitunti on suoritettu.'));
      card.appendChild(el('p', 'ltext', L.text));
      const list = el('ul', 'ltasks');
      L.tasks.forEach((t, k) => {
        const li = el('li', st.done[k] ? 'ok' : '');
        const score = Path.taskScore(t, d);
        const info = el('div', 'ltinfo');
        info.append(el('span', 'ltlabel', Path.taskLabel(t, nm)), el('small', 'muted', `Tavoite: ${Path.goalLabel(t)}` + (score !== null ? ` · paras ${score}${t.kind === 'song' ? ' %' : ''}` : '')));
        const go = el('button', 'iconbtn', st.done[k] ? 'Uudelleen' : 'Aloita');
        go.disabled = !st.open;
        go.addEventListener('click', () => startTask(t));
        li.append(el('span', 'ltcheck', st.done[k] ? '✓' : ''), info, go);
        list.appendChild(li);
      });
      card.appendChild(list);
      if (st.count < st.total) {
        const sk = el('button', 'linkbtn', st.skipped ? 'Peru ohitus' : 'Osaan jo tämän: ohita');
        sk.addEventListener('click', () => {
          const all = store.load('pathSkip', {});
          if (all[L.id]) delete all[L.id]; else all[L.id] = true;
          store.save('pathSkip', all);
          render();
        });
        card.appendChild(sk);
      }
      box.appendChild(card);
    });
  }

  return { render };
}
