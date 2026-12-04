"use strict";
/* Offline fallback, network first: online you always get the newest files (no stale app after a deploy);
   with no signal the app opens from the copy saved on the last visit. Pages only: file:// never registers it. */
var OFFLINE_CACHE_NAME = "vitrine-offline-v1";

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (activateEvent) {
  activateEvent.waitUntil(caches.keys().then(function (cacheNames) {
    return Promise.all(cacheNames.filter(function (cacheName) { return cacheName !== OFFLINE_CACHE_NAME; })
      .map(function (cacheName) { return caches.delete(cacheName); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (fetchEvent) {
  var request = fetchEvent.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) { return; }
  fetchEvent.respondWith(fetch(request).then(function (networkResponse) {
    if (networkResponse && networkResponse.ok) {
      var responseCopy = networkResponse.clone();
      caches.open(OFFLINE_CACHE_NAME).then(function (offlineCache) { offlineCache.put(request, responseCopy); });
    }
    return networkResponse;
  }).catch(function () {
    return caches.match(request, { ignoreSearch: request.mode === "navigate" }).then(function (cachedResponse) {
      return cachedResponse || caches.match("./index.html", { ignoreSearch: true });
    });
  }));
});
