(function () {
  "use strict";

  var THEME_STORAGE_KEY = "trackforge-obsidian-mode";
  var VALID_THEMES = ["violet", "obsidian", "paper"];
  var RELEASE_API_URL =
    "https://api.github.com/repos/MaheshPatil31/hackathon-job-tracker/releases/latest";
  var FALLBACK_RELEASE_URL =
    "https://github.com/MaheshPatil31/hackathon-job-tracker/releases/latest";

  var announcer = document.getElementById("live-announcer");

  function announce(message) {
    if (!announcer) return;
    announcer.textContent = "";
    window.setTimeout(function () {
      announcer.textContent = message;
    }, 30);
  }

  /* ---------------------------------------------------------
     1. THEME SWITCHER (violet | obsidian | paper)
     --------------------------------------------------------- */
  var themeButtons = Array.prototype.slice.call(
    document.querySelectorAll("[data-theme-option]")
  );

  function applyTheme(theme, persist) {
    var next = VALID_THEMES.indexOf(theme) !== -1 ? theme : "violet";
    document.documentElement.setAttribute("data-theme", next);
    document.documentElement.style.colorScheme = next === "paper" ? "light" : "dark";

    themeButtons.forEach(function (btn) {
      var isCurrent = btn.getAttribute("data-theme-option") === next;
      btn.setAttribute("aria-pressed", isCurrent ? "true" : "false");
    });

    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch (e) {
        // Ignore storage errors (private mode / blocked storage)
      }
      announce("Theme switched to " + next);
    }
  }

  var initialTheme = document.documentElement.getAttribute("data-theme") || "violet";
  applyTheme(initialTheme, false);

  themeButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = btn.getAttribute("data-theme-option");
      applyTheme(next, true);
    });
  });

  window.addEventListener("storage", function (e) {
    if (e.key === THEME_STORAGE_KEY && e.newValue) {
      applyTheme(e.newValue, false);
    }
  });

  /* ---------------------------------------------------------
     2. MOBILE NAVIGATION MENU
     --------------------------------------------------------- */
  var menuBtn = document.getElementById("mobile-menu-btn");
  var mobileNav = document.getElementById("mobile-nav");
  var menuIconOpen = document.getElementById("menu-icon-open");
  var menuIconClose = document.getElementById("menu-icon-close");

  function setMenuOpen(open) {
    if (!menuBtn || !mobileNav) return;
    menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    menuBtn.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    mobileNav.hidden = !open;
    if (menuIconOpen) menuIconOpen.hidden = open;
    if (menuIconClose) menuIconClose.hidden = !open;
  }

  if (menuBtn && mobileNav) {
    menuBtn.addEventListener("click", function () {
      var isOpen = menuBtn.getAttribute("aria-expanded") === "true";
      setMenuOpen(!isOpen);
    });

    mobileNav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        setMenuOpen(false);
      });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menuBtn.getAttribute("aria-expanded") === "true") {
        setMenuOpen(false);
        menuBtn.focus();
      }
    });

    document.addEventListener("click", function (e) {
      if (
        menuBtn.getAttribute("aria-expanded") === "true" &&
        !mobileNav.contains(e.target) &&
        !menuBtn.contains(e.target)
      ) {
        setMenuOpen(false);
      }
    });
  }

  /* ---------------------------------------------------------
     3. HERO BANNER / 30s LAUNCH FILM TOGGLE
     --------------------------------------------------------- */
  var showBannerBtn = document.getElementById("show-banner-btn");
  var showVideoBtn = document.getElementById("show-video-btn");
  var playOverlayBtn = document.getElementById("play-overlay-btn");
  var bannerPanel = document.getElementById("banner-panel");
  var launchFilm = document.getElementById("launch-film");

  function setMediaMode(mode, autoplay) {
    if (!bannerPanel || !launchFilm || !showBannerBtn || !showVideoBtn) return;
    var showVideo = mode === "video";

    bannerPanel.hidden = showVideo;
    launchFilm.hidden = !showVideo;
    showBannerBtn.setAttribute("aria-pressed", showVideo ? "false" : "true");
    showVideoBtn.setAttribute("aria-pressed", showVideo ? "true" : "false");

    if (showVideo && autoplay) {
      var playPromise = launchFilm.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(function () {
          // Autoplay may be blocked; native controls remain available
        });
      }
    } else if (!showVideo) {
      try {
        launchFilm.pause();
      } catch (e) {
        // Ignore pause errors
      }
    }
  }

  if (showBannerBtn) {
    showBannerBtn.addEventListener("click", function () {
      setMediaMode("banner", false);
    });
  }

  if (showVideoBtn) {
    showVideoBtn.addEventListener("click", function () {
      setMediaMode("video", true);
    });
  }

  if (playOverlayBtn) {
    playOverlayBtn.addEventListener("click", function () {
      setMediaMode("video", true);
      if (launchFilm) launchFilm.focus();
    });
  }

  /* ---------------------------------------------------------
     4. LIVE GITHUB RELEASE HYDRATION
     --------------------------------------------------------- */
  function formatBytes(bytes) {
    if (typeof bytes !== "number" || !isFinite(bytes) || bytes <= 0) return "";
    var mb = bytes / (1024 * 1024);
    if (mb >= 1) return mb.toFixed(1) + " MB";
    var kb = bytes / 1024;
    return Math.round(kb) + " KB";
  }

  function formatReleaseDate(isoString) {
    if (!isoString) return "";
    var d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    try {
      return d.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch (e) {
      return isoString.slice(0, 10);
    }
  }

  function hydrateLatestRelease() {
    var versionEl = document.getElementById("release-version");
    var sizeEl = document.getElementById("release-size");
    var dateEl = document.getElementById("release-date");
    var shaEl = document.getElementById("release-sha256");
    var fallbackEl = document.getElementById("release-fallback");
    var portableLinks = Array.prototype.slice.call(
      document.querySelectorAll("[data-portable-link]")
    );
    var compareBadgeEl = document.getElementById("compare-portable-badge");
    var compareVersionEl = document.getElementById("compare-portable-version");
    var compareShaEl = document.getElementById("compare-sha-link");

    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timeoutId = controller
      ? window.setTimeout(function () {
          controller.abort();
        }, 6000)
      : null;

    var fetchOptions = {
      headers: {
        Accept: "application/vnd.github+json",
      },
    };
    if (controller) fetchOptions.signal = controller.signal;

    fetch(RELEASE_API_URL, fetchOptions)
      .then(function (res) {
        if (!res.ok) throw new Error("GitHub API returned " + res.status);
        return res.json();
      })
      .then(function (release) {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        if (!release || typeof release !== "object") return;

        var assets = Array.isArray(release.assets) ? release.assets : [];
        var zipAsset =
          assets.find(function (a) {
            return a && typeof a.name === "string" && /win-x64\.zip$/i.test(a.name);
          }) ||
          assets.find(function (a) {
            return a && typeof a.name === "string" && /\.zip$/i.test(a.name);
          });

        var shaAsset = assets.find(function (a) {
          return a && typeof a.name === "string" && /\.sha256$/i.test(a.name);
        });

        var tag = typeof release.tag_name === "string" ? release.tag_name : "";
        var releasePageUrl =
          typeof release.html_url === "string" ? release.html_url : FALLBACK_RELEASE_URL;
        var downloadUrl =
          zipAsset && typeof zipAsset.browser_download_url === "string"
            ? zipAsset.browser_download_url
            : releasePageUrl;

        portableLinks.forEach(function (link) {
          link.setAttribute("href", downloadUrl);
          if (zipAsset && zipAsset.name) {
            link.setAttribute("aria-label", "Download " + zipAsset.name);
          }
        });

        if (versionEl && tag) {
          versionEl.textContent = tag;
        }
        if (compareBadgeEl && tag) {
          compareBadgeEl.textContent = tag;
        }
        if (compareVersionEl && tag) {
          var sizeLabel = zipAsset ? formatBytes(zipAsset.size) : "";
          compareVersionEl.textContent = sizeLabel ? tag + " (" + sizeLabel + ")" : tag;
        }

        if (sizeEl && zipAsset) {
          var formattedSize = formatBytes(zipAsset.size);
          if (formattedSize) {
            sizeEl.textContent = formattedSize;
            sizeEl.hidden = false;
          }
        }

        if (dateEl && release.published_at) {
          var formattedDate = formatReleaseDate(release.published_at);
          if (formattedDate) {
            dateEl.textContent = formattedDate;
            dateEl.hidden = false;
          }
        }

        if (shaEl && shaAsset && typeof shaAsset.browser_download_url === "string") {
          shaEl.setAttribute("href", shaAsset.browser_download_url);
          shaEl.hidden = false;
          if (compareShaEl) {
            compareShaEl.setAttribute("href", shaAsset.browser_download_url);
            compareShaEl.textContent = "Download " + shaAsset.name;
          }
        }

        if (fallbackEl) {
          fallbackEl.setAttribute("href", releasePageUrl);
          fallbackEl.textContent = "Notes";
        }
      })
      .catch(function () {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        // Graceful fallback: keep links pointing to releases/latest
        portableLinks.forEach(function (link) {
          link.setAttribute("href", FALLBACK_RELEASE_URL);
        });
        if (versionEl) {
          versionEl.textContent = "Latest release";
        }
        if (fallbackEl) {
          fallbackEl.textContent = "View latest release on GitHub";
          fallbackEl.setAttribute("href", FALLBACK_RELEASE_URL);
        }
      });
  }

  hydrateLatestRelease();

  /* ---------------------------------------------------------
     5. COPY-TO-CLIPBOARD BUTTONS
     --------------------------------------------------------- */
  function fallbackCopy(text) {
    var textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }

  function showCopied(btn) {
    var original = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", original);
    btn.setAttribute("data-copied", "true");
    btn.textContent = "Copied";
    announce("Copied to clipboard");
    window.setTimeout(function () {
      btn.removeAttribute("data-copied");
      btn.textContent = original;
    }, 2000);
  }

  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-copy") || "";
      if (!text) return;

      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard
          .writeText(text)
          .then(function () {
            showCopied(btn);
          })
          .catch(function () {
            if (fallbackCopy(text)) showCopied(btn);
          });
      } else if (fallbackCopy(text)) {
        showCopied(btn);
      }
    });
  });
})();
