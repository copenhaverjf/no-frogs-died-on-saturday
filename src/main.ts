import Phaser from 'phaser';
import '@fontsource/press-start-2p/latin-400.css';
import { StreetScene } from './scenes/StreetScene';

async function boot() {
  try {
    await document.fonts.load('8px "Press Start 2P"');
  } catch {
    // fall back to monospace
  }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1920,
    height: 1080,
    backgroundColor: '#0b0d17',
    pixelArt: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    scene: [StreetScene]
  });
  (window as unknown as { nfdos: Phaser.Game }).nfdos = game; // handy for debugging in the console
}

void boot();
