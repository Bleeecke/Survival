import { musicManager } from '../MusicManager';
import type { WorldState } from '../../types/world';

const beds = ['sea', 'forest', 'night', 'fire'] as const;
type Bed = typeof beds[number];
const actions = ['sand', 'grass', 'leaves', 'hammer', 'stone', 'axe', 'gather'] as const;
type Action = typeof actions[number];
type Channel = { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode };

export function stepFor(tile: string, ramp: boolean): Action {
  if (ramp) return 'grass';
  if (/^(beach|sand)$/.test(tile)) return 'sand';
  return /forest|jungle|tall_grass/.test(tile) ? 'leaves' : 'grass';
}

export class IslandAudio {
  private channels = new Map<Bed, Channel>();
  private output?: GainNode;
  private actions?: AudioBuffer;
  private nextMix = 0;
  private nextWork = 0;
  private variant = 0;
  private abort = new AbortController();

  private start() {
    const master = musicManager.effects;
    if (!master || this.abort.signal.aborted) return;
    const ctx = master.context;
    const output = this.output = ctx.createGain();
    output.connect(master);
    for (const name of ['actions', ...beds] as const) {
      void fetch('./island/audio/' + name + '.mp3', { signal:this.abort.signal })
        .then(response => {
          if (!response.ok) throw new Error(response.statusText);
          return response.arrayBuffer();
        })
        .then(bytes => ctx.decodeAudioData(bytes))
        .then(buffer => {
          if (this.abort.signal.aborted) return;
          if (name === 'actions') { this.actions = buffer; return; }
          const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
          source.buffer = buffer;
          source.loop = true;
          gain.gain.value = 0;
          source.connect(gain).connect(pan).connect(output);
          source.start();
          this.channels.set(name,{ source,gain,pan });
        })
        .catch(error => { if (!this.abort.signal.aborted) console.warn('Inselton fehlt',name,error); });
    }
  }

  update(now: number, world: WorldState, x: number, y: number, coast: number, night: number, rain: boolean) {
    if (now < this.nextMix) return;
    this.nextMix = now+120;
    if (!this.output) this.start();
    if (!this.output) return;
    const ctx = this.output.context;
    const t = ctx.currentTime;
    this.output.gain.setTargetAtTime(1,t,.08);
    let distance = 7, pan = 0;
    for (const s of world.structures) {
      if (s.type !== 'campfire' || !s.fuel || s.fuel<=0) continue;
      const d = Math.hypot(s.x-x,s.y-y);
      if (d < distance) { distance=d; pan=Math.tanh((s.x-x)/3)*.65; }
    }
    const forest = /jungle|forest/.test(world.tileMap[Math.round(y)]?.[Math.round(x)]?.type ?? '');
    const breeze = (forest ? .78 : .44) * (rain ? .45 : 1);
    const levels = {
      sea: coast*.98, forest:breeze*(1-night), night:breeze*.66*night,
      fire: .59*(1-distance/7)**1.5,
    };
    for (const [name,channel] of this.channels) {
      channel.gain.gain.setTargetAtTime(levels[name],t,name === 'fire' ? .18 : .65);
      if (name==='fire') channel.pan.pan.setTargetAtTime(pan,t,.15);
    }
  }

  // The effects atlas has three takes per action, 600 ms per take.
  pickup(id:string) {
    this.play(/stone|flint|pebbles|iron|obsidian|shell/.test(id) ? 'stone'
      : /sticks|wood|coconut|plank/.test(id) ? 'hammer' : 'gather');
  }

  play(action: Action, sprint = false) {
    if (!this.output || !this.actions) return;
    const ctx = this.output.context;
    if (ctx.state !== 'running') return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = this.actions;
    this.variant = (this.variant + 1 + Math.floor(Math.random()*2))%3;
    const group = actions.indexOf(action);
    const rate = (sprint ? 1.15 : 1) * (.93 + Math.random()*.13);
    source.playbackRate.value = rate;
    const t = ctx.currentTime;
    gain.gain.value = group < 3 ? (sprint ? .3 : .21) : .36;
    gain.gain.setTargetAtTime(0,t+(group < 3 ? .32 : .48)/rate,.025);
    source.connect(gain).connect(this.output);
    source.start(t,(group*3+this.variant)*.6,.595);
  }

  work(now: number, building: boolean, recipe: string) {
    if (now < this.nextWork) return;
    this.nextWork = now + 660 + Math.random()*135;
    this.play(building ? 'hammer' : /flint|stone|iron|obsidian/.test(recipe) ? 'stone'
      : /wood|plank|stick/.test(recipe) ? 'axe' : 'gather');
  }

  quiet() {
    if (this.output) this.output.gain.setTargetAtTime(0,this.output.context.currentTime,.025);
    this.nextMix = 0;
  }

  destroy() {
    this.abort.abort();
    for (const {source} of this.channels.values()) source.stop();
    this.channels.clear();
    this.output?.disconnect();
    this.actions = undefined;
  }
}
