import Phaser from 'phaser';
import { isMuted, sfx, toggleMute, unlockAudio } from '../audio';
import { Campaign, type DayResult } from '../game/campaign';
import { writePaper, type Paper } from '../game/paper';
import { DAYS, IMPROVEMENTS } from '../sim/content';
import {
  BLOCK_SIDES,
  CORNERS,
  CROSSINGS,
  DRIVEWAYS,
  HUMPS,
  LIGHT_RADIUS,
  PLACES,
  POLES,
  SIDEWALK_GAPS,
  SIDE_STREETS,
  W,
  Y,
  streetCenter
} from '../sim/geometry';
import { controlOf, initialStreet, openSlots, type ItemId, type Slot } from '../sim/street';
import { CAUSES, CAUSE_TEXT, TICK, World, carRect, type Frog, type Turner } from '../sim/world';

type Mode = 'title' | 'paper' | 'plan' | 'run' | 'report' | 'end';
type Layer = 'ui' | 'panel' | 'paper';

interface Btn {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text: Phaser.GameObjects.Text;
  onClick: () => void;
  isOn?: () => boolean;
  isEnabled?: () => boolean;
  accent?: number;
  layer: Layer;
}

interface Splat {
  x: number;
  y: number;
  t: number;
}

const FONT = '"Press Start 2P", monospace';
const ZOOM = 4;
const hex = (s: string) => parseInt(s.slice(1), 16);
const money = (n: number) => '$' + n.toLocaleString('en-US');
const kcost = (n: number) => (n >= 1000 ? `$${n / 1000}K` : `$${n}`);
const clock = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.floor(min % 60);
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${m.toString().padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

const COL = {
  bg: 0x0b0d17,
  bar: 0x14172a,
  barLine: 0x2c3157,
  asphalt: 0x2a2a33,
  parking: 0x32323c,
  sidewalk: 0x9a9aa6,
  sidewalkDark: 0x7f7f8c,
  curb: 0xc8c8d2,
  filler: 0x3b4060,
  white: 0xf2f2f2,
  yellow: 0xf2c94c,
  paper: 0xefe6cf,
  ink: '#1d1b16',
  text: '#e8e8f0',
  dim: '#8a8fb0',
  good: '#7ddc4a',
  bad: '#ff5d5d',
  gold: '#f2c94c'
};

const DEPTH: Record<Layer, { g: number; t: number }> = { ui: { g: 10, t: 12 }, panel: { g: 20, t: 22 }, paper: { g: 30, t: 32 } };

export class StreetScene extends Phaser.Scene {
  private campaign!: Campaign;
  private world!: World;
  private demo: World | null = null;
  private mode: Mode = 'title';
  private tool: ItemId | null = null;
  private shopOpen = false;
  private speedMult = 1;
  private paused = false;
  private acc = 0;
  private debug = false;
  private selectedFrog: number | null = null;
  private splats: Splat[] = [];
  private eventIdx = 0;
  private ticker: { text: string; color: string }[] = [];
  private lastResult: DayResult | null = null;
  private buttons: Btn[] = [];
  private modeTexts: Phaser.GameObjects.Text[] = [];
  private flash = 0;
  private paper: Paper | null = null;
  private paperPage = 0;
  private replaying = false;

  private gStatic!: Phaser.GameObjects.Graphics;
  private gDyn!: Phaser.GameObjects.Graphics;
  private gNight!: Phaser.GameObjects.Graphics;
  private gGlow!: Phaser.GameObjects.Graphics;
  private gDebug!: Phaser.GameObjects.Graphics;
  private gSlots!: Phaser.GameObjects.Graphics;
  private gUi!: Phaser.GameObjects.Graphics;
  private gPanel!: Phaser.GameObjects.Graphics;
  private gPaper!: Phaser.GameObjects.Graphics;

  private tHudL!: Phaser.GameObjects.Text;
  private tHudC!: Phaser.GameObjects.Text;
  private tHudR!: Phaser.GameObjects.Text;
  private tHelp!: Phaser.GameObjects.Text;
  private tTick1!: Phaser.GameObjects.Text;
  private tTick2!: Phaser.GameObjects.Text;
  private tCard!: Phaser.GameObjects.Text;
  private tSigns: Phaser.GameObjects.Text[] = [];
  private tLabels: Phaser.GameObjects.Text[] = [];
  private panel: { x: number; y: number; w: number; h: number } | null = null;

  constructor() {
    super('Street');
  }

  // ---------------------------------------------------------------- setup
  create() {
    const cam = this.cameras.main;
    cam.setZoom(ZOOM);
    cam.centerOn(W / 2, 135);
    cam.setBackgroundColor(COL.bg);

    this.gStatic = this.add.graphics().setDepth(0);
    this.gDyn = this.add.graphics().setDepth(2);
    this.gNight = this.add.graphics().setDepth(3);
    this.gGlow = this.add.graphics().setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
    this.gDebug = this.add.graphics().setDepth(5);
    this.gSlots = this.add.graphics().setDepth(6);
    this.gUi = this.add.graphics().setDepth(DEPTH.ui.g);
    this.gPanel = this.add.graphics().setDepth(DEPTH.panel.g);
    this.gPaper = this.add.graphics().setDepth(DEPTH.paper.g);

    this.tHudL = this.txt(4, 4, '', 6).setDepth(11);
    this.tHudC = this.txt(W / 2, 4, '', 6).setOrigin(0.5, 0).setDepth(11);
    this.tHudR = this.txt(W - 4, 4, '', 6).setOrigin(1, 0).setDepth(11);
    this.tHelp = this.txt(4, 251, '', 6, COL.dim).setDepth(11).setWordWrapWidth(472).setLineSpacing(3);
    this.tTick1 = this.txt(4, 251, '', 6).setDepth(11);
    this.tTick2 = this.txt(4, 261, '', 6, COL.dim).setDepth(11);
    this.tCard = this.txt(8, 19, '', 6).setDepth(13).setLineSpacing(3);

    this.drawLabels();

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => this.onPointer(p));
    const kb = this.input.keyboard;
    if (kb) {
      kb.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'D', () => (this.debug = !this.debug));
      kb.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'SPACE', () => {
        if (this.mode === 'run') this.paused = !this.paused;
      });
      kb.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'ONE', () => this.setSpeed(1));
      kb.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'TWO', () => this.setSpeed(2));
      kb.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'THREE', () => this.setSpeed(4));
      kb.on(Phaser.Input.Keyboard.Events.KEY_DOWN + 'ESC', () => {
        if (this.mode === 'plan') {
          this.shopOpen = false;
          this.tool = null;
          this.setMode('plan');
        }
      });
    }

    this.newCampaign();
    this.setMode('title');
  }

  private txt(x: number, y: number, s: string, size: number, color = COL.text) {
    return this.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, resolution: ZOOM });
  }

  /** A text that lives only for the current mode. */
  private mtxt(x: number, y: number, s: string, size: number, color = COL.text, depth = 22) {
    const t = this.txt(x, y, s, size, color).setDepth(depth);
    this.modeTexts.push(t);
    return t;
  }

  private newCampaign() {
    this.campaign = new Campaign();
    this.rebuildPreview();
  }

  private rebuildPreview() {
    this.world = new World(this.campaign.dayIndex, this.campaign.snapshotStreet(), this.campaign.seed);
    this.splats = [];
    this.eventIdx = 0;
    this.ticker = [];
    this.selectedFrog = null;
    this.drawStatic(this.campaign.street);
  }

  // ---------------------------------------------------------------- modes & buttons
  private clearButtons() {
    for (const b of this.buttons) b.text.destroy();
    this.buttons = [];
    for (const t of this.modeTexts) t.destroy();
    this.modeTexts = [];
  }

  private button(id: string, x: number, y: number, w: number, h: number, label: string, onClick: () => void, opts: Partial<Btn> = {}) {
    const layer = opts.layer ?? 'ui';
    const text = this.txt(x + w / 2, y + h / 2 + 0.5, label, 6).setOrigin(0.5, 0.5).setDepth(DEPTH[layer].t + 1);
    const b: Btn = { id, x, y, w, h, text, onClick, layer, ...opts };
    this.buttons.push(b);
    return b;
  }

  private setMode(mode: Mode) {
    this.mode = mode;
    this.clearButtons();
    this.panel = null;
    this.tHelp.setText('');
    this.tTick1.setText('');
    this.tTick2.setText('');
    for (const t of this.tLabels) t.setVisible(mode !== 'paper');

    if (mode === 'title') return this.showTitle();
    if (mode === 'paper') return this.showPaper();
    if (mode === 'plan') return this.showPlan();
    if (mode === 'run') return this.showRun();
    if (mode === 'report') return this.showReport();
    if (mode === 'end') return this.showEnd();
  }

  // ---- title
  private showTitle() {
    this.demo = new World(3, initialStreet(), 7);
    for (let i = 0; i < 30 * 25; i++) this.demo.step(); // start mid-morning with traffic flowing
    this.drawStatic(initialStreet());
    const shadow = (x: number, y: number, s: string, size: number) => {
      this.mtxt(x + 1, y + 1, s, size, '#000000', 21).setOrigin(0.5, 0).setAlign('center').setLineSpacing(8);
      return this.mtxt(x, y, s, size, COL.gold, 22).setOrigin(0.5, 0).setAlign('center').setLineSpacing(8);
    };
    shadow(W / 2, 46, 'NO FROGS DIED\nON SATURDAY', 20);
    this.mtxt(W / 2, 124, 'A street safety game', 8, '#ffffff').setOrigin(0.5, 0);
    this.mtxt(W / 2, 140, 'Design the road. Keep every frog alive.', 6, '#c9cbe0').setOrigin(0.5, 0);
    this.mtxt(W / 2, 214, 'v0.3 test build: 15 improvements, turning traffic, the morning paper', 5, COL.dim).setOrigin(0.5, 0);
    this.mtxt(W / 2, 176, 'TAP TO START', 8, '#ffffff').setOrigin(0.5, 0);
    this.button('start', 0, 14, W, 216, '', () => {
      unlockAudio();
      sfx.buy();
      this.demo = null;
      this.rebuildPreview();
      this.setMode('paper');
    });
  }

  // ---- paper
  private showPaper() {
    if (!this.replaying) {
      this.paper = writePaper(this.campaign);
      this.paperPage = 0;
    }
    this.replaying = false;
    this.renderPaperPage();
  }

  private renderPaperPage() {
    for (const t of this.modeTexts) t.destroy();
    this.modeTexts = [];
    for (const b of this.buttons) b.text.destroy();
    this.buttons = [];
    const p = this.paper!;
    const D = 31;
    this.mtxt(W / 2, 6, 'THE LILY PAD LEDGER', 16, COL.ink, D).setOrigin(0.5, 0);
    this.mtxt(W / 2, 27, `${p.edition}  -  MAIN STREET'S PAPER OF RECORD  -  25 CENTS`, 5, '#5a5346', D).setOrigin(0.5, 0);

    if (this.paperPage === 0) {
      this.mtxt(W / 2, 40, p.headline, 10, COL.ink, D).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(456);
      this.mtxt(W / 2, 58, p.subhead, 6, '#3d382d', D).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(440).setLineSpacing(3);
      const cols: [string, string][] = [
        ['TRAFFIC', p.traffic],
        ['CITY HALL', p.cityHall],
        ['TODAY', p.events]
      ];
      cols.forEach(([h, body], i) => {
        const x = 10 + i * 156;
        this.mtxt(x, 82, h, 7, COL.ink, D);
        this.mtxt(x, 96, body, 5, '#2b2820', D).setWordWrapWidth(146).setLineSpacing(3);
      });
      this.mtxt(W / 2, 222, p.goal, 6, '#8a1c1c', D).setOrigin(0.5, 0);
      const n = p.obits.length;
      this.button('obits', 10, 242, 150, 18, n ? `OBITUARIES (${n})` : 'OBITUARIES', () => {
        sfx.click();
        this.paperPage = 1;
        this.renderPaperPage();
      }, { layer: 'paper', accent: 0x5a5346 });
    } else {
      const per = 4;
      const pages = Math.max(1, Math.ceil(p.obits.length / per));
      const pi = this.paperPage - 1;
      this.mtxt(W / 2, 40, `OBITUARIES${pages > 1 ? `  (${pi + 1} OF ${pages})` : ''}`, 10, COL.ink, D).setOrigin(0.5, 0);
      if (!p.obits.length) {
        this.mtxt(W / 2, 120, p.obitNote, 8, COL.ink, D).setOrigin(0.5, 0);
      }
      p.obits.slice(pi * per, pi * per + per).forEach((o, i) => {
        const x = 10 + (i % 2) * 234;
        const y = 58 + Math.floor(i / 2) * 90;
        this.mtxt(x, y, `${o.name.toUpperCase()}, ${o.age}`, 7, COL.ink, D);
        this.mtxt(x, y + 12, `${o.line} ${o.detail}`, 5, '#2b2820', D).setWordWrapWidth(222).setLineSpacing(3);
        this.mtxt(x + 4, y + 52, `CAUSE: ${o.cause}`, 5, '#8a1c1c', D).setWordWrapWidth(214);
        this.mtxt(x + 4, y + 62, `FIX: ${o.fix}`, 5, '#1f5b2e', D).setWordWrapWidth(214).setLineSpacing(2);
      });
      this.button('front', 10, 242, 110, 18, '< FRONT PAGE', () => {
        sfx.click();
        this.paperPage = 0;
        this.renderPaperPage();
      }, { layer: 'paper', accent: 0x5a5346 });
      if (pi + 1 < pages) {
        this.button('more', 126, 242, 90, 18, 'MORE >', () => {
          sfx.click();
          this.paperPage++;
          this.renderPaperPage();
        }, { layer: 'paper', accent: 0x5a5346 });
      }
    }
    this.button('shop', 330, 242, 140, 18, 'TO THE STREET >>', () => {
      sfx.click();
      this.setMode('plan');
    }, { layer: 'paper', accent: 0x2f9e44 });
  }

  // ---- plan
  private showPlan() {
    this.button('shopbtn', 4, 233, 64, 14, this.shopOpen ? 'CLOSE' : 'SHOP', () => {
      sfx.click();
      this.shopOpen = !this.shopOpen;
      this.tool = null;
      this.setMode('plan');
    }, { isOn: () => this.shopOpen });
    if (this.tool) {
      const def = IMPROVEMENTS.find((i) => i.id === this.tool)!;
      this.button('cancel', 72, 233, 60, 14, 'CANCEL', () => {
        sfx.click();
        this.tool = null;
        this.setMode('plan');
      });
      this.mtxt(138, 237, `${def.short} ${kcost(def.cost)}`, 6, COL.gold, 12);
    }
    this.button('paperbtn', 300, 233, 64, 14, 'PAPER', () => {
      sfx.click();
      this.replaying = true;
      this.setMode('paper');
    });
    this.button('start', 368, 233, 108, 14, 'START DAY >>', () => this.startDay(), { accent: 0x2f9e44 });

    if (this.shopOpen) this.buildShop();
    this.updateHelp();
  }

  private buildShop() {
    this.panel = { x: 8, y: 18, w: 464, h: 208 };
    IMPROVEMENTS.forEach((def, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = 14 + col * 114;
      const y = 24 + row * 50;
      const blocker = this.campaign.blocker(def.id);
      const b = this.button(`item-${def.id}`, x, y, 110, 46, '', () => {
        if (blocker) {
          sfx.deny();
          this.tHelp.setText(`${def.label}: ${blocker.toLowerCase()}. ${def.help}`);
          return;
        }
        sfx.click();
        this.tool = def.id;
        this.shopOpen = false;
        this.setMode('plan');
      }, { layer: 'panel', accent: 0x1c2140, isEnabled: () => !blocker });
      b.text.setVisible(false);
      this.mtxt(x + 4, y + 4, def.short, 6, blocker ? COL.dim : '#ffffff', 24);
      this.mtxt(x + 4, y + 14, kcost(def.cost), 6, blocker ? COL.dim : COL.gold, 24);
      this.mtxt(x + 4, y + 24, blocker ?? def.where, 5, blocker ? '#ff8a8a' : '#aab0d6', 24).setWordWrapWidth(102).setLineSpacing(2);
    });
  }

  private updateHelp() {
    if (this.mode !== 'plan') return;
    if (this.shopOpen) {
      this.tHelp.setText('Pick an improvement. Prices are per spot. Everything you build is permanent.');
      return;
    }
    if (!this.tool) {
      const last = this.campaign.lastResult;
      this.tHelp.setText(
        last && last.dayIndex === this.campaign.dayIndex - 1 && last.stats.deaths
          ? `Red X marks show where frogs died yesterday. Open the SHOP to buy improvements.`
          : 'Open the SHOP to buy improvements, then START DAY.'
      );
      return;
    }
    const def = IMPROVEMENTS.find((i) => i.id === this.tool)!;
    this.tHelp.setText(`${def.help} Tap a glowing spot.`);
  }

  // ---- run
  private showRun() {
    this.button('pause', 4, 233, 26, 14, 'II', () => (this.paused = !this.paused), { isOn: () => this.paused });
    this.button('x1', 34, 233, 26, 14, '1X', () => this.setSpeed(1), { isOn: () => !this.paused && this.speedMult === 1 });
    this.button('x2', 64, 233, 26, 14, '2X', () => this.setSpeed(2), { isOn: () => !this.paused && this.speedMult === 2 });
    this.button('x4', 94, 233, 26, 14, '4X', () => this.setSpeed(4), { isOn: () => !this.paused && this.speedMult === 4 });
    this.button('skip', 124, 233, 42, 14, 'SKIP', () => this.skipDay());
    this.button('debug', 170, 233, 52, 14, 'SIGHTS', () => (this.debug = !this.debug), { isOn: () => this.debug });
    this.button('mute', 226, 233, 46, 14, 'SOUND', () => toggleMute(), { isOn: () => !isMuted() });
    this.paused = false;
  }

  private setSpeed(n: number) {
    this.speedMult = n;
    this.paused = false;
  }

  private startDay() {
    sfx.fanfare();
    this.shopOpen = false;
    this.tool = null;
    this.rebuildPreview();
    this.acc = 0;
    this.setMode('run');
  }

  private skipDay() {
    while (!this.world.done) this.world.step();
    this.consumeEvents(true);
    this.endDay();
  }

  private endDay() {
    this.lastResult = this.campaign.score(this.world.stats);
    if (this.lastResult.goalMet) sfx.fanfare();
    else sfx.fail();
    this.setMode('report');
  }

  // ---- report
  private showReport() {
    const r = this.lastResult!;
    const st = r.stats;
    const day = DAYS[r.dayIndex];
    this.panel = { x: 60, y: 20, w: 360, h: 206 };
    this.mtxt(W / 2, 30, `${day.name.toUpperCase()} REPORT`, 8, COL.gold).setOrigin(0.5, 0);
    const lines: string[] = [];
    lines.push(`Frogs saved: ${st.saved} of ${st.frogs}      Close calls: ${st.closeCalls}`);
    lines.push(`Splats: ${st.deaths} (max ${day.maxDeaths})   ${r.goalMet ? 'GOAL MET!' : 'GOAL MISSED'}`);
    lines.push(`Jaywalked: ${st.jaywalks} of ${st.crossings} crossings   Red-light runners: ${st.redRunners}`);
    lines.push('');
    const causes = CAUSES.filter((c) => st.causes[c] > 0).sort((a, b) => st.causes[b] - st.causes[a]);
    if (causes.length) {
      lines.push('WHY FROGS DIED');
      for (const c of causes.slice(0, 4)) {
        lines.push(`${String(st.causes[c]).padStart(2)} ${CAUSE_TEXT[c].short}`);
        lines.push(`   ${CAUSE_TEXT[c].fix}`);
      }
      const rest = causes.slice(4).reduce((n, c) => n + st.causes[c], 0);
      if (rest) lines.push(`${String(rest).padStart(2)} other causes (see tomorrow's paper)`);
    } else lines.push('NO FROGS DIED TODAY!');
    lines.push('');
    if (r.goalMet) lines.push(`Payout: ${money(r.payout)}`);
    else if (r.halved) lines.push(`First miss: half pay, ${money(r.payout)}. Miss again and you're fired.`);
    else lines.push('Second miss. The city lets you go.');
    this.mtxt(72, 46, lines.join('\n'), 6).setWordWrapWidth(336).setLineSpacing(4);

    const last = r.dayIndex === DAYS.length - 1;
    const willEnd = (!r.goalMet && !r.halved) || last;
    this.panelButton('next', willEnd ? 'FINISH WEEK' : 'NEXT DAY >>', () => {
      sfx.click();
      this.campaign.advance(r);
      if (this.campaign.over) this.setMode('end');
      else {
        this.rebuildPreview();
        this.setMode('paper');
      }
    }, 0, 2);
    this.panelButton('replay', 'REPLAY DAY (TEST)', () => {
      sfx.click();
      this.rebuildPreview();
      this.setMode('plan');
      this.tHelp.setText('Test mode: same day, same frogs. Add improvements and run it again to compare.');
    }, 1, 2);
  }

  private showEnd() {
    const c = this.campaign;
    this.panel = { x: 80, y: 30, w: 320, h: 190 };
    const title = c.won ? 'NO FROGS DIED ON SATURDAY!' : c.misses >= 2 ? 'CITY MANAGER FIRED' : 'THE WEEK IS OVER';
    this.mtxt(W / 2, 42, title, 8, c.won ? COL.good : COL.gold).setOrigin(0.5, 0);
    const lines = [`Total frogs saved: ${c.totalSaved}   (leaderboard score)`, ''];
    for (const r of c.results) {
      lines.push(`${DAYS[r.dayIndex].short}  saved ${String(r.stats.saved).padStart(3)}  splats ${String(r.stats.deaths).padStart(3)}  ${r.goalMet ? 'met' : 'missed'}`);
    }
    this.mtxt(96, 62, lines.join('\n'), 6).setWordWrapWidth(288).setLineSpacing(4);
    this.panelButton('again', 'PLAY AGAIN', () => {
      sfx.click();
      this.newCampaign();
      this.setMode('title');
    });
  }

  private panelButton(id: string, label: string, onClick: () => void, slot = 0, of = 1) {
    const p = this.panel!;
    const bw = of === 1 ? 140 : (p.w - 24 - (of - 1) * 8) / of;
    const x = of === 1 ? p.x + (p.w - bw) / 2 : p.x + 12 + slot * (bw + 8);
    this.button(id, x, p.y + p.h - 24, bw, 16, label, onClick, { accent: 0x2f9e44, layer: 'panel' });
  }

  // ---------------------------------------------------------------- input
  private onPointer(p: Phaser.Input.Pointer) {
    unlockAudio();
    const pt = this.cameras.main.getWorldPoint(p.x, p.y);
    const x = pt.x;
    const y = pt.y;
    for (const b of [...this.buttons].reverse()) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        b.onClick();
        return;
      }
    }
    if (this.mode === 'plan' && this.tool && !this.shopOpen) {
      this.trySlot(x, y);
      return;
    }
    if (this.mode === 'run') {
      let best: Frog | null = null;
      let bd = 10;
      for (const f of this.world.frogs) {
        if (f.state === 'pending' || f.state === 'inside' || f.state === 'home') continue;
        const d = Math.hypot(f.x - x, f.y - y);
        if (d < bd) {
          bd = d;
          best = f;
        }
      }
      this.selectedFrog = best ? best.id : null;
      if (best) sfx.hop();
    }
  }

  private trySlot(x: number, y: number) {
    const c = this.campaign;
    const tool = this.tool!;
    const slots = openSlots(c.street, tool);
    const hit = slots
      .filter((s) => x >= s.x - 3 && x <= s.x + s.w + 3 && y >= s.y - 3 && y <= s.y + s.h + 3)
      .sort((a, b) => Math.abs(a.x + a.w / 2 - x) - Math.abs(b.x + b.w / 2 - x))[0];
    if (!hit) return;
    const msg = c.buy(tool, hit.id);
    if (!msg) {
      sfx.deny();
      return;
    }
    sfx.buy();
    this.rebuildPreview();
    const more = !c.blocker(tool);
    if (!more) this.tool = null;
    this.setMode('plan');
    this.tHelp.setText(msg + (more ? ' Tap another spot, or CANCEL.' : ''));
  }

  // ---------------------------------------------------------------- loop
  update(_time: number, delta: number) {
    const dt = Math.min(delta, 100) / 1000;
    if (this.mode === 'title' && this.demo) {
      this.demo.step();
      if (this.demo.done) this.demo = new World(3, initialStreet(), Math.floor(Math.random() * 1000));
    }
    if (this.mode === 'run' && !this.paused) {
      this.acc += dt * this.speedMult;
      let n = 0;
      while (this.acc >= TICK && n < 16) {
        this.world.step();
        this.acc -= TICK;
        n++;
      }
      if (n === 16) this.acc = 0;
      this.consumeEvents(false);
      if (this.world.done) this.endDay();
    }
    this.flash = Math.max(0, this.flash - dt * 3);
    this.render();
  }

  private consumeEvents(silent: boolean) {
    const ev = this.world.events;
    for (; this.eventIdx < ev.length; this.eventIdx++) {
      const e = ev[this.eventIdx];
      if (e.kind === 'death') {
        const f = this.world.frogs[e.frogId! - 1];
        this.splats.push({ x: f.x, y: f.y, t: e.t });
        this.ticker.unshift({ text: e.text, color: COL.bad });
        if (!silent) {
          sfx.splat();
          this.flash = 1;
        }
      } else if (e.kind === 'close') {
        this.ticker.unshift({ text: e.text, color: COL.gold });
        if (!silent) sfx.close();
      } else if (e.kind === 'home' || e.kind === 'arrive') {
        if (e.frogId === this.selectedFrog) {
          this.ticker.unshift({ text: e.text, color: COL.good });
          if (!silent) sfx.home();
        }
      }
    }
    this.ticker.length = Math.min(this.ticker.length, 2);
  }

  // ---------------------------------------------------------------- drawing
  private drawStatic(st: ReturnType<typeof initialStreet>) {
    const g = this.gStatic;
    g.clear();

    // Building bands with filler buildings
    g.fillStyle(0x23263d, 1);
    g.fillRect(0, Y.nBldTop, W, Y.nSidewalk - Y.nBldTop);
    g.fillRect(0, Y.sCurb + 12, W, Y.sBldBottom - (Y.sCurb + 12));
    const fill = (x0: number, x1: number, top: boolean) => {
      for (let x = x0; x < x1; x += 22) {
        const w = Math.min(20, x1 - x);
        const h = 26 + ((x * 7) % 18);
        g.fillStyle(COL.filler, 1);
        if (top) g.fillRect(x + 1, Y.nSidewalk - h, w, h);
        else g.fillRect(x + 1, Y.sCurb + 12, w, h);
      }
    };
    for (const [a, b] of [[0, 44], [76, 224], [256, 404], [436, 480]]) {
      fill(a, b, true);
      fill(a, b, false);
    }

    // Destinations
    for (const p of PLACES) {
      const x0 = p.x - p.w / 2;
      g.fillStyle(hex(p.color), 1);
      if (p.side === 'N') {
        g.fillRect(x0, 26, p.w, Y.nSidewalk - 26);
        g.fillStyle(0x15151c, 1);
        g.fillRect(p.x - 3, Y.nSidewalk - 7, 6, 7);
      } else if (p.id === 'bus') {
        g.fillRect(x0, Y.sCurb + 12, p.w, 10);
        g.fillStyle(0xdddddd, 1);
        g.fillRect(x0 + 2, Y.sCurb + 14, p.w - 4, 4);
      } else if (p.id === 'park') {
        g.fillStyle(0x2d6a4f, 1);
        g.fillRect(x0, Y.sCurb + 12, p.w, 54);
        g.fillStyle(0x40916c, 1);
        for (const [tx, ty] of [[6, 10], [22, 24], [34, 8], [12, 38], [30, 44]]) g.fillCircle(x0 + tx, Y.sCurb + 12 + ty, 6);
      } else {
        g.fillRect(x0, Y.sCurb + 12, p.w, 54);
        g.fillStyle(0x15151c, 1);
        g.fillRect(p.x - 3, Y.sCurb + 12, 6, 7);
      }
    }

    // Sidewalks (with the missing stretch shown as dirt)
    g.fillStyle(COL.sidewalk, 1);
    g.fillRect(0, Y.nSidewalk, W, 12);
    g.fillRect(0, Y.sSidewalk, W, 12);
    g.fillStyle(COL.sidewalkDark, 1);
    for (let x = 0; x < W; x += 8) {
      g.fillRect(x, Y.nSidewalk, 1, 12);
      g.fillRect(x, Y.sSidewalk, 1, 12);
    }
    for (const gap of SIDEWALK_GAPS) {
      if (st.sidewalks.includes(gap.id)) continue;
      g.fillStyle(0x6b5a3e, 1);
      g.fillRect(gap.x0, Y.sSidewalk, gap.x1 - gap.x0, 12);
      g.fillStyle(0x4f7a3a, 1);
      for (let x = gap.x0 + 3; x < gap.x1; x += 7) g.fillRect(x, Y.sSidewalk + 2 + (x % 3) * 3, 2, 2);
    }

    // Road and side streets
    g.fillStyle(COL.asphalt, 1);
    g.fillRect(0, Y.nPark, W, Y.sCurb - Y.nPark);
    for (const s of SIDE_STREETS) {
      g.fillStyle(COL.asphalt, 1);
      g.fillRect(s.x0, Y.nBldTop, s.x1 - s.x0, Y.nPark - Y.nBldTop);
      g.fillRect(s.x0, Y.sCurb, s.x1 - s.x0, Y.sBldBottom - Y.sCurb);
      g.fillStyle(COL.yellow, 0.6);
      for (let y = Y.nBldTop + 2; y < Y.nSidewalk - 6; y += 8) g.fillRect((s.x0 + s.x1) / 2, y, 1, 4);
      for (let y = Y.sCurb + 16; y < Y.sBldBottom - 2; y += 8) g.fillRect((s.x0 + s.x1) / 2, y, 1, 4);
      // stop bars
      g.fillStyle(COL.white, 0.8);
      g.fillRect(s.x0 + 1, 67, (s.x1 - s.x0) / 2 - 1, 1);
      g.fillRect((s.x0 + s.x1) / 2, 177, (s.x1 - s.x0) / 2 - 1, 1);
    }
    g.fillStyle(COL.parking, 1);
    g.fillRect(0, Y.nPark, W, 12);
    g.fillRect(0, Y.sPark, W, 12);
    for (const s of SIDE_STREETS) {
      g.fillStyle(COL.asphalt, 1);
      g.fillRect(s.x0, Y.nPark, s.x1 - s.x0, 12);
      g.fillRect(s.x0, Y.sPark, s.x1 - s.x0, 12);
    }
    // Curbs, with driveways
    g.fillStyle(COL.curb, 1);
    for (const [a, b] of [[0, 44], [76, 224], [256, 404], [436, 480]]) {
      g.fillRect(a, Y.nCurb - 1, b - a, 1);
      g.fillRect(a, Y.sCurb, b - a, 1);
    }
    g.fillStyle(0x8c8c96, 1);
    for (const d of DRIVEWAYS) {
      g.fillRect(d - 4, Y.nCurb - 2, 8, 2);
      g.fillRect(d - 4, Y.sCurb, 8, 2);
    }

    // Lane markings
    if (st.roadDiet) {
      g.fillStyle(COL.yellow, 1);
      g.fillRect(0, 108, W, 1);
      g.fillRect(0, 135, W, 1);
      for (let x = 0; x < W; x += 12) {
        g.fillRect(x, 110, 6, 1);
        g.fillRect(x, 133, 6, 1);
      }
      g.fillStyle(COL.white, 0.6);
      for (const x of [120, 300, 410]) {
        g.fillRect(x, 117, 6, 1);
        g.fillRect(x, 117, 1, 3);
        g.fillRect(x + 12, 126, 6, 1);
        g.fillRect(x + 17, 124, 1, 3);
      }
    } else {
      g.fillStyle(COL.white, 0.7);
      for (let x = 0; x < W; x += 12) {
        if (SIDE_STREETS.some((s) => x + 6 > s.x0 && x < s.x1)) continue;
        g.fillRect(x, 108, 6, 1);
        g.fillRect(x, 136, 6, 1);
      }
      g.fillStyle(COL.yellow, 1);
      g.fillRect(0, Y.center - 1, W, 1);
      g.fillRect(0, Y.center + 1, W, 1);
    }

    // Speed humps
    for (const h of HUMPS) {
      if (!st.humps.includes(h.id)) continue;
      g.fillStyle(0xe6b422, 1);
      g.fillRect(h.x - 3, Y.roadTop, 6, Y.roadBottom - Y.roadTop);
      g.fillStyle(0x2a2a33, 1);
      for (let y = Y.roadTop + 2; y < Y.roadBottom; y += 6) g.fillRect(h.x - 1, y, 2, 3);
    }

    // Loading zones
    for (const b of BLOCK_SIDES) {
      if (!st.loading.includes(b.id)) continue;
      const y = b.side === 'N' ? Y.nPark : Y.sPark;
      g.lineStyle(1, 0xf2c94c, 0.9);
      g.strokeRect(b.x0 + 0.5, y + 1.5, b.x1 - b.x0 - 1, 9);
      g.fillStyle(0xf2c94c, 0.25);
      g.fillRect(b.x0 + 1, y + 2, b.x1 - b.x0 - 2, 8);
    }

    // Daylighted corners
    for (const id of st.daylight) {
      const c = CORNERS.find((k) => k.id === id)!;
      const y = c.side === 'N' ? Y.nPark : Y.sPark;
      g.fillStyle(0xe03131, 1);
      g.fillRect(c.x0, c.side === 'N' ? Y.nCurb - 1 : Y.sCurb, c.x1 - c.x0, 1);
      g.fillStyle(COL.yellow, 0.35);
      for (let x = c.x0 + 2; x < c.x1 - 2; x += 6) g.fillRect(x, y + 2, 3, 8);
    }

    // Crossings: bulb-outs, paint, ramps, refuge islands, signs
    for (const cr of CROSSINGS) {
      if (st.bulbs.includes(cr.id)) {
        g.fillStyle(COL.sidewalk, 1);
        g.fillRect(cr.x - 12, Y.nPark, 24, 11);
        g.fillRect(cr.x - 12, Y.sPark + 1, 24, 11);
        g.fillStyle(COL.curb, 1);
        g.fillRect(cr.x - 12, Y.nPark + 11, 24, 1);
        g.fillRect(cr.x - 12, Y.sPark, 24, 1);
      }
      const lvl = st.paint[cr.id] ?? 0;
      if (lvl > 0) {
        g.fillStyle(lvl >= 1 ? COL.white : 0x6b6b74, lvl >= 1 ? 0.95 : 0.8);
        const y0 = st.bulbs.includes(cr.id) ? Y.roadTop : Y.nPark + 1;
        const y1 = st.bulbs.includes(cr.id) ? Y.roadBottom : Y.sCurb - 1;
        for (let y = y0; y < y1; y += lvl >= 1 ? 4 : 8) g.fillRect(cr.x - 4, y, 8, 2);
      }
      if (st.curbCuts.includes(cr.id)) {
        g.fillStyle(0xf2c94c, 1);
        const ny = st.bulbs.includes(cr.id) ? Y.nPark + 10 : Y.nCurb - 2;
        const sy = st.bulbs.includes(cr.id) ? Y.sPark : Y.sCurb;
        g.fillRect(cr.x - 3, ny, 6, 2);
        g.fillRect(cr.x - 3, sy, 6, 2);
      }
      if (st.roadDiet && st.refuges.includes(cr.id)) {
        g.fillStyle(0xb9b9c4, 1);
        g.fillRect(cr.x - 14, 113, 9, 18);
        g.fillRect(cr.x + 5, 113, 9, 18);
        g.fillStyle(0x4f7a3a, 1);
        g.fillRect(cr.x - 12, 116, 5, 12);
        g.fillRect(cr.x + 7, 116, 5, 12);
      }
      if (st.yieldSigns.includes(cr.id)) {
        g.fillStyle(0xffffff, 1);
        g.fillRect(cr.x + 6, Y.center - 4, 5, 6);
        g.fillStyle(0xe03131, 1);
        g.fillRect(cr.x + 7, Y.center - 3, 3, 2);
      }
      if (st.beacons.includes(cr.id)) {
        g.fillStyle(0x30323a, 1);
        g.fillRect(cr.x + 7, Y.nCurb - 8, 1, 7);
        g.fillRect(cr.x - 8, Y.sCurb + 1, 1, 7);
      }
    }

    // Light poles
    for (const p of POLES) {
      const lit = st.lights.includes(p.id);
      g.fillStyle(0x444650, 1);
      g.fillRect(p.x - 1, p.y - 1, 2, 2);
      if (lit) {
        g.fillStyle(0x30323a, 1);
        g.fillRect(p.x, p.side === 'N' ? p.y - 8 : p.y - 6, 1, 7);
        g.fillStyle(0xffe08a, 1);
        g.fillRect(p.x - 1, p.side === 'N' ? p.y - 9 : p.y - 7, 3, 2);
      }
    }

    // Stop signs, no-turn-on-red signs
    for (const s of SIDE_STREETS) {
      const control = controlOf(st, s.id);
      const cx = (s.x0 + s.x1) / 2;
      if (control === 'stop') {
        g.fillStyle(0xd62828, 1);
        g.fillRect(s.x0 - 5, 60, 4, 4);
        g.fillRect(s.x1 + 1, 180, 4, 4);
      } else if (control === 'yield') {
        g.fillStyle(0xffffff, 1);
        g.fillRect(s.x0 - 5, 60, 4, 3);
        g.fillRect(s.x1 + 1, 180, 4, 3);
        g.fillStyle(0xd62828, 1);
        g.fillRect(s.x0 - 4, 61, 2, 1);
        g.fillRect(s.x1 + 2, 181, 2, 1);
      }
      if (st.ntor.includes(s.id)) {
        g.fillStyle(0xffffff, 1);
        g.fillRect(cx - 14, 58, 5, 6);
        g.fillRect(cx + 9, 180, 5, 6);
        g.fillStyle(0xd62828, 1);
        g.fillRect(cx - 13, 60, 3, 1);
        g.fillRect(cx + 10, 182, 3, 1);
      }
    }

    // Speed limit signs
    for (const [sx, sy] of [[206, 71], [272, 163]]) {
      g.fillStyle(0x30323a, 1);
      g.fillRect(sx + 4, sy + 9, 1, 3);
      g.fillStyle(0xffffff, 1);
      g.fillRect(sx, sy, 9, 10);
      g.fillStyle(0x111111, 1);
      g.fillRect(sx, sy, 9, 1);
      g.fillRect(sx, sy + 9, 9, 1);
      g.fillRect(sx, sy, 1, 10);
      g.fillRect(sx + 8, sy, 1, 10);
    }
    for (const t of this.tSigns) t.setText(String(st.speedLimit));
  }

  private drawLabels() {
    for (const p of PLACES) {
      const y = p.side === 'N' ? 30 : p.id === 'bus' ? Y.sCurb + 24 : Y.sCurb + 30;
      this.tLabels.push(this.txt(p.x, y, p.name.toUpperCase(), 5, '#ffffff').setOrigin(0.5, 0).setDepth(1).setAlpha(0.9));
    }
    for (const s of SIDE_STREETS) {
      this.tLabels.push(this.txt((s.x0 + s.x1) / 2 - 6, 40, s.name, 5, '#c9cbe0').setAngle(-90).setOrigin(0.5, 0.5).setDepth(1));
    }
    for (const [sx, sy] of [[206, 71], [272, 163]]) {
      const t = this.txt(sx + 5, sy + 5.5, '40', 4, '#111111').setOrigin(0.5, 0.5).setDepth(1);
      this.tSigns.push(t);
      this.tLabels.push(t);
    }
  }

  private render() {
    const w = this.mode === 'title' && this.demo ? this.demo : this.world;
    const live = this.mode === 'run' || this.mode === 'report' || this.mode === 'title';
    const g = this.gDyn;
    const now = w.t;
    const dark = live ? w.darkness : 0;
    g.clear();

    // Parked cars
    for (const r of w.parked) {
      g.fillStyle(0x5a6378, 1);
      g.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
      g.fillStyle(0x8fa3c0, 1);
      g.fillRect(r.x0 + 5, r.y0 + 2, 3, r.y1 - r.y0 - 4);
      g.fillRect(r.x1 - 8, r.y0 + 2, 3, r.y1 - r.y0 - 4);
    }

    // Yesterday's deaths, while planning
    if (this.mode === 'plan') {
      const last = this.campaign.lastResult;
      if (last && last.dayIndex === this.campaign.dayIndex - 1) {
        g.fillStyle(0xff3b3b, 0.85);
        for (const d of last.stats.deathSpots) {
          for (let i = -2; i <= 2; i++) {
            g.fillRect(d.x + i, d.y + i, 1, 1);
            g.fillRect(d.x + i, d.y - i, 1, 1);
          }
        }
      }
    }

    // Splats
    for (const s of this.splats) {
      const age = now - s.t;
      const a = age < 5 ? 1 - age / 6 : 0.18;
      g.fillStyle(0x6bbf3a, a);
      g.fillRect(s.x - 4, s.y - 1, 8, 3);
      g.fillRect(s.x - 1, s.y - 4, 3, 8);
      g.fillRect(s.x - 3, s.y - 3, 2, 2);
      g.fillRect(s.x + 2, s.y + 2, 2, 2);
      g.fillRect(s.x + 2, s.y - 3, 2, 2);
      if (age < 5) {
        g.fillStyle(0xffffff, a);
        g.fillRect(s.x - 2, s.y - 1, 1, 1);
        g.fillRect(s.x + 1, s.y - 1, 1, 1);
      }
    }

    if (live) {
      for (const c of w.cars) {
        if (c.gone) continue;
        const r = carRect(c);
        if (r.x1 < -2 || r.x0 > W + 2) continue;
        g.fillStyle(hex(c.type.color), 1);
        g.fillRect(r.x0, r.y0 + 1, r.x1 - r.x0, 8);
        g.fillStyle(0x1b1e2c, 1);
        const front = c.lane.dir > 0 ? r.x1 - 6 : r.x0 + 3;
        g.fillRect(front, r.y0 + 2, 3, 6);
        if ((c.parked || (c.turnStreet && Math.abs(streetCenter(c.turnStreet) - c.x) < 80)) && Math.floor(now * 3) % 2 === 0) {
          g.fillStyle(0xffa000, 1);
          if (c.parked) {
            g.fillRect(r.x0, r.y0 + 1, 1, 1);
            g.fillRect(r.x1 - 1, r.y0 + 1, 1, 1);
          }
          const sideY = c.lane.dir > 0 ? r.y1 - 2 : r.y0 + 1;
          g.fillRect(c.lane.dir > 0 ? r.x1 - 1 : r.x0, sideY, 1, 1);
        }
        if (c.eyesDown) {
          g.fillStyle(0x5ef1ff, 1);
          g.fillRect(front + (c.lane.dir > 0 ? -2 : 3), r.y0 + 4, 1, 2);
        }
      }
      for (const t of w.turners) if (!t.gone) this.drawTurner(g, t);
      for (const f of w.frogs) {
        if (f.state === 'pending' || f.state === 'inside' || f.state === 'home' || f.state === 'dead') continue;
        this.drawFrog(g, f, now);
      }
    }

    this.drawSignals(g, w, now, live);

    // Night
    const n = this.gNight;
    n.clear();
    const glow = this.gGlow;
    glow.clear();
    if (dark > 0) {
      n.fillStyle(0x070b26, dark * 0.62);
      n.fillRect(0, Y.nBldTop, W, Y.barTop - Y.nBldTop);
      glow.fillStyle(0xffc65a, 0.35 * dark);
      for (let x = 4; x < W; x += 11) {
        if (SIDE_STREETS.some((s) => x + 3 > s.x0 && x < s.x1)) continue;
        if ((x * 13) % 5 < 3) glow.fillRect(x, 50 + ((x * 3) % 12), 3, 3);
        if ((x * 7) % 5 < 2) glow.fillRect(x, 186 + ((x * 5) % 14), 3, 3);
      }
      for (const p of w.litPolePositions) {
        glow.fillStyle(0xffd27a, 0.07 * dark);
        glow.fillCircle(p.x, p.y, LIGHT_RADIUS);
        glow.fillCircle(p.x, p.y, LIGHT_RADIUS * 0.66);
        glow.fillStyle(0xffd27a, 0.1 * dark);
        glow.fillCircle(p.x, p.y, LIGHT_RADIUS * 0.33);
      }
      for (const c of w.cars) {
        if (c.gone) continue;
        const d = c.lane.dir;
        glow.fillStyle(0xfff3b0, 0.16 * dark);
        glow.fillTriangle(c.x, c.displayY - 2, c.x + d * 34, c.displayY - 9, c.x + d * 34, c.displayY + 9);
        glow.fillStyle(0xff3030, 0.6 * dark);
        const rear = c.x - d * c.len;
        glow.fillRect(rear - (d > 0 ? 0 : 1), c.displayY - 4, 1, 2);
        glow.fillRect(rear - (d > 0 ? 0 : 1), c.displayY + 2, 1, 2);
      }
      for (const t of w.turners) {
        if (t.gone) continue;
        const a = this.turnerHeading(t);
        glow.fillStyle(0xfff3b0, 0.16 * dark);
        glow.fillTriangle(t.x, t.y, t.x + Math.cos(a - 0.3) * 28, t.y + Math.sin(a - 0.3) * 28, t.x + Math.cos(a + 0.3) * 28, t.y + Math.sin(a + 0.3) * 28);
      }
      for (const f of w.frogs) {
        if ((f.state === 'cross' || f.state === 'wait' || f.state === 'walk') && f.lit) {
          glow.fillStyle(0x7ddc4a, 0.35 * dark);
          glow.fillRect(f.x - 3, f.y - 3, 6, 6);
        }
      }
    }
    // Beacons flash when a frog is waiting
    if (live) {
      for (const cr of w.crossings) {
        if (!cr.beacon) continue;
        const active = w.frogs.some((f) => f.crossing?.id === cr.id && (f.state === 'wait' || f.state === 'cross'));
        if (active && Math.floor(now * 6) % 2 === 0) {
          glow.fillStyle(0xffd000, 0.9);
          glow.fillRect(cr.x + 6, Y.nCurb - 10, 3, 2);
          glow.fillRect(cr.x - 9, Y.sCurb + 1, 3, 2);
        }
      }
    }

    if (this.flash > 0) {
      n.fillStyle(0xff2020, this.flash * 0.12);
      n.fillRect(0, Y.nBldTop, W, Y.barTop - Y.nBldTop);
    }

    this.renderDebug(w);
    this.renderSlots();
    this.renderUi();
  }

  private turnerHeading(t: Turner) {
    let i = 1;
    while (i < t.cum.length - 1 && t.cum[i] < t.s + 1) i++;
    const a = t.pts[i - 1];
    const b = t.pts[i];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  private drawTurner(g: Phaser.GameObjects.Graphics, t: Turner) {
    const a = this.turnerHeading(t);
    const vertical = Math.abs(Math.sin(a)) > 0.7;
    const col = hex(t.type.color);
    g.fillStyle(col, 1);
    if (vertical) {
      g.fillRect(t.x - 4, t.y - 9, 8, 18);
      g.fillStyle(0x1b1e2c, 1);
      g.fillRect(t.x - 3, Math.sin(a) > 0 ? t.y + 3 : t.y - 6, 6, 3);
    } else {
      g.fillRect(t.x - 9, t.y - 4, 18, 8);
      g.fillStyle(0x1b1e2c, 1);
      g.fillRect(Math.cos(a) > 0 ? t.x + 3 : t.x - 6, t.y - 3, 3, 6);
    }
  }

  private drawSignals(g: Phaser.GameObjects.Graphics, w: World, now: number, live: boolean) {
    const color = (l: 'G' | 'Y' | 'R') => (l === 'G' ? 0x40e070 : l === 'Y' ? 0xffd000 : 0xff3030);
    for (const s of w.signals) {
      const main = live ? w.mainLight(s) : 'G';
      g.fillStyle(0x111111, 1);
      g.fillRect(s.stopE - 2, Y.sCurb + 1, 4, 4);
      g.fillRect(s.stopW - 2, Y.nCurb - 5, 4, 4);
      g.fillStyle(color(main), 1);
      g.fillRect(s.stopE - 1, Y.sCurb + 2, 2, 2);
      g.fillRect(s.stopW - 1, Y.nCurb - 4, 2, 2);
      if (s.kind === 'int') {
        const side = live ? w.sideLight(s) : 'R';
        const st = SIDE_STREETS.find((k) => k.id === s.id)!;
        g.fillStyle(0x111111, 1);
        g.fillRect(st.x0 - 5, 60, 4, 4);
        g.fillRect(st.x1 + 1, 180, 4, 4);
        g.fillStyle(color(side), 1);
        g.fillRect(st.x0 - 4, 61, 2, 2);
        g.fillRect(st.x1 + 2, 181, 2, 2);
      }
      // Walk signals at the crossings this signal controls
      const walk = live ? w.pedWalk(s) : 'dont';
      const xs = s.kind === 'int' ? [s.x - (SIDE_STREETS.find((k) => k.id === s.id)!.x1 - s.x) - 6, s.x + (SIDE_STREETS.find((k) => k.id === s.id)!.x1 - s.x) + 6] : [s.x];
      const on = walk === 'walk' || (walk === 'flash' && Math.floor(now * 4) % 2 === 0) || walk === 'dont';
      if (on) {
        g.fillStyle(walk === 'walk' ? 0xffffff : 0xff8c1a, 1);
        for (const x of xs) {
          g.fillRect(x - 1, Y.nSidewalk + 1, 2, 2);
          g.fillRect(x - 1, Y.sSidewalk + 9, 2, 2);
        }
      }
    }
  }

  private drawFrog(g: Phaser.GameObjects.Graphics, f: Frog, now: number) {
    const moving = f.state === 'walk' || f.state === 'cross';
    const bob = moving && Math.floor(now * 5 + f.id) % 2 === 0 ? -1 : 0;
    const s = f.type.id === 'kid' ? 4 : 5;
    const x = Math.round(f.x - s / 2);
    const y = Math.round(f.y - s / 2 + bob);
    g.fillStyle(hex(f.type.color), 1);
    g.fillRect(x, y, s, s);
    g.fillStyle(0xffffff, 1);
    g.fillRect(x, y - 1, 1, 1);
    g.fillRect(x + s - 1, y - 1, 1, 1);
    if (f.type.id === 'elderly') {
      g.fillStyle(0xd9c7a1, 1);
      g.fillRect(x + s, y + 1, 1, s);
    } else if (f.type.id === 'phone') {
      g.fillStyle(0x5ef1ff, 1);
      g.fillRect(x + s, y + 1, 1, 2);
    } else if (f.type.id === 'nightout') {
      g.fillStyle(0xffe066, 1);
      g.fillRect(x + 1, y - 2, 3, 1);
    } else if (f.type.id === 'wheelchair') {
      g.fillStyle(0xdddddd, 1);
      g.fillRect(x - 1, y + s - 1, s + 2, 1);
      g.fillRect(x - 1, y + 2, 1, s - 2);
    } else if (f.type.id === 'stroller') {
      g.fillStyle(0xff9ecf, 1);
      g.fillRect(x + s, y + 1, 3, 3);
    }
    if (f.state === 'wait' && f.waitTime > 8) {
      g.fillStyle(0xff7a7a, 1);
      g.fillRect(x + 2, y - 4, 1, 2);
    }
    if (f.id === this.selectedFrog && Math.floor(now * 4) % 2 === 0 && this.mode === 'run') {
      g.lineStyle(0.5, 0xffffff, 1);
      g.strokeRect(x - 2, y - 2, s + 4, s + 4);
    }
  }

  private renderDebug(w: World) {
    const d = this.gDebug;
    d.clear();
    if (!this.debug || this.mode === 'title') return;
    for (const p of w.litPolePositions) {
      d.lineStyle(0.5, 0xffd27a, 0.6);
      d.strokeCircle(p.x, p.y, LIGHT_RADIUS);
    }
    if (this.mode !== 'run' && this.mode !== 'report') return;
    for (const c of w.cars) {
      if (c.gone) continue;
      const v = c.speed;
      const stop = v * c.type.reaction + (v * v) / (2 * 25);
      d.lineStyle(1, 0xffd43b, 0.55);
      d.lineBetween(c.x, c.displayY, c.x + c.lane.dir * stop, c.displayY);
      for (const f of w.frogs) {
        if (f.state !== 'cross' && f.state !== 'wait') continue;
        if (Math.abs(f.x - c.x) > 420) continue;
        if (c.seenAt.has(f.id)) {
          d.lineStyle(0.5, 0x7ddc4a, 0.5);
          d.lineBetween(c.x, c.displayY, f.x, f.y);
        } else if (f.state === 'cross' && f.missReason.has(c.id) && (f.x - c.x) * c.lane.dir > 0 && (f.x - c.x) * c.lane.dir < 160) {
          d.lineStyle(0.5, 0xff5d5d, 0.6);
          d.lineBetween(c.x, c.displayY, f.x, f.y);
        }
      }
    }
  }

  private renderSlots() {
    const g = this.gSlots;
    g.clear();
    if (this.mode !== 'plan' || !this.tool || this.shopOpen) return;
    const a = 0.45 + 0.35 * Math.sin(this.time.now / 180);
    g.lineStyle(1, 0xffe066, a);
    g.fillStyle(0xffe066, a * 0.35);
    for (const s of openSlots(this.campaign.street, this.tool) as Slot[]) {
      g.fillRect(s.x, s.y, s.w, s.h);
      g.strokeRect(s.x, s.y, s.w, s.h);
    }
  }

  private renderUi() {
    const g = this.gUi;
    const w = this.world;
    g.clear();

    // HUD
    g.fillStyle(COL.bar, 1);
    g.fillRect(0, 0, W, Y.hudBottom);
    g.fillStyle(COL.barLine, 1);
    g.fillRect(0, Y.hudBottom - 1, W, 1);
    const day = this.campaign.day;
    if (this.mode === 'title') {
      this.tHudL.setText('');
      this.tHudC.setText('');
      this.tHudR.setText('');
    } else {
      const showClock = this.mode === 'run' || this.mode === 'report';
      this.tHudL.setText(`${day.short} ${showClock ? clock(w.clockMin) : '10:00 AM'}  ${this.campaign.street.speedLimit} MPH`);
      if (this.mode === 'end') this.tHudC.setText('');
      else {
        const splats = w.stats.deaths;
        this.tHudC.setText(`SPLATS ${splats}/${day.maxDeaths}  ALIVE ${day.frogs - splats}/${day.frogs}`);
        this.tHudC.setColor(splats > day.maxDeaths ? COL.bad : COL.text);
      }
      this.tHudR.setText(money(this.campaign.money));
    }

    // Bottom bar
    g.fillStyle(COL.bar, 1);
    g.fillRect(0, Y.barTop, W, 270 - Y.barTop);
    g.fillStyle(COL.barLine, 1);
    g.fillRect(0, Y.barTop, W, 1);

    if (this.mode === 'run') {
      const t1 = this.ticker[0];
      const t2 = this.ticker[1];
      this.tTick1.setText(t1 ? t1.text : 'Tap a frog to follow it. SIGHTS shows what drivers can see.').setColor(t1 ? t1.color : COL.dim);
      this.tTick2.setText(t2 ? t2.text : '').setColor(t2 ? t2.color : COL.dim);
    }

    // Title: blinking prompt
    if (this.mode === 'title') {
      const prompt = this.modeTexts.find((t) => t.text === 'TAP TO START');
      prompt?.setVisible(Math.floor(this.time.now / 500) % 2 === 0);
      g.fillStyle(0x000000, 0.55);
      g.fillRect(0, 36, W, 160);
    }

    // Follow card
    const f = this.selectedFrog ? w.frogs[this.selectedFrog - 1] : null;
    if (f && this.mode === 'run') {
      g.fillStyle(0x0b0d17, 0.85);
      g.fillRect(4, 16, 236, 34);
      g.lineStyle(0.5, 0x7ddc4a, 1);
      g.strokeRect(4, 16, 236, 34);
      const where = f.leg === 'out' ? f.dest.name : f.origin.name;
      let status = '';
      if (f.state === 'walk') status = f.noRamp && f.y > Y.roadTop - 3 && f.y < Y.roadBottom + 3 ? 'Rolling in the road: no ramp!' : `Walking to ${where}`;
      else if (f.state === 'wait') status = f.crossing?.signal ? `Waiting for the walk signal (${f.waitTime.toFixed(0)}s)` : `Waiting to cross (${f.waitTime.toFixed(0)}s)`;
      else if (f.state === 'cross') status = f.crossing!.kind === 'jay' ? 'Jaywalking!' : 'Crossing';
      else if (f.state === 'inside') status = `At the ${f.dest.name}`;
      else if (f.state === 'home') status = 'Home safe';
      else if (f.state === 'dead') status = `SPLAT: ${CAUSE_TEXT[f.cause!].short}`;
      this.tCard.setText(`${f.name}, ${f.age}\n${`${f.type.label}, ${f.errand}`.slice(0, 38)}\n${status.slice(0, 38)}`).setColor(f.state === 'dead' ? COL.bad : COL.text);
    } else {
      this.tCard.setText('');
    }

    // Panel layer
    const pg = this.gPanel;
    pg.clear();
    if (this.panel) {
      const p = this.panel;
      pg.fillStyle(0x000000, 0.45);
      pg.fillRect(0, Y.hudBottom, W, Y.barTop - Y.hudBottom);
      pg.fillStyle(0x10132a, 0.97);
      pg.fillRect(p.x, p.y, p.w, p.h);
      pg.lineStyle(1, 0xf2c94c, 1);
      pg.strokeRect(p.x, p.y, p.w, p.h);
    }

    // Paper layer
    const pp = this.gPaper;
    pp.clear();
    if (this.mode === 'paper') {
      pp.fillStyle(COL.paper, 1);
      pp.fillRect(0, 0, W, 270);
      pp.fillStyle(0x1d1b16, 1);
      pp.fillRect(8, 24, W - 16, 1);
      pp.fillRect(8, 35, W - 16, 1);
      if (this.paperPage === 0) {
        pp.fillRect(8, 78, W - 16, 1);
        pp.fillRect(162, 82, 1, 134);
        pp.fillRect(318, 82, 1, 134);
        pp.fillRect(8, 218, W - 16, 1);
      } else if (this.paper?.obits.length) {
        pp.fillStyle(0x1d1b16, 0.35);
        pp.fillRect(240, 58, 1, 176);
        pp.fillRect(8, 145, W - 16, 1);
      }
      pp.fillStyle(0x1d1b16, 1);
      pp.fillRect(8, 236, W - 16, 1);
    }

    // Buttons
    for (const b of this.buttons) {
      const bg = b.layer === 'paper' ? pp : b.layer === 'panel' ? pg : g;
      const on = b.isOn?.() ?? false;
      const enabled = b.isEnabled?.() ?? true;
      if (b.id === 'start' && this.mode === 'title') continue; // invisible full-screen tap target
      bg.fillStyle(on ? 0xf2c94c : b.accent ?? 0x2c3157, enabled ? 1 : 0.45);
      bg.fillRect(b.x, b.y, b.w, b.h);
      bg.lineStyle(0.5, 0xffffff, enabled ? 0.5 : 0.2);
      bg.strokeRect(b.x, b.y, b.w, b.h);
      b.text.setColor(on ? '#10132a' : enabled ? '#ffffff' : '#8a8fb0');
    }
  }
}
