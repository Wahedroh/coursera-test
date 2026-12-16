// YouTube IFrame API จำลองสำหรับทดสอบ (เครื่องทดสอบเข้า youtube.com ไม่ได้)
window.YT = { Player: class {
  constructor(el, o) {
    this.o = o; this.t = o.playerVars.start || 0; this.d = 300; this.state = -1; this.muted = false; this.rate = 1;
    const f = document.createElement('iframe'); f.id = 'fake-yt'; f.dataset.video = o.videoId;
    el.replaceWith(f); this.f = f; window.__yt = this;
    setTimeout(() => o.events.onReady({ target: this }), 50);
    this.iv = setInterval(() => { if (this.state === 1) { this.t += 0.25 * this.rate; if (this.t >= this.d) { this.t = this.d; this.set(0); } } }, 250);
  }
  set(s) { this.state = s; this.o.events.onStateChange({ data: s, target: this }); }
  playVideo() { this.set(1); } pauseVideo() { this.set(2); } seekTo(s) { this.t = s; }
  getCurrentTime() { return this.t; } getDuration() { return this.d; } getPlayerState() { return this.state; }
  setPlaybackRate(r) { this.rate = r; } mute() { this.muted = true; } unMute() { this.muted = false; } isMuted() { return this.muted; }
  getIframe() { return this.f; } destroy() { clearInterval(this.iv); this.f.remove(); }
} };
window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();
