// Keyboard marking, with no page or network code, so it can be tested on its own.
// The screen always shows: what the server last said, plus what is still waiting to be saved.
(function (root) {
  const split = s => { const m = /^(.*?)0*(\d+)$/.exec(s); return m ? [m[1], m[2]] : null; };
  const tidy = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

  class Marking {
    constructor({ students, marks = [], waiting = [], newId = () => crypto.randomUUID(), changed = () => {} }) {
      this.students = students.map(s => ({ ...s, key: split(tidy(s.roll)) }));
      this.byRoll = new Map(this.students.map(s => [s.roll, s]));
      this.newId = newId; this.changed = changed;
      this.queue = waiting;      // marks not saved yet, oldest first
      this.text = '';            // what is being typed
      this.popup = null;         // { text, present, options, at } while a number is shared
      this.line = [];            // numbers typed while the popup is open
      this.recent = [];          // newest first
      this.undoable = [];
      this.setServer(marks);
    }
    setServer(marks) {
      const was = this.server; this.server = new Map(marks.map(([roll, p, by]) => [roll, { present: !!p, by }]));
      // Students who scanned since the last look, newest first.
      const fresh = marks.filter(([roll, p, by]) => p && by === 's' && this.byRoll.has(roll) && was?.get(roll)?.by !== 's').map(([roll]) => roll);
      if (fresh.length) this.scans = [...fresh, ...(this.scans || []).filter(r => !fresh.includes(r))];
    }

    /* What to show */
    // Everyone who scanned and is still present, newest first.
    get scanned() { return (this.scans || []).filter(r => this.of(r).present); }
    of(roll) {
      for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].roll === roll) return this.queue[i].show;
      return this.server.get(roll) || { present: false, by: null };
    }
    get count() { let n = 0; for (const s of this.students) if (this.of(s.roll).present) n++; return n; }
    // The whole number at the end of the roll: 12 finds ...012 but not ...112.
    // Letters before it narrow the search, such as cse12.
    find(text) {
      const k = split(tidy(text));
      return k ? this.students.filter(s => s.key && s.key[1] === k[1] && s.key[0].endsWith(k[0])) : [];
    }
    get absent() { return /^\s*-/.test(this.text); }
    get found() { return this.find(this.text); }

    /* Keys */
    type(text) {
      // A pasted or fast "12,13," is taken one number at a time.
      const parts = text.split(/[,\n]/);
      for (const p of parts.slice(0, -1)) { this.text = p; this.enter(true); }
      this.text = parts[parts.length - 1].slice(0, 20);
      this.changed();
    }
    enter(comma = false) {
      const text = this.text.trim();
      if (text && text !== '-') {
        this.text = '';
        if (this.popup) this.line.push(text); else { this.take(text); this.next(); }
      } else if (this.popup && !comma && this.popup.at >= 0) this.choose(this.popup.at);
      this.changed();
    }
    // Nobody is selected until an arrow is pressed, so a quick Enter can't pick the wrong student.
    move(by) {
      const p = this.popup; if (!p) return;
      const n = p.options.length;
      p.at = p.at < 0 ? (by > 0 ? 0 : n - 1) : (p.at + by + n) % n;
      this.changed();
    }
    choose(i) {
      const p = this.popup, s = p && p.options[i]; if (!s) return;
      this.popup = null; this.mark(s.roll, p.present); this.next(); this.changed();
    }
    escape() {
      if (this.popup) { this.note(this.popup.text, 'Skipped'); this.popup = null; this.next(); } else this.text = '';
      this.changed();
    }
    take(text) {
      const present = !text.startsWith('-'), options = this.find(text);
      if (!options.length) this.note(text, 'Not found');
      else if (options.length === 1) this.mark(options[0].roll, present);
      else this.popup = { text, present, options, at: -1 };
    }
    next() { while (!this.popup && this.line.length) this.take(this.line.shift()); }
    note(text, status) { this.recent.unshift({ text, status }); this.recent.length = Math.min(this.recent.length, 30); }

    /* Marks */
    // Each student has one row in the list, which moves to the top when they are typed again.
    row(roll, id, again) { this.recent = [{ roll, name: this.byRoll.get(roll).name, id, again }, ...this.recent.filter(r => r.roll !== roll)].slice(0, 30); }
    mark(roll, present) {
      const now = this.of(roll);
      // Nothing to change, so nothing is saved. Never marked at all is not the same as absent.
      if (now.by && now.present === present) { this.row(roll, this.recent.find(r => r.roll === roll)?.id, true); return this.changed(); }
      const m = { id: this.newId(), roll, present, show: { present, by: 'p' }, before: now };
      this.queue.push(m); this.undoable.push(m);
      this.row(roll, m.id, false);
      this.changed();
    }
    undo() {
      const m = this.undoable.pop(); if (!m) return null;
      this.queue.push({ id: this.newId(), roll: m.roll, present: false, undoes: m.id, show: m.before });
      // The row goes back to that student's mark before this one, or leaves the list.
      const was = this.undoable.filter(x => x.roll === m.roll).pop();
      this.recent = was ? this.recent.map(r => (r.roll === m.roll ? { ...r, id: was.id, again: false } : r)) : this.recent.filter(r => r.roll !== m.roll);
      this.changed();
      return m;
    }

    /* Saving */
    batch(max = 200) { return this.queue.slice(0, max).map(({ id, roll, present, undoes }) => ({ id, roll, present, ...(undoes ? { undoes } : {}) })); }
    saved(batch, marks) { const ids = new Set(batch.map(m => m.id)); this.queue = this.queue.filter(m => !ids.has(m.id)); this.setServer(marks); this.changed(); }
    get busy() { return this.popup ? 'popup' : this.line.length ? 'line' : this.text.trim() ? 'typing' : null; }
  }
  if (typeof module === 'object') module.exports = Marking; else root.Marking = Marking;
})(this);
