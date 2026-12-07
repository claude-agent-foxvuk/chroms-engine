'use strict';

/**
 * Minimal headless DOM + Canvas 2D stub shared by long-session and input
 * regression tests. Tracks canvas save/restore depth so unbalanced state
 * leaks fail loudly.
 */
function installDom(options) {
  const opts = options || {};
  const calls = { drawImage: 0, fillText: 0, fillRect: 0 };
  const windowListeners = new Map();
  const docListeners = new Map();

  const addTo = (map, type, handler) => {
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(handler);
  };
  const removeFrom = (map, type, handler) => {
    const set = map.get(type);
    if (set) set.delete(handler);
  };
  const dispatchOn = (map, type, event) => {
    const set = map.get(type);
    if (!set) return;
    Array.from(set).forEach((handler) => handler(event));
  };

  class StubContext {
    constructor() {
      this.canvas = null;
      this.depth = 0;
      this.maxDepth = 0;
      this.fillStyle = '#000';
      this.strokeStyle = '#000';
      this.lineWidth = 1;
      this.font = '10px sans-serif';
      this.textAlign = 'left';
      this.textBaseline = 'top';
      this.globalAlpha = 1;
      this.globalCompositeOperation = 'source-over';
      this.shadowColor = 'transparent';
      this.shadowBlur = 0;
      this.shadowOffsetX = 0;
      this.shadowOffsetY = 0;
      this.imageSmoothingEnabled = true;
    }
    save() {
      this.depth += 1;
      if (this.depth > this.maxDepth) this.maxDepth = this.depth;
      if (this.depth > 64) throw new Error('Canvas save() stack leak (depth ' + this.depth + ')');
    }
    restore() {
      this.depth -= 1;
      if (this.depth < 0) throw new Error('Unbalanced ctx.restore()');
    }
    translate() {}
    rotate() {}
    scale() {}
    setTransform() {}
    fillRect() {
      calls.fillRect += 1;
    }
    strokeRect() {}
    clearRect() {}
    beginPath() {}
    closePath() {}
    moveTo() {}
    lineTo() {}
    quadraticCurveTo() {}
    arc() {}
    ellipse() {}
    rect() {}
    clip() {}
    fill() {}
    stroke() {}
    fillText() {
      calls.fillText += 1;
    }
    strokeText() {}
    drawImage() {
      calls.drawImage += 1;
    }
    measureText(text) {
      return { width: String(text).length * 8 };
    }
    createPattern() {
      return { setTransform() {} };
    }
  }

  class StubCanvas {
    constructor() {
      this.width = 800;
      this.height = 600;
      this.style = {};
      this.className = '';
      this.tagName = 'CANVAS';
      this.ctx = new StubContext();
      this.ctx.canvas = this;
      this.listeners = new Map();
      this.parentNode = null;
    }
    getContext() {
      return this.ctx;
    }
    addEventListener(type, handler) {
      addTo(this.listeners, type, handler);
    }
    removeEventListener(type, handler) {
      removeFrom(this.listeners, type, handler);
    }
    dispatch(type, event) {
      dispatchOn(this.listeners, type, event);
    }
    getBoundingClientRect() {
      return { left: 0, top: 0, width: this.width, height: this.height };
    }
    setPointerCapture() {}
    releasePointerCapture() {}
    toDataURL() {
      return 'data:image/png;base64,stub';
    }
  }

  const createElement = (tag) => {
    if (String(tag).toLowerCase() === 'canvas') return new StubCanvas();
    return {
      tagName: String(tag).toUpperCase(),
      style: {},
      children: [],
      clientWidth: 800,
      clientHeight: 600,
      appendChild(child) {
        this.children.push(child);
        if (child) child.parentNode = this;
        return child;
      },
      removeChild(child) {
        this.children = this.children.filter((item) => item !== child);
        if (child) child.parentNode = null;
        return child;
      }
    };
  };

  const storageMap = new Map();
  const previous = {
    window: global.window,
    document: global.document,
    localStorage: global.localStorage,
    Image: global.Image,
    Audio: global.Audio,
    requestAnimationFrame: global.requestAnimationFrame,
    cancelAnimationFrame: global.cancelAnimationFrame
  };

  global.window = globalThis;
  global.innerWidth = opts.innerWidth || 1024;
  global.innerHeight = opts.innerHeight || 768;
  global.devicePixelRatio = 1;
  global.addEventListener = (type, handler) => addTo(windowListeners, type, handler);
  global.removeEventListener = (type, handler) => removeFrom(windowListeners, type, handler);
  global.requestAnimationFrame = () => 1;
  global.cancelAnimationFrame = () => {};
  global.document = {
    hidden: false,
    body: createElement('body'),
    documentElement: { clientWidth: 1024, clientHeight: 768 },
    createElement,
    getElementById() {
      return null;
    },
    addEventListener: (type, handler) => addTo(docListeners, type, handler),
    removeEventListener: (type, handler) => removeFrom(docListeners, type, handler)
  };
  global.Image = class Image {
    constructor() {
      this.width = 64;
      this.height = 64;
    }
    set src(value) {
      this._src = value;
    }
  };
  global.Audio = class Audio {
    constructor() {
      this.volume = 1;
      this.currentTime = 0;
      this.playbackRate = 1;
      this.loop = false;
    }
    addEventListener() {}
    removeEventListener() {}
    load() {}
    play() {
      return Promise.resolve();
    }
    pause() {}
    cloneNode() {
      return new global.Audio();
    }
  };
  global.localStorage = {
    getItem: (key) => (storageMap.has(key) ? storageMap.get(key) : null),
    setItem: (key, value) => storageMap.set(key, String(value)),
    removeItem: (key) => storageMap.delete(key),
    key: (index) => Array.from(storageMap.keys())[index] || null,
    get length() {
      return storageMap.size;
    },
    clear: () => storageMap.clear()
  };

  const makeEvent = (event) => ({
    preventDefault() {
      this.defaultPrevented = true;
    },
    defaultPrevented: false,
    ...event
  });

  return {
    calls,
    StubCanvas,
    windowListeners,
    docListeners,
    fireWindow(type, event) {
      const e = makeEvent(event);
      dispatchOn(windowListeners, type, e);
      return e;
    },
    fireDocument(type, event) {
      const e = makeEvent(event);
      dispatchOn(docListeners, type, e);
      return e;
    },
    fireCanvas(canvas, type, event) {
      const e = makeEvent(event);
      canvas.dispatch(type, e);
      return e;
    },
    listenerCount() {
      let total = 0;
      windowListeners.forEach((set) => {
        total += set.size;
      });
      docListeners.forEach((set) => {
        total += set.size;
      });
      return total;
    },
    restore() {
      Object.keys(previous).forEach((key) => {
        if (previous[key] === undefined) delete global[key];
        else global[key] = previous[key];
      });
    }
  };
}

module.exports = { installDom };
