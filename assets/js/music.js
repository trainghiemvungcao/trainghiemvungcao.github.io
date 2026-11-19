/* Nhạc nền: nhớ trạng thái bật / tắt và vị trí đang nghe giữa các trang.
   - Ưu tiên phát file nhạc tự host (AUDIO_SRC) bằng thẻ <audio>: chạy được trên mọi máy.
   - Nếu chưa có file đó thì dùng video YouTube ẩn, nhưng CHỈ trên máy tính: trên điện thoại
     (iPhone, trình duyệt trong Zalo / Facebook...) video YouTube bị bật toàn màn hình và hiện MV,
     nên lúc đó ẩn luôn nút loa.
   Trình duyệt chặn nhạc có tiếng tự phát khi vừa mở trang, nên nhạc bắt đầu từ lần
   bấm / chạm đầu tiên của khách (hoặc khi khách bấm nút loa ở góc màn hình). */
(function () {
  "use strict";

  var AUDIO_SRC = "assets/audio/nhac-nen.mp3";
  var VIDEO_ID = "sj_UDyfoo-A"; // Người Gieo Mầm Xanh - Hứa Kim Tuyền x Hoàng Dũng
  var TITLE = "Người Gieo Mầm Xanh – Hứa Kim Tuyền x Hoàng Dũng";
  var STORE = "tnvc-music";
  var VOLUME = 0.6;
  var IS_TOUCH = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);

  // ----- Lưu / đọc trạng thái (pref: "on" | "off" | null = chưa chọn) -----
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save(patch) {
    try {
      var s = load();
      for (var k in patch) s[k] = patch[k];
      localStorage.setItem(STORE, JSON.stringify(s));
    } catch (e) { /* bỏ qua nếu trình duyệt chặn localStorage */ }
  }
  var state = load();
  var startAt = Math.max(0, Math.floor(state.time || 0));

  // ----- Nút loa nổi (chỉ gắn vào trang khi có cách phát nhạc) -----
  var btn = document.createElement("button");
  btn.className = "music-toggle";
  btn.type = "button";
  btn.setAttribute("aria-pressed", "false");
  btn.setAttribute("aria-label", "Bật nhạc nền: " + TITLE);
  btn.title = "Nhạc nền: " + TITLE;
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path class="m-off" d="M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6"/>' +
    '<path class="m-on" d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

  // engine = { play(), pause(), time() } của <audio> hoặc YouTube, null khi chưa sẵn sàng
  var engine = null, playing = false, timer = null, gestureBound = false;

  function saveTime() {
    try { if (engine) save({ time: engine.time() }); } catch (e) {}
  }

  function setUI(on) {
    playing = on;
    btn.classList.toggle("is-playing", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", (on ? "Tắt" : "Bật") + " nhạc nền: " + TITLE);
    if (on && !timer) {
      timer = setInterval(saveTime, 1000);
    } else if (!on && timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function tryPlay() {
    if (engine) engine.play();
  }

  // Nếu chưa được phép tự phát: chờ lần bấm / chạm đầu tiên rồi phát
  function waitForGesture() {
    if (gestureBound || load().pref === "off") return;
    gestureBound = true;
    var go = function (e) {
      if (btn.contains(e.target)) return; // nút loa tự xử lý
      cleanup();
      if (load().pref !== "off") { save({ pref: "on" }); tryPlay(); }
    };
    var cleanup = function () {
      gestureBound = false;
      document.removeEventListener("click", go, true);
      document.removeEventListener("touchend", go, true);
      document.removeEventListener("keydown", go, true);
    };
    // click / touchend / keydown là các thao tác trình duyệt (kể cả iPhone) cho phép phát nhạc
    document.addEventListener("click", go, true);
    document.addEventListener("touchend", go, true);
    document.addEventListener("keydown", go, true);
  }

  // Gọi khi engine đã sẵn sàng: phát tiếp nếu khách đã bật nhạc từ trang trước
  function autoStart() {
    if (state.pref === "on") {
      tryPlay();
      // Trình duyệt có thể chặn tự phát: lúc đó chờ khách chạm vào trang
      setTimeout(function () { if (!playing) waitForGesture(); }, 1500);
    } else if (state.pref !== "off") {
      waitForGesture(); // lần đầu vào web: bắt đầu từ lần bấm / chạm đầu tiên
    }
  }

  btn.addEventListener("click", function () {
    if (!engine) { save({ pref: "on" }); state.pref = "on"; return; }
    if (playing) {
      engine.pause();
      save({ pref: "off" });
      state.pref = "off";
    } else {
      save({ pref: "on" });
      state.pref = "on";
      engine.play();
    }
  });

  // ----- Cách 1: file nhạc tự host -----
  function useAudio() {
    var audio = new Audio();
    audio.loop = true;
    audio.preload = "metadata";
    audio.volume = VOLUME;
    audio.addEventListener("loadedmetadata", function seek() {
      audio.removeEventListener("loadedmetadata", seek);
      if (startAt && (!audio.duration || startAt < audio.duration)) {
        try { audio.currentTime = startAt; } catch (e) {}
      }
    });
    audio.addEventListener("playing", function () { setUI(true); });
    audio.addEventListener("pause", function () { setUI(false); });
    audio.src = AUDIO_SRC;

    engine = {
      play: function () {
        var p = audio.play();
        if (p && p.catch) p.catch(function () { setUI(false); waitForGesture(); });
      },
      pause: function () { audio.pause(); },
      time: function () { return audio.currentTime; }
    };
    document.body.appendChild(btn);
    autoStart();
  }

  // ----- Cách 2: YouTube IFrame API (chỉ máy tính) -----
  function useYouTube() {
    var holder = document.createElement("div");
    holder.className = "music-player-holder";
    holder.setAttribute("aria-hidden", "true");
    holder.innerHTML = '<div id="music-player"></div>';
    document.body.appendChild(btn);
    document.body.appendChild(holder);

    var player;
    window.onYouTubeIframeAPIReady = function () {
      player = new YT.Player("music-player", {
        width: "200",
        height: "200",
        videoId: VIDEO_ID,
        playerVars: {
          autoplay: 0, controls: 0, disablekb: 1, playsinline: 1, rel: 0,
          modestbranding: 1, loop: 1, playlist: VIDEO_ID, start: startAt
        },
        events: {
          onReady: function () {
            try { player.setVolume(VOLUME * 100); } catch (e) {}
            engine = {
              play: function () { player.playVideo(); },
              pause: function () { player.pauseVideo(); },
              time: function () { return player.getCurrentTime(); }
            };
            autoStart();
          },
          onAutoplayBlocked: function () { waitForGesture(); },
          onStateChange: function (e) {
            if (e.data === 3) return; // 3 = đang tải đệm: giữ nguyên trạng thái
            setUI(e.data === 1); // 1 = đang phát
          }
        }
      });
    };

    var tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.async = true;
    document.head.appendChild(tag);
  }

  function fallback() {
    if (!IS_TOUCH) useYouTube();
    // Điện thoại mà chưa có file nhạc: không hiện nút loa để tránh bật MV toàn màn hình
  }

  // Kiểm tra file nhạc có trên web không rồi chọn cách phát
  if (window.fetch) {
    fetch(AUDIO_SRC, { method: "HEAD" }).then(
      function (r) { if (r.ok) useAudio(); else fallback(); },
      fallback
    );
  } else {
    fallback();
  }

  window.addEventListener("pagehide", saveTime);
})();
