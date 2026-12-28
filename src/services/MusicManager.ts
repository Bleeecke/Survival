import { Howl, Howler } from 'howler';

type Track = 'menu' | 'day' | 'night';

const TRACKS: Record<Track, string> = {
  menu:  './music/Main.mp3',
  day:   './music/Day.mp3',
  night: './music/night.mp3',
};

const FADE_MS = 3000;

class MusicManager {
  private sounds: Partial<Record<Track, Howl>> = {};
  private current: Track | null = null;
  private introSound: Howl | null = null;
  private _introActive = false;
  private effectsGain?: GainNode;

  get effects() {
    if (!Howler.ctx || !Howler.masterGain) return undefined;
    if (!this.effectsGain) {
      this.effectsGain = Howler.ctx.createGain();
      this.effectsGain.gain.value = this._volume;
      this.effectsGain.connect(Howler.masterGain);
    }
    return this.effectsGain;
  }
  private _volume = (() => {
    const v = localStorage.getItem('survival-music-volume');
    return v !== null ? parseFloat(v) : 0.4;
  })();

  constructor() {
    if (localStorage.getItem('survival-music-muted') === 'true') {
      Howler.mute(true);
    }
    // Tauri/WebView2: unlock audio context on first user interaction
    Howler.autoUnlock = true;
    Howler.autoSuspend = false;
  }

  private getOrCreate(track: Track): Howl {
    if (!this.sounds[track]) {
      this.sounds[track] = new Howl({
        src: [TRACKS[track]],
        loop: true,
        volume: 0,
        preload: true,
        html5: true,
        format: ['mp3'],
      });
    }
    return this.sounds[track]!;
  }

  get introPlaying() { return this._introActive; }

  crossfadeTo(track: Track) {
    if (this._introActive) return;
    if (this.current === track) return;

    // Fade out current
    if (this.current) {
      const old = this.sounds[this.current];
      if (old) {
        old.fade(old.volume(), 0, FADE_MS);
        old.once('fade', () => { if (!this.current || old !== this.sounds[this.current]) old.stop(); });
      }
    }

    // Fade in new
    const next = this.getOrCreate(track);
    if (!next.playing()) next.play();
    next.fade(0, this._volume, FADE_MS);

    this.current = track;
  }

  setVolume(v: number) {
    this._volume = Math.max(0, Math.min(1, v));
    this.effectsGain?.gain.setTargetAtTime(this._volume, this.effectsGain.context.currentTime, 0.05);
    localStorage.setItem('survival-music-volume', String(this._volume));
    if (this.current) {
      const s = this.sounds[this.current];
      if (s?.playing()) s.fade(s.volume(), this._volume, 500);
    }
    if (this.introSound?.playing()) {
      this.introSound.fade(this.introSound.volume(), this._volume, 500);
    }
  }

  get volume() { return this._volume; }

  stop() {
    if (this.current) {
      this.sounds[this.current]?.fade(this._volume, 0, FADE_MS);
      this.current = null;
    }
  }

  playIntro(onEnd: () => void) {
    if (this._introActive) return;
    this._introActive = true;

    // Fade out menu music over 1.5s, then start intro
    if (this.current) {
      const old = this.sounds[this.current];
      if (old) {
        old.fade(old.volume(), 0, 1500);
        old.once('fade', () => { if (!this.current || old !== this.sounds[this.current]) old.stop(); });
      }
      this.current = null;
    }

    this.introSound = new Howl({
      src: ['./music/Salz im Mund.mp3'],
      loop: false,
      volume: 0,
      html5: true,
      format: ['mp3'],
    });
    const sound = this.introSound;
    const finish = () => {
      if (this.introSound !== sound) return;
      this._introActive = false;
      this.introSound = null;
      sound.unload();
      onEnd();
    };
    sound.once('end', finish);
    sound.once('loaderror', finish);
    sound.once('playerror', finish);
    sound.play();
    sound.fade(0, this._volume, 1500);
  }

  stopIntro() {
    const sound = this.introSound;
    if (!sound) return;
    this._introActive = false;
    this.introSound = null;
    if (!sound.playing()) {
      sound.unload();
      return;
    }
    sound.fade(sound.volume(), 0, 900);
    sound.once('fade', () => sound.unload());
  }

  mute(v: boolean) { Howler.mute(v); }
}

export const musicManager = new MusicManager();
