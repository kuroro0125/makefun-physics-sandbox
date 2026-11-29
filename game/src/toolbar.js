// toolbar.js — wires the HTML toolbar: tool selection, preset buttons,
// gravity slider + flip + zero-G, slow motion, pause and clear.
// Every control calls back into the game object from main.js.

import { playClick } from './audio.js';

export function wireToolbar(game) {
  const toolButtons = document.querySelectorAll('[data-tool]');
  toolButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      playClick();
      game.setTool(btn.dataset.tool);
      toolButtons.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playClick();
      game.loadPreset(btn.dataset.preset);
    });
  });

  const slider = document.getElementById('gravity-slider');
  slider.addEventListener('input', () => {
    game.setGravityScale(Number(slider.value) / 100);
  });

  document.getElementById('btn-flip-gravity').addEventListener('click', () => {
    playClick();
    slider.value = String(-Number(slider.value) || -100);
    game.setGravityScale(Number(slider.value) / 100);
  });

  document.getElementById('btn-zero-g').addEventListener('click', () => {
    playClick();
    slider.value = '0';
    game.setGravityScale(0);
  });

  const slowBtn = document.getElementById('btn-slowmo');
  slowBtn.addEventListener('click', () => {
    playClick();
    const on = game.toggleSlowmo();
    slowBtn.classList.toggle('active', on);
  });

  const pauseBtn = document.getElementById('btn-pause');
  pauseBtn.addEventListener('click', () => {
    playClick();
    const paused = game.togglePause();
    pauseBtn.textContent = paused ? '▶ Resume' : '⏸ Pause';
    pauseBtn.classList.toggle('active', paused);
  });

  document.getElementById('btn-clear').addEventListener('click', () => {
    playClick();
    game.clearAll();
  });
}
