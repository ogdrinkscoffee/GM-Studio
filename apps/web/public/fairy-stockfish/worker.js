/* global importScripts, Stockfish */
'use strict';

let engine = null;
const pendingCommands = [];

function dispatchCommand(cmd) {
  if (!engine) {
    pendingCommands.push(cmd);
    return;
  }
  if (cmd === 'quit') {
    try {
      engine.postMessage('quit');
      engine.terminate();
    } catch {
      /* ignore */
    }
    self.close();
    return;
  }
  engine.postMessage(cmd);
}

self.onmessage = function (event) {
  const data = event && event.data;
  if (typeof data !== 'string') return;
  if (data.startsWith('__load_variants_ini__:')) {
    const iniText = data.slice('__load_variants_ini__:'.length);
    if (engine && engine.FS) {
      try {
        engine.FS.writeFile('/variants.ini', iniText);
        engine.postMessage('setoption name VariantPath value /variants.ini');
      } catch {
        /* ignore */
      }
    } else {
      pendingCommands.push(data);
    }
    return;
  }
  dispatchCommand(data);
};

try {
  importScripts('./stockfish.js');
  Stockfish({
    locateFile: function (file) {
      return './' + file;
    }
  })
    .then(function (instance) {
      engine = instance;
      engine.addMessageListener(function (line) {
        self.postMessage(line);
      });
      while (pendingCommands.length > 0) {
        const next = pendingCommands.shift();
        if (typeof next === 'string') {
          self.onmessage({ data: next });
        }
      }
    })
    .catch(function (err) {
      self.postMessage('info string Fairy-Stockfish init error: ' + (err && err.message ? err.message : String(err)));
    });
} catch (err) {
  self.postMessage('info string Fairy-Stockfish load error: ' + (err && err.message ? err.message : String(err)));
}
