/**
 * Звуковые эффекты интерфейса синтезируются через Web Audio: приложение
 * работает офлайн и не тянет звуковые файлы. Сигналы короткие и тихие —
 * они сообщают о событии, а не изображают его.
 */

let context: AudioContext | null = null;
let enabled = true;

/** Общая громкость: звук фона не должен перекрывать окружение. */
const MASTER_VOLUME = 0.16;

export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

interface ToneOptions {
  readonly from: number;
  readonly to?: number;
  readonly duration: number;
  readonly volume: number;
  readonly type?: OscillatorType;
  readonly delay?: number;
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!context) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      context = new Ctor();
    } catch {
      return null;
    }
  }
  // Браузер держит контекст спящим до жеста пользователя: будим без ожидания.
  if (context.state === 'suspended') void context.resume().catch(() => undefined);
  return context;
}

function tone({ from, to, duration, volume, type = 'triangle', delay = 0 }: ToneOptions): void {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const end = start + duration;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  if (to !== undefined && to !== from) {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(to, 1), end);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume * MASTER_VOLUME, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(end + 0.02);
}

/** Нажатие кнопки: короткий мягкий щелчок. */
export function playClick(): void {
  if (!enabled) return;
  tone({ from: 760, to: 560, duration: 0.055, type: 'sine', volume: 0.5 });
}

/** Выстрел: свой выше и короче, выстрел соперника ниже и глуше. */
export function playShot(side: 'own' | 'enemy'): void {
  if (!enabled) return;
  if (side === 'own') {
    tone({ from: 660, to: 250, duration: 0.15, volume: 0.9 });
    tone({ from: 320, to: 150, duration: 0.18, type: 'sine', volume: 0.4 });
    return;
  }
  tone({ from: 330, to: 130, duration: 0.24, volume: 0.75 });
}

/** Попадание: двойной звонкий сигнал с низким ударом. */
export function playHit(): void {
  if (!enabled) return;
  tone({ from: 180, to: 120, duration: 0.12, type: 'sine', volume: 0.5 });
  tone({ from: 880, duration: 0.1, type: 'sine', volume: 0.7 });
  tone({ from: 1320, duration: 0.09, type: 'sine', volume: 0.3, delay: 0.025 });
}

/** Корабль уничтожен: нисходящее трезвучие, узнаваемое без объяснений. */
export function playSink(): void {
  if (!enabled) return;
  tone({ from: 110, to: 78, duration: 0.34, type: 'sine', volume: 0.45 });
  [523, 392, 262].forEach((frequency, index) => {
    tone({
      from: frequency,
      to: frequency * 0.98,
      duration: 0.16,
      volume: 0.65,
      delay: 0.02 + index * 0.09,
    });
  });
}

/** Ход принят: мягкий щелчок постановки. */
export function playPlace(): void {
  if (!enabled) return;
  tone({ from: 520, to: 700, duration: 0.08, volume: 0.6 });
  tone({ from: 260, to: 210, duration: 0.1, type: 'sine', volume: 0.32 });
}

/** Ход убран: отмена, повтор, удаление прямоугольника или корабля. */
export function playRemove(): void {
  if (!enabled) return;
  tone({ from: 460, to: 300, duration: 0.1, volume: 0.5 });
}

/** Ход отклонён правилами: короткий низкий сигнал, слышимый без резкости. */
export function playError(): void {
  if (!enabled) return;
  tone({ from: 240, to: 200, duration: 0.14, volume: 0.55 });
  tone({ from: 200, to: 165, duration: 0.16, volume: 0.45, delay: 0.1 });
}

/** Подсказка найдена: светлый двойной сигнал. */
export function playHint(): void {
  if (!enabled) return;
  tone({ from: 880, duration: 0.09, type: 'sine', volume: 0.5 });
  tone({ from: 1180, duration: 0.11, type: 'sine', volume: 0.35, delay: 0.08 });
}

/** Победа: короткое восходящее трезвучие. */
export function playWin(): void {
  if (!enabled) return;
  [523, 659, 784, 1046].forEach((frequency, index) => {
    tone({ from: frequency, duration: 0.18, volume: 0.55, delay: index * 0.11 });
  });
}

/** Ничья: два ровных тона без направления вверх или вниз. */
export function playDraw(): void {
  if (!enabled) return;
  [440, 440].forEach((frequency, index) => {
    tone({ from: frequency, duration: 0.16, volume: 0.5, delay: index * 0.16 });
  });
}

/** Поражение: спокойное нисходящее трезвучие, без драматизма. */
export function playLose(): void {
  if (!enabled) return;
  [392, 330, 262].forEach((frequency, index) => {
    tone({ from: frequency, duration: 0.22, volume: 0.5, delay: index * 0.12 });
  });
}
